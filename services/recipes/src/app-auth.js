// GitHub App authentication for the recipes service — B2.
//
// Written to the same pattern as MGOV's github-app-auth.js (which
// mirrors services/api-access/src/github-app.js in saiidz/solvelang-platform): RS256 app JWTs via
// node:crypto, base64/escaped-PEM key normalization, per-installation
// token minting with an in-memory cache refreshed ahead of expiry.
// The recipes service uses this to mint the Process Solution App
// installation token for the repo a run targets, so a run reads its
// repo under the customer's own installation — the personal-token
// wiring this replaces could never read a stranger's private repo
// and ran every read under the owner's identity.
//
// Discipline: the private key and minted tokens are never logged and
// never returned to callers other than the token string itself;
// GitHub error bodies are never read or propagated — failures
// surface as the typed RecipesAppAuthError with the HTTP status only.

import { createSign } from "node:crypto";

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_API_VERSION = "2022-11-28";
const USER_AGENT = "solvelang-recipes";
// Refresh a cached installation token once it is within this margin
// of its GitHub expiry, so an in-flight run never rides an expired
// token.
const EXPIRY_SAFETY_MARGIN_MS = 60_000;

export class RecipesAppAuthError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "RecipesAppAuthError";
    this.status = status;
  }
}

function base64UrlJson(value) {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

// App private keys reach services through env/parameter transport
// where raw PEMs are mangled (spaces + newlines), so keys are
// transported base64-encoded or \n-escaped and normalized here —
// the same normalization order as MGOV's auth module:
//   1. no PEM marker + base64-shaped -> decode, keep only when the
//      decode actually contains a PEM marker;
//   2. literal "\n" sequences -> real newlines.
export function normalizePrivateKey(privateKey) {
  if (typeof privateKey !== "string" || !privateKey) throw new Error("GitHub App private key is required.");
  let candidate = privateKey;
  if (!candidate.includes("BEGIN") && /^[A-Za-z0-9+/=\s]+$/.test(candidate)) {
    const decoded = Buffer.from(candidate, "base64").toString("utf8");
    if (decoded.includes("BEGIN")) candidate = decoded;
  }
  return candidate.includes("\\n") && !candidate.includes("\n") ? candidate.replace(/\\n/g, "\n") : candidate;
}

// GitHub app JWT: iss = app id, iat backdated 60s for clock skew,
// exp 9 minutes out (GitHub caps at 10). Signed RS256.
export function createAppJwt({ appId, privateKey, now = Date.now } = {}) {
  if (appId === undefined || appId === null || String(appId).trim() === "") throw new Error("GitHub App id is required.");
  const timestamp = typeof now === "function" ? now() : now;
  const seconds = Math.floor(timestamp / 1_000);
  const header = base64UrlJson({ alg: "RS256", typ: "JWT" });
  const payload = base64UrlJson({ iss: String(appId), iat: seconds - 60, exp: seconds + 540 });
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  signer.end();
  const signature = signer.sign(normalizePrivateKey(privateKey)).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

// createAppAuth({ appId, privateKeyPem, fetchImpl?, now? }) ->
//   { getInstallationToken(installationId) -> Promise<string> }
//
// Tokens are cached per installation id in module memory and reused
// until EXPIRY_SAFETY_MARGIN_MS before their GitHub expires_at.
export function createAppAuth({ appId, privateKeyPem, fetchImpl = fetch, now = Date.now } = {}) {
  if (appId === undefined || appId === null || String(appId).trim() === "") throw new Error("GitHub App id is required.");
  if (typeof privateKeyPem !== "string" || !privateKeyPem) throw new Error("GitHub App private key is required.");
  // One safe construction diagnostic: the shape of the key AS
  // RECEIVED — length and PEM-marker presence only, never content —
  // so a transport mangling is visible in the logs instead of
  // surfacing only as a status=0 mint failure.
  console.error(
    "recipes_key_shape",
    `key_shape len=${privateKeyPem.length} begin=${privateKeyPem.includes("-----BEGIN")} end=${privateKeyPem.includes("-----END")}`
  );
  const cache = new Map();
  const nowMs = () => (typeof now === "function" ? now() : now);

  async function getInstallationToken(installationId) {
    const id = Number(installationId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new RecipesAppAuthError(0, "github_app_installation_invalid");
    }
    const cached = cache.get(id);
    if (cached && nowMs() < cached.refreshAfterMs) {
      return cached.token;
    }

    let response;
    try {
      const appJwt = createAppJwt({ appId, privateKey: privateKeyPem, now });
      response = await fetchImpl(`${GITHUB_API_BASE}/app/installations/${id}/access_tokens`, {
        method: "POST",
        headers: {
          accept: "application/vnd.github+json",
          authorization: `Bearer ${appJwt}`,
          "x-github-api-version": GITHUB_API_VERSION,
          "user-agent": USER_AGENT,
        },
      });
    } catch {
      // Network failure or an unusable key: one sanitized typed error.
      throw new RecipesAppAuthError(0, "github_app_token_request_failed");
    }
    if (!response.ok) {
      // Never read or forward the GitHub error body.
      throw new RecipesAppAuthError(response.status || 0, "github_app_token_request_failed");
    }
    const payload = await response.json().catch(() => null);
    if (!payload || typeof payload.token !== "string" || !payload.token) {
      throw new RecipesAppAuthError(0, "github_app_token_request_failed");
    }
    const expiresMs = Date.parse(payload.expires_at);
    const refreshAfterMs = Number.isFinite(expiresMs)
      ? expiresMs - EXPIRY_SAFETY_MARGIN_MS
      : nowMs();
    cache.set(id, { token: payload.token, refreshAfterMs });
    return payload.token;
  }

  return { getInstallationToken };
}
