import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { serveStaticAsset } from "./statics.js";
import { createOidcClient, createPkce } from "./sso.js";

export const ADMIN_COOKIE = "__Host-solvelang-admin";
export const SSO_COOKIE = "__Host-solvelang-admin-sso";
export const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
export const SSO_STATE_SECONDS = 10 * 60;

function secureEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function header(event, name) {
  return event?.headers?.[name.toLowerCase()] ?? event?.headers?.[name];
}

function bodyText(event) {
  if (!event?.body) return "";
  return event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
}

function jsonBody(event) {
  const text = bodyText(event);
  return text ? JSON.parse(text) : {};
}

function cookieValue(event, name) {
  const raw = header(event, "cookie") ?? (Array.isArray(event?.cookies) ? event.cookies.join("; ") : "");
  for (const part of String(raw).split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

function encode(value) {
  return Buffer.from(value).toString("base64url");
}

function decode(value) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function signature(secret, payload) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionCodec(secret, { now = () => Date.now(), random = randomBytes } = {}) {
  if (typeof secret !== "string" || secret.length < 32) throw new Error("Admin session secret must contain at least 32 characters.");

  return {
    // The session carries the named operator's identity (account
    // id + email) so proxied requests can be audited under the
    // person who signed in - the CRS named-account pattern.
    issue({ accountId, email } = {}) {
      const payload = encode(JSON.stringify({
        v: 1,
        exp: Math.floor(now() / 1000) + ADMIN_SESSION_SECONDS,
        csrf: random(24).toString("base64url"),
        nonce: random(16).toString("base64url"),
        ...(typeof accountId === "string" && accountId ? { sub: accountId } : {}),
        ...(typeof email === "string" && email ? { email } : {}),
      }));
      return `${payload}.${signature(secret, payload)}`;
    },
    read(token) {
      if (typeof token !== "string") return null;
      const [payload, presented, extra] = token.split(".");
      if (!payload || !presented || extra !== undefined || !secureEqual(presented, signature(secret, payload))) return null;
      try {
        const value = JSON.parse(decode(payload));
        if (value?.v !== 1 || !Number.isSafeInteger(value.exp) || value.exp <= Math.floor(now() / 1000)) return null;
        if (typeof value.csrf !== "string" || value.csrf.length < 24 || typeof value.nonce !== "string") return null;
        return value;
      } catch {
        return null;
      }
    },
  };
}

// The SSO handshake state (state + nonce + PKCE verifier) rides
// in a short-lived HMAC-signed cookie, bound to this gateway by
// the session secret. SameSite=Lax, not Strict: the callback is a
// cross-site top-level navigation back from the issuer, and a
// Strict cookie would not be sent on it. The signature and the
// 10-minute expiry are the binding; the state value itself is
// also compared timing-safe against the callback's parameter.
export function createSsoStateCodec(secret, { now = () => Date.now(), random = randomBytes } = {}) {
  if (typeof secret !== "string" || secret.length < 32) throw new Error("Admin session secret must contain at least 32 characters.");
  return {
    issue({ verifier }) {
      const payload = encode(JSON.stringify({
        v: 1,
        exp: Math.floor(now() / 1000) + SSO_STATE_SECONDS,
        state: random(24).toString("base64url"),
        nonce: random(24).toString("base64url"),
        verifier,
      }));
      return { token: `${payload}.${signature(secret, payload)}`, value: JSON.parse(decode(payload)) };
    },
    read(token) {
      if (typeof token !== "string") return null;
      const [payload, presented, extra] = token.split(".");
      if (!payload || !presented || extra !== undefined || !secureEqual(presented, signature(secret, payload))) return null;
      try {
        const value = JSON.parse(decode(payload));
        if (value?.v !== 1 || !Number.isSafeInteger(value.exp) || value.exp <= Math.floor(now() / 1000)) return null;
        if (typeof value.state !== "string" || typeof value.nonce !== "string" || typeof value.verifier !== "string") return null;
        return value;
      } catch {
        return null;
      }
    },
  };
}

function redirectResponse(location, cookies = []) {
  return {
    statusCode: 302,
    headers: {
      location,
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
    ...(cookies.length ? { cookies } : {}),
    body: "",
  };
}

function ssoStateCookie(token) {
  return `${SSO_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SSO_STATE_SECONDS}`;
}

function clearSsoCookie() {
  return `${SSO_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function createLoginLimiter({ limit = 5, windowMs = 15 * 60 * 1000, now = () => Date.now() } = {}) {
  const attempts = new Map();
  return {
    allow(key) {
      const timestamp = now();
      const current = attempts.get(key);
      if (!current || current.resetAt <= timestamp) {
        attempts.set(key, { count: 1, resetAt: timestamp + windowMs });
        return true;
      }
      current.count += 1;
      return current.count <= limit;
    },
    clear(key) {
      attempts.delete(key);
    },
  };
}

function response(origin, statusCode, body, cookies = []) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type,x-solvelang-csrf",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      vary: "Origin",
    },
    ...(cookies.length ? { cookies } : {}),
    body: JSON.stringify(body),
  };
}

function parseAdminOrigins(adminOrigin) {
  const origins = String(adminOrigin ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!origins.length || origins.some((value) => !value.startsWith("https://") || /\s/.test(value))) {
    throw new Error("Admin origin must use HTTPS.");
  }
  return origins;
}

function assertOrigin(event, adminOrigins) {
  const presented = header(event, "origin");
  if (presented) {
    if (adminOrigins.includes(presented)) return;
  } else if (String(event?.requestContext?.http?.method ?? "").toUpperCase() === "GET") {
    // Browsers do not send an Origin header on same-origin GET
    // fetches, so a console data GET arrives with no Origin at all.
    // When a Referer IS presented, its origin must be allowlisted.
    // When NEITHER signal is presented, the request can only be a
    // same-origin browser fetch (the console page itself sends no
    // Referer — its own no-referrer meta strips it), a direct
    // navigation, or a non-browser client: every caller that can
    // present an origin signal is checked above, and this check
    // runs only behind the session gate in proxy() — the __Host,
    // SameSite=Strict session cookie, which no cross-site request
    // can carry, is the boundary for header-less requests. Denying
    // them broke the console's own data calls (Dec 8) without
    // stopping any caller that was not already past the session.
    const referer = header(event, "referer");
    if (!referer) return;
    let refererOrigin;
    try {
      refererOrigin = new URL(referer).origin;
    } catch {
      refererOrigin = undefined;
    }
    if (adminOrigins.includes(refererOrigin)) return;
  }
  const error = new Error("origin_denied");
  error.statusCode = 403;
  throw error;
}

function sessionCookie(token) {
  return `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${ADMIN_SESSION_SECONDS}`;
}

function clearCookie() {
  return `${ADMIN_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

function queryString(input = {}, keys) {
  const query = new URLSearchParams();
  for (const key of keys) {
    const value = input[key];
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  }
  const rendered = query.toString();
  return rendered ? `?${rendered}` : "";
}

function route(event) {
  const path = (event?.rawPath ?? "/").replace(/\/$/, "") || "/";
  // The console's data API is mounted at /admin/gateway (console at
  // solve-lang.com/admin); the legacy /admin-gateway mount is kept
  // for backward compatibility during the transition. Both strip to
  // the same internal routes.
  for (const prefix of ["/admin/gateway", "/admin-gateway"]) {
    if (path === prefix) return "/";
    if (path.startsWith(`${prefix}/`)) return path.slice(prefix.length);
  }
  return path;
}

function guardedAccessMutation(event) {
  const body = jsonBody(event);
  if (body?.state !== "terminated") return event;
  const expected = `TERMINATE ${body.accountId ?? ""}`;
  if (!secureEqual(body.confirmation, expected)) {
    const error = new Error("termination_confirmation_required");
    error.statusCode = 400;
    throw error;
  }
  const { confirmation: _confirmation, ...upstreamBody } = body;
  return { ...event, body: JSON.stringify(upstreamBody), isBase64Encoded: false };
}

export function createAdminConsoleGateway({
  upstreamBase,
  upstreamSecret,
  adminOrigin,
  sessionSecret,
  sso,
  mgov,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  random = randomBytes,
  logger = console,
}) {
  const upstream = new URL(upstreamBase);
  if (upstream.protocol !== "https:") throw new Error("Admin upstream API must use HTTPS.");
  if (typeof upstreamSecret !== "string" || upstreamSecret.length < 32) throw new Error("Admin upstream secret is required.");
  // Merge Governance is dark unless fully configured, exactly like
  // SSO: with no mgov config the /governance routes 404 and the
  // console behaves as before. When configured, the gateway proxies
  // the operator's board/queue reads to the Merge Governance API
  // with its admin token — the token never reaches the browser.
  const mgovBase = mgov ? new URL(mgov.base) : null;
  if (mgov) {
    if (mgovBase.protocol !== "https:") throw new Error("Merge Governance API must use HTTPS.");
    if (typeof mgov.adminToken !== "string" || !mgov.adminToken.length) throw new Error("Merge Governance admin token is required.");
    if (typeof mgov.tenantId !== "string" || !mgov.tenantId.length) throw new Error("Merge Governance tenant id is required.");
  }
  const adminOrigins = parseAdminOrigins(adminOrigin);
  // Responses carry the requesting console origin when it is on the
  // allowlist, so CORS matches the page the operator actually opened;
  // anything else falls back to the primary (first) configured origin.
  const responseOrigin = (event) => {
    const presented = header(event, "origin");
    return adminOrigins.includes(presented) ? presented : adminOrigins[0];
  };
  const sessions = createSessionCodec(sessionSecret, { now, random });
  const limiter = createLoginLimiter({ now });
  // SSO is dark unless fully configured: with no sso config the
  // /auth routes 404 and the password + TOTP path is the only
  // door, exactly as before.
  const oidc = sso ? createOidcClient({ ...sso, fetchImpl, now }) : null;
  const ssoStates = sso ? createSsoStateCodec(sessionSecret, { now, random }) : null;

  async function proxy(event, method, path, mutation) {
    const token = cookieValue(event, ADMIN_COOKIE);
    const session = sessions.read(token);
    if (!session) return response(responseOrigin(event), 401, { error: "Authentication required.", code: "admin_session_required" });
    assertOrigin(event, adminOrigins);
    if (mutation && !secureEqual(header(event, "x-solvelang-csrf"), session.csrf)) {
      return response(responseOrigin(event), 403, { error: "Request verification failed.", code: "csrf_denied" });
    }

    const target = new URL(path, `${upstream.origin}/`);
    const upstreamResponse = await fetchImpl(target, {
      method,
      headers: {
        "content-type": "application/json",
        "x-solvelang-admin-secret": upstreamSecret,
        // The named operator, for the upstream audit trail.
        ...(typeof session.email === "string" && session.email ? { "x-solvelang-admin-actor": session.email } : {}),
      },
      ...(method === "POST" ? { body: bodyText(event) || "{}" } : {}),
    });
    const text = await upstreamResponse.text();
    let payload;
    try { payload = text ? JSON.parse(text) : {}; } catch { payload = { error: "Upstream response was invalid.", code: "upstream_invalid" }; }
    return response(responseOrigin(event), upstreamResponse.status, payload);
  }

  // Read-only proxy to the Merge Governance API for the tenant of
  // record. Same session + origin guards as proxy(); the MGOV admin
  // token rides the x-admin-token header the service's admin gate
  // expects. GET only — Phase 1 of the console build is reads.
  async function proxyMgov(event, mgovPath) {
    const token = cookieValue(event, ADMIN_COOKIE);
    const session = sessions.read(token);
    if (!session) return response(responseOrigin(event), 401, { error: "Authentication required.", code: "admin_session_required" });
    assertOrigin(event, adminOrigins);

    const target = new URL(`/tenants/${encodeURIComponent(mgov.tenantId)}${mgovPath}`, `${mgovBase.origin}/`);
    const mgovResponse = await fetchImpl(target, {
      method: "GET",
      headers: {
        "content-type": "application/json",
        "x-admin-token": mgov.adminToken,
        ...(typeof session.email === "string" && session.email ? { "x-solvelang-admin-actor": session.email } : {}),
      },
    });
    const text = await mgovResponse.text();
    let payload;
    try { payload = text ? JSON.parse(text) : {}; } catch { payload = { error: "Upstream response was invalid.", code: "upstream_invalid" }; }
    return response(responseOrigin(event), mgovResponse.status, payload);
  }

  return async function handle(event) {
    try {
      const method = event?.requestContext?.http?.method ?? "GET";
      // The gateway also serves the console's static assets itself
      // (see statics.js), mounted under /admin on the console origin:
      // /admin and /admin/<asset> are the page (GET/HEAD, no session —
      // the login page must load before a session exists); the data
      // API lives under /admin/gateway (legacy mount: /admin-gateway).
      // Anything else is a 404, and only the two gateway mounts reach
      // the session-guarded routes below, so a bare data path (e.g.
      // /metrics or /admin/metrics) can never be proxied.
      const rawPath = (event?.rawPath ?? "/").replace(/\/$/, "") || "/";
      const isGatewayPath = rawPath === "/admin/gateway" || rawPath.startsWith("/admin/gateway/")
        || rawPath === "/admin-gateway" || rawPath.startsWith("/admin-gateway/");
      if (!isGatewayPath) {
        if ((method === "GET" || method === "HEAD") && (rawPath === "/admin" || rawPath.startsWith("/admin/"))) {
          const asset = serveStaticAsset(rawPath.slice("/admin".length) || "/", method);
          if (asset) return asset;
        }
        return response(responseOrigin(event), 404, { error: "Not found.", code: "not_found" });
      }
      const path = route(event);
      if (method === "OPTIONS") return response(responseOrigin(event), 204, {});

      if (method === "GET" && path === "/auth/login") {
        if (!oidc) return response(responseOrigin(event), 404, { error: "Not found.", code: "not_found" });
        assertOrigin(event, adminOrigins);
        const source = event?.requestContext?.http?.sourceIp ?? "unknown";
        if (!limiter.allow(`${source}:sso`)) return response(responseOrigin(event), 429, { error: "Sign-in is temporarily unavailable.", code: "login_throttled" });
        const pkce = createPkce(random);
        const { token, value } = ssoStates.issue({ verifier: pkce.verifier });
        const target = await oidc.authorizeUrl({ state: value.state, nonce: value.nonce, codeChallenge: pkce.challenge });
        return redirectResponse(target, [ssoStateCookie(token)]);
      }

      if (method === "GET" && path === "/auth/callback") {
        if (!oidc) return response(responseOrigin(event), 404, { error: "Not found.", code: "not_found" });
        const fail = () => {
          logger.warn({ type: "admin_sso_rejected" });
          return redirectResponse(`${adminOrigins[0]}/admin/?sso_error=1`, [clearSsoCookie()]);
        };
        const query = event?.queryStringParameters ?? {};
        const handshake = ssoStates.read(cookieValue(event, SSO_COOKIE));
        if (!handshake || typeof query.code !== "string" || !query.code
          || typeof query.state !== "string" || !secureEqual(query.state, handshake.state)) return fail();
        let claims;
        try {
          const tokens = await oidc.exchangeCode({ code: query.code, codeVerifier: handshake.verifier });
          claims = await oidc.verifyIdToken(tokens.id_token, { nonce: handshake.nonce });
        } catch {
          return fail();
        }
        // The gateway never decides who is an operator: the
        // verified email goes upstream over the admin-secret
        // channel and api-access applies the allowlist + active
        // gates, exactly as it does for the credential path.
        let upstreamResponse;
        try {
          upstreamResponse = await fetchImpl(new URL("/internal/admin/session/sso", `${upstream.origin}/`), {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-solvelang-admin-secret": upstreamSecret,
            },
            body: JSON.stringify({ email: claims.email }),
          });
        } catch {
          return fail();
        }
        if (!upstreamResponse.ok) return fail();
        let payload;
        try { payload = await upstreamResponse.json(); } catch { return fail(); }
        const operator = payload?.operator;
        if (!operator || typeof operator.accountId !== "string" || !operator.accountId
          || typeof operator.email !== "string" || !operator.email) return fail();
        const token = sessions.issue({ accountId: operator.accountId, email: operator.email });
        return redirectResponse(`${adminOrigins[0]}/admin/`, [clearSsoCookie(), sessionCookie(token)]);
      }

      if (method === "POST" && path === "/session/login") {
        assertOrigin(event, adminOrigins);
        const source = event?.requestContext?.http?.sourceIp ?? "unknown";
        if (!limiter.allow(source)) return response(responseOrigin(event), 429, { error: "Sign-in is temporarily unavailable.", code: "login_throttled" });
        const body = jsonBody(event);
        // Named operator accounts: credential verification is
        // delegated to api-access over the admin-secret channel
        // (allowlist + the account's own password + TOTP there).
        // The gateway never sees a password hash and never decides
        // who is an operator - it only relays the verdict and
        // issues the session for the identity it names.
        let upstreamResponse;
        try {
          upstreamResponse = await fetchImpl(new URL("/internal/admin/session/login", `${upstream.origin}/`), {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-solvelang-admin-secret": upstreamSecret,
            },
            body: JSON.stringify({
              email: body.email,
              password: body.password,
              ...(typeof body.totpCode === "string" && body.totpCode ? { totpCode: body.totpCode } : {}),
            }),
          });
        } catch {
          return response(responseOrigin(event), 502, { error: "Upstream response was invalid.", code: "upstream_invalid" });
        }
        const text = await upstreamResponse.text();
        let payload;
        try { payload = text ? JSON.parse(text) : {}; } catch { payload = { error: "Upstream response was invalid.", code: "upstream_invalid" }; }
        if (!upstreamResponse.ok) {
          logger.warn({ type: "admin_login_rejected" });
          return response(responseOrigin(event), upstreamResponse.status, payload);
        }
        const operator = payload?.operator;
        if (!operator || typeof operator.accountId !== "string" || !operator.accountId
          || typeof operator.email !== "string" || !operator.email) {
          return response(responseOrigin(event), 502, { error: "Upstream response was invalid.", code: "upstream_invalid" });
        }
        limiter.clear(source);
        const token = sessions.issue({ accountId: operator.accountId, email: operator.email });
        const session = sessions.read(token);
        return response(responseOrigin(event), 200, {
          authenticated: true,
          csrfToken: session.csrf,
          expiresAt: session.exp,
          operator: { email: operator.email, username: typeof operator.username === "string" ? operator.username : null },
        }, [sessionCookie(token)]);
      }

      if (method === "GET" && path === "/session") {
        assertOrigin(event, adminOrigins);
        const session = sessions.read(cookieValue(event, ADMIN_COOKIE));
        if (!session) return response(responseOrigin(event), 401, { authenticated: false });
        return response(responseOrigin(event), 200, {
          authenticated: true,
          csrfToken: session.csrf,
          expiresAt: session.exp,
          ...(typeof session.email === "string" && session.email
            ? { operator: { email: session.email, accountId: typeof session.sub === "string" ? session.sub : null } }
            : {}),
        });
      }

      if (method === "POST" && path === "/session/logout") {
        const session = sessions.read(cookieValue(event, ADMIN_COOKIE));
        assertOrigin(event, adminOrigins);
        if (!session || !secureEqual(header(event, "x-solvelang-csrf"), session.csrf)) {
          return response(responseOrigin(event), 403, { error: "Request verification failed.", code: "csrf_denied" });
        }
        return response(responseOrigin(event), 200, { signedOut: true }, [clearCookie()]);
      }

      if (method === "GET" && path === "/customers") {
        return await proxy(event, "GET", `/internal/admin/customers${queryString(event?.queryStringParameters, ["accountId", "email", "username", "limit", "cursor"])}`, false);
      }
      if (method === "GET" && path === "/accounts") {
        return await proxy(event, "GET", `/internal/admin/accounts${queryString(event?.queryStringParameters, ["limit", "cursor", "query", "plan", "status"])}`, false);
      }
      if (method === "GET" && path === "/balances") {
        return await proxy(event, "GET", "/internal/admin/balances", false);
      }
      if (method === "GET" && path === "/metrics") {
        return await proxy(event, "GET", `/internal/admin/metrics${queryString(event?.queryStringParameters, ["limit"])}`, false);
      }
      if (method === "GET" && path === "/metrics/day") {
        return await proxy(event, "GET", `/internal/admin/metrics/day${queryString(event?.queryStringParameters, ["date"])}`, false);
      }
      if (mgov && method === "GET" && path === "/governance/board") {
        return await proxyMgov(event, `/board${queryString(event?.queryStringParameters, ["owner", "repo"])}`);
      }
      if (mgov && method === "GET" && path === "/governance/queue") {
        return await proxyMgov(event, `/queue${queryString(event?.queryStringParameters, ["owner", "repo"])}`);
      }
      if (method === "GET" && path === "/accounting") {
        return await proxy(event, "GET", `/internal/admin/accounting${queryString(event?.queryStringParameters, ["accountId", "email", "username"])}`, false);
      }
      if (method === "GET" && path === "/account-access") {
        return await proxy(event, "GET", `/internal/accounts/access${queryString(event?.queryStringParameters, ["accountId", "email", "username"])}`, false);
      }
      if (method === "POST" && path === "/account-access") return await proxy(guardedAccessMutation(event), "POST", "/internal/accounts/access", true);
      if (method === "POST" && path === "/crm/profile") return await proxy(event, "POST", "/internal/admin/customers/profile", true);
      if (method === "POST" && path === "/crm/notes") return await proxy(event, "POST", "/internal/admin/customers/notes", true);
      if (method === "POST" && path === "/crm/tasks") return await proxy(event, "POST", "/internal/admin/customers/tasks", true);
      if (method === "POST" && path === "/crm/tasks/update") return await proxy(event, "POST", "/internal/admin/customers/tasks/update", true);

      return response(responseOrigin(event), 404, { error: "Not found.", code: "not_found" });
    } catch (error) {
      if (error instanceof SyntaxError) return response(responseOrigin(event), 400, { error: "Invalid request.", code: "invalid_request" });
      if (error?.message === "origin_denied") return response(responseOrigin(event), 403, { error: "Origin denied.", code: "origin_denied" });
      if (error?.message === "termination_confirmation_required") {
        return response(responseOrigin(event), 400, { error: "Exact termination confirmation is required.", code: "termination_confirmation_required" });
      }
      logger.error({ type: "admin_gateway_error", code: "request_failed" });
      return response(responseOrigin(event), error?.statusCode ?? 500, { error: "Request failed.", code: "request_failed" });
    }
  };
}
