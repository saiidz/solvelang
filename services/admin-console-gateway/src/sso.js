import { createHash, createPublicKey, createVerify, randomBytes } from "node:crypto";

// Minimal OpenID Connect client for the admin console's Authentik
// sign-in (owner ruling, Dec 14, 2026: Authentik is the one safe
// login; password + TOTP stays as the break-glass path).
// Authorization-code flow with PKCE (S256); the id_token is
// verified against the issuer's JWKS with RS256 and the standard
// claim checks (iss, aud, exp, nonce) before anything trusts it.
// No dependencies - Node's stdlib covers the JWK import and the
// signature check.

function base64urlJson(value) {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
}

export function createPkce(random = randomBytes) {
  const verifier = random(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function createOidcClient({
  issuer,
  clientId,
  clientSecret,
  redirectUri,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  discoveryTtlMs = 5 * 60 * 1000,
}) {
  if (typeof issuer !== "string" || !issuer.startsWith("https://")) throw new Error("SSO issuer must be an HTTPS URL.");
  if (typeof clientId !== "string" || !clientId) throw new Error("SSO client id is required.");
  if (typeof clientSecret !== "string" || !clientSecret) throw new Error("SSO client secret is required.");
  if (typeof redirectUri !== "string" || !redirectUri.startsWith("https://")) throw new Error("SSO redirect URI must be an HTTPS URL.");
  const issuerBase = issuer.replace(/\/$/, "");

  let discoveryCache;
  let discoveryAt = 0;
  let jwksCache;
  let jwksAt = 0;

  async function discovery() {
    if (discoveryCache && now() - discoveryAt < discoveryTtlMs) return discoveryCache;
    const res = await fetchImpl(`${issuerBase}/.well-known/openid-configuration`);
    if (!res.ok) throw new Error("oidc_discovery_failed");
    const doc = await res.json();
    if (doc.issuer !== issuerBase) throw new Error("oidc_issuer_mismatch");
    if (typeof doc.authorization_endpoint !== "string" || typeof doc.token_endpoint !== "string" || typeof doc.jwks_uri !== "string") {
      throw new Error("oidc_discovery_incomplete");
    }
    discoveryCache = doc;
    discoveryAt = now();
    return doc;
  }

  async function jwks() {
    if (jwksCache && now() - jwksAt < discoveryTtlMs) return jwksCache;
    const doc = await discovery();
    const res = await fetchImpl(doc.jwks_uri);
    if (!res.ok) throw new Error("oidc_jwks_failed");
    const body = await res.json();
    if (!Array.isArray(body?.keys)) throw new Error("oidc_jwks_invalid");
    jwksCache = body.keys;
    jwksAt = now();
    return jwksCache;
  }

  return {
    async authorizeUrl({ state, nonce, codeChallenge }) {
      const doc = await discovery();
      const url = new URL(doc.authorization_endpoint);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("scope", "openid email profile");
      url.searchParams.set("state", state);
      url.searchParams.set("nonce", nonce);
      url.searchParams.set("code_challenge", codeChallenge);
      url.searchParams.set("code_challenge_method", "S256");
      return url.toString();
    },

    async exchangeCode({ code, codeVerifier }) {
      const doc = await discovery();
      const res = await fetchImpl(doc.token_endpoint, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
          client_id: clientId,
          client_secret: clientSecret,
          code_verifier: codeVerifier,
        }).toString(),
      });
      if (!res.ok) throw new Error("oidc_token_exchange_failed");
      const tokens = await res.json();
      if (typeof tokens?.id_token !== "string" || !tokens.id_token) throw new Error("oidc_id_token_missing");
      return tokens;
    },

    // Returns the verified claims, or throws. The caller treats
    // every throw the same way: the sign-in failed.
    async verifyIdToken(idToken, { nonce }) {
      const parts = String(idToken).split(".");
      if (parts.length !== 3) throw new Error("oidc_token_malformed");
      const [encodedHeader, encodedPayload, encodedSignature] = parts;
      const header = base64urlJson(encodedHeader);
      if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("oidc_token_header");
      const keys = await jwks();
      const jwk = keys.find((key) => key.kid === header.kid && key.kty === "RSA");
      if (!jwk) throw new Error("oidc_signing_key_not_found");
      const publicKey = createPublicKey({ key: jwk, format: "jwk" });
      const verifier = createVerify("RSA-SHA256");
      verifier.update(`${encodedHeader}.${encodedPayload}`);
      verifier.end();
      if (!verifier.verify(publicKey, Buffer.from(encodedSignature, "base64url"))) throw new Error("oidc_signature_invalid");
      const claims = base64urlJson(encodedPayload);
      if (claims.iss !== issuerBase) throw new Error("oidc_issuer_mismatch");
      const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      if (!audiences.includes(clientId)) throw new Error("oidc_audience_mismatch");
      if (!Number.isSafeInteger(claims.exp) || claims.exp <= Math.floor(now() / 1000)) throw new Error("oidc_token_expired");
      if (claims.nonce !== nonce) throw new Error("oidc_nonce_mismatch");
      if (typeof claims.email !== "string" || !claims.email) throw new Error("oidc_email_missing");
      if (claims.email_verified !== true) throw new Error("oidc_email_unverified");
      return claims;
    },
  };
}
