import { createHash } from "node:crypto";

// Account-token validation for the hosted MCP server (O-20).
//
// A third credential class beside the single-user operator token and
// Team Context member tokens: self-serve account tokens
// (slmcp_<mode>_<keyId>_<secret>) that any signed-in SolveLang
// account can mint on /account/api-keys/. The token store of record
// is the API Access service; this validator asks its internal
// validation endpoint and caches verdicts briefly:
//
//   - a token is only ever sent to the endpoint when it matches the
//     strict slmcp_ shape locally (malformed input never leaves the
//     host and never authenticates);
//   - positive verdicts cache for cacheTtlMs (default 60s), so a
//     revocation takes effect within that bound;
//   - negative verdicts cache for at most 10s (enumeration damping
//     without delaying a just-minted token for long);
//   - any transport failure, timeout, or unexpected response is a
//     denial and is NEVER cached (fail closed).
//
// The endpoint is authenticated with a dedicated shared secret
// (SOLVELANG_REMOTE_MCP_VALIDATION_SECRET), never the operator
// bearer token.

export const MCP_TOKEN_PATTERN = /^slmcp_(test|live)_([a-f0-9]{24})_([A-Za-z0-9_-]{43})$/;
export const MCP_VALIDATION_URL_ENV = "SOLVELANG_REMOTE_MCP_VALIDATION_URL";
export const MCP_VALIDATION_SECRET_ENV = "SOLVELANG_REMOTE_MCP_VALIDATION_SECRET";
export const MCP_VALIDATION_CACHE_TTL_ENV = "SOLVELANG_REMOTE_MCP_VALIDATION_CACHE_TTL_MS";

const NEGATIVE_CACHE_TTL_MS = 10_000;
const VALIDATION_TIMEOUT_MS = 3_000;

export type AccountTokenPrincipal = Readonly<{
  kind: "account";
  accountId: string;
  keyId: string;
}>;

export type AccountTokenValidator = Readonly<{
  authenticate: (token: string | undefined) => Promise<AccountTokenPrincipal | undefined>;
}>;

type FetchImpl = (url: string, init: Record<string, unknown>) => Promise<{
  status: number;
  json: () => Promise<unknown>;
}>;

export type AccountTokenValidatorOptions = Readonly<{
  url: string;
  secret: string;
  cacheTtlMs?: number;
  fetchImpl?: FetchImpl;
  now?: () => number;
}>;

export function createAccountTokenValidator(options: AccountTokenValidatorOptions): AccountTokenValidator {
  const url = typeof options.url === "string" ? options.url.trim() : "";
  if (!/^https?:\/\//.test(url)) throw new Error("MCP token validation URL must be an http(s) URL.");
  if (typeof options.secret !== "string" || options.secret.length < 32) {
    throw new Error("MCP token validation secret must contain at least 32 characters.");
  }
  const cacheTtlMs = options.cacheTtlMs === undefined ? 60_000 : options.cacheTtlMs;
  if (!Number.isSafeInteger(cacheTtlMs) || cacheTtlMs < 0 || cacheTtlMs > 300_000) {
    throw new Error("MCP token validation cache TTL must be an integer from 0 through 300000.");
  }
  const fetchImpl: FetchImpl = options.fetchImpl ?? ((target, init) => fetch(target, init as RequestInit));
  const now = options.now ?? Date.now;
  const cache = new Map<string, { principal: AccountTokenPrincipal | undefined; expiresAt: number }>();

  async function authenticate(token: string | undefined): Promise<AccountTokenPrincipal | undefined> {
    if (typeof token !== "string" || !MCP_TOKEN_PATTERN.test(token)) return undefined;
    const cacheKey = createHash("sha256").update(token).digest("hex");
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > now()) return cached.principal;
    let principal: AccountTokenPrincipal | undefined;
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-solvelang-mcp-validation-secret": options.secret,
        },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(VALIDATION_TIMEOUT_MS),
      });
      if (response.status !== 200) return undefined;
      const verdict = (await response.json()) as { valid?: unknown; accountId?: unknown; keyId?: unknown } | null;
      if (verdict?.valid === true && typeof verdict.accountId === "string" && typeof verdict.keyId === "string") {
        principal = { kind: "account", accountId: verdict.accountId, keyId: verdict.keyId };
      } else if (verdict?.valid !== false) {
        return undefined;
      }
    } catch {
      return undefined;
    }
    const ttl = principal ? cacheTtlMs : Math.min(cacheTtlMs, NEGATIVE_CACHE_TTL_MS);
    if (ttl > 0) cache.set(cacheKey, { principal, expiresAt: now() + ttl });
    return principal;
  }

  return { authenticate };
}

// Builds the validator from the environment when (and only when)
// both the URL and the secret are configured; an unconfigured host
// simply never validates account tokens.
export function accountTokenValidatorFromEnvironment(
  environment: NodeJS.ProcessEnv = process.env,
): AccountTokenValidator | undefined {
  const url = environment[MCP_VALIDATION_URL_ENV];
  const secret = environment[MCP_VALIDATION_SECRET_ENV];
  if (!url || !secret) return undefined;
  const ttlRaw = environment[MCP_VALIDATION_CACHE_TTL_ENV];
  const cacheTtlMs = ttlRaw === undefined || ttlRaw.trim() === "" ? undefined : Number(ttlRaw);
  return createAccountTokenValidator({ url, secret, cacheTtlMs });
}
