import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  ADMIN_COOKIE,
  createAdminConsoleGateway,
  createSessionCodec,
} from "../src/gateway.js";

const password = "correct horse battery staple";
const operatorEmail = "op@example.com";
const upstreamSecret = "upstream-secret-0123456789-abcdefghijklmnopqrstuvwxyz";
const sessionSecret = "session-secret-0123456789-abcdefghijklmnopqrstuvwxyz";
const origin = "https://admin.solve-lang.com";
const upstreamBase = "https://api.example.execute-api.us-east-2.amazonaws.com";
const accountId = "acct_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

function event(method, path, { body, headers = {}, cookies, query, sourceIp = "203.0.113.5" } = {}) {
  return {
    rawPath: `/admin-gateway${path}`,
    headers: { origin, ...headers },
    cookies,
    queryStringParameters: query,
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: { http: { method, sourceIp } },
  };
}

function cookieToken(response) {
  const cookie = response.cookies?.[0];
  assert.ok(cookie?.startsWith(`${ADMIN_COOKIE}=`));
  return cookie.split(";")[0].slice(`${ADMIN_COOKIE}=`.length);
}

// The upstream double: api-access answers the delegated operator
// login; every other upstream call returns a generic 200.
async function upstreamDouble(url, options) {
  if (String(url).endsWith("/internal/admin/session/login")) {
    const body = JSON.parse(options.body);
    if (body.email === operatorEmail && body.password === password) {
      return new Response(JSON.stringify({ operator: { accountId, email: operatorEmail, username: "op" } }), { status: 200 });
    }
    if (body.email === operatorEmail && body.password === "totp-password") {
      return new Response(JSON.stringify({ error: "An authenticator code is required.", code: "admin_totp_required" }), { status: 401 });
    }
    return new Response(JSON.stringify({ error: "Invalid credentials.", code: "invalid_credentials" }), { status: 401 });
  }
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
}

function app(overrides = {}) {
  return createAdminConsoleGateway({
    upstreamBase,
    upstreamSecret,
    adminOrigin: origin,
    sessionSecret,
    now: () => 1_800_000_000_000,
    random: (size) => Buffer.alloc(size, 7),
    fetchImpl: upstreamDouble,
    logger: { warn() {}, error() {} },
    ...overrides,
  });
}

test("login delegates credential verification upstream and relays the verdict", async () => {
  const calls = [];
  const application = app({
    fetchImpl: async (url, options) => {
      calls.push({ url: String(url), options });
      return upstreamDouble(url, options);
    },
  });
  const accepted = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  assert.equal(accepted.statusCode, 200);
  assert.equal(calls[0].url, `${upstreamBase}/internal/admin/session/login`);
  assert.equal(calls[0].options.headers["x-solvelang-admin-secret"], upstreamSecret);
  assert.deepEqual(JSON.parse(calls[0].options.body), { email: operatorEmail, password });
  assert.equal(JSON.parse(accepted.body).operator.email, operatorEmail);

  const totp = await application(event("POST", "/session/login", { body: { email: operatorEmail, password: "totp-password" } }));
  assert.equal(totp.statusCode, 401);
  assert.equal(JSON.parse(totp.body).code, "admin_totp_required");
});

test("signed sessions reject tampering and expiry", () => {
  let now = 1_800_000_000_000;
  const codec = createSessionCodec(sessionSecret, { now: () => now, random: (size) => Buffer.alloc(size, 3) });
  const token = codec.issue();
  assert.equal(codec.read(token)?.v, 1);
  assert.equal(codec.read(`${token}x`), null);
  now += 9 * 60 * 60 * 1000;
  assert.equal(codec.read(token), null);
});

test("login returns only a signed HttpOnly session and never exposes the upstream admin secret", async () => {
  const application = app();
  const denied = await application(event("POST", "/session/login", { body: { email: operatorEmail, password: "incorrect-password" } }));
  assert.equal(denied.statusCode, 401);
  assert.doesNotMatch(denied.body, /upstream-secret/);

  const accepted = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  assert.equal(accepted.statusCode, 200);
  assert.match(accepted.cookies[0], /HttpOnly/);
  assert.match(accepted.cookies[0], /Secure/);
  assert.match(accepted.cookies[0], /SameSite=Strict/);
  assert.doesNotMatch(accepted.body, /upstream-secret|session-secret/);
  const payload = JSON.parse(accepted.body);
  assert.equal(payload.authenticated, true);
  assert.equal(typeof payload.csrfToken, "string");
});

test("proxy is session-bound, exact-origin protected, CSRF protected, and injects the upstream secret server-side only", async () => {
  const calls = [];
  const application = app({
    fetchImpl: async (url, options) => {
      if (String(url).endsWith("/internal/admin/session/login")) return upstreamDouble(url, options);
      calls.push({ url: String(url), options });
      return new Response(JSON.stringify({ profile: { accountId } }), { status: 200 });
    },
  });
  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  const csrf = JSON.parse(login.body).csrfToken;
  calls.length = 0;

  const noCsrf = await application(event("POST", "/crm/profile", { cookies: [`${ADMIN_COOKIE}=${token}`], body: { identity: { accountId }, profile: {} } }));
  assert.equal(noCsrf.statusCode, 403);
  assert.equal(calls.length, 0);

  const ok = await application(event("POST", "/crm/profile", {
    cookies: [`${ADMIN_COOKIE}=${token}`],
    headers: { "x-solvelang-csrf": csrf },
    body: { identity: { accountId }, profile: { stage: "active" } },
  }));
  assert.equal(ok.statusCode, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.headers["x-solvelang-admin-secret"], upstreamSecret);
  assert.doesNotMatch(ok.body, new RegExp(upstreamSecret));

  const wrongOrigin = await application({ ...event("GET", "/customers"), headers: { origin: "https://evil.example" }, cookies: [`${ADMIN_COOKIE}=${token}`] });
  assert.equal(wrongOrigin.statusCode, 403);
});

test("irreversible termination requires exact server-side confirmation and strips it before upstream forwarding", async () => {
  const calls = [];
  const application = app({ fetchImpl: async (url, options) => { if (String(url).endsWith("/internal/admin/session/login")) return upstreamDouble(url, options); calls.push({ url: String(url), options }); return new Response("{}", { status: 200 }); } });
  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  const csrf = JSON.parse(login.body).csrfToken;
  calls.length = 0;
  const headers = { "x-solvelang-csrf": csrf };
  const cookies = [`${ADMIN_COOKIE}=${token}`];
  const mutation = { accountId, state: "terminated", reason: "confirmed violation", requestId: "terminate-12345678" };

  const denied = await application(event("POST", "/account-access", { cookies, headers, body: { ...mutation, confirmation: "TERMINATE wrong" } }));
  assert.equal(denied.statusCode, 400);
  assert.equal(JSON.parse(denied.body).code, "termination_confirmation_required");
  assert.equal(calls.length, 0);

  const allowed = await application(event("POST", "/account-access", { cookies, headers, body: { ...mutation, confirmation: `TERMINATE ${accountId}` } }));
  assert.equal(allowed.statusCode, 200);
  assert.equal(calls.length, 1);
  const forwarded = JSON.parse(calls[0].options.body);
  assert.equal(forwarded.state, "terminated");
  assert.equal(forwarded.accountId, accountId);
  assert.equal("confirmation" in forwarded, false);
});

test("gateway exposes only the reviewed upstream route allowlist", async () => {
  const calls = [];
  const application = app({ fetchImpl: async (url, options) => { if (String(url).endsWith("/internal/admin/session/login")) return upstreamDouble(url, options); calls.push(String(url)); return new Response("{}", { status: 200 }); } });
  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  const cookies = [`${ADMIN_COOKIE}=${token}`];
  calls.length = 0;

  await application(event("GET", "/customers", { cookies, query: { email: "owner@example.com", ignored: "secret" } }));
  assert.match(calls[0], /\/internal\/admin\/customers\?email=owner%40example.com$/);
  assert.doesNotMatch(calls[0], /ignored/);

  const unknown = await application(event("GET", "/proxy-anything", { cookies }));
  assert.equal(unknown.statusCode, 404);
});

test("SAM contract is opt-in and never puts the upstream secret into a browser/static parameter", async () => {
  const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");
  assert.match(template, /AdminConsoleGatewayEnabled:/);
  assert.match(template, /Default: "false"/);
  assert.match(template, /UpstreamAdminSecret:\n    Type: String\n    NoEcho: true/);
  assert.match(template, /AdminPasswordScrypt:\n    Type: String\n    NoEcho: true/);
  assert.match(template, /AdminSessionSecret:\n    Type: String\n    NoEcho: true/);
  assert.doesNotMatch(template, /NEXT_PUBLIC|Output.*Secret|Value:.*UpstreamAdminSecret/);
});

test("proxied requests carry the named operator as the audit actor", async () => {
  const calls = [];
  const application = app({
    fetchImpl: async (url, options) => {
      if (String(url).endsWith("/internal/admin/session/login")) return upstreamDouble(url, options);
      calls.push({ url: String(url), options });
      return new Response("{}", { status: 200 });
    },
  });
  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  await application(event("GET", "/customers", { cookies: [`${ADMIN_COOKIE}=${token}`], query: { accountId } }));
  assert.equal(calls[0].options.headers["x-solvelang-admin-actor"], operatorEmail);
  assert.equal(calls[0].options.headers["x-solvelang-admin-secret"], upstreamSecret);
});

test("session endpoint reports the signed-in operator identity", async () => {
  const application = app();
  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  const session = await application(event("GET", "/session", { cookies: [`${ADMIN_COOKIE}=${token}`] }));
  assert.equal(session.statusCode, 200);
  const payload = JSON.parse(session.body);
  assert.equal(payload.operator.email, operatorEmail);
  assert.equal(payload.operator.accountId, accountId);
});

test("module routes proxy to the reviewed upstream paths with whitelisted query keys", async () => {
  const calls = [];
  const application = app({
    fetchImpl: async (url, options) => {
      if (String(url).endsWith("/internal/admin/session/login")) return upstreamDouble(url, options);
      calls.push(String(url));
      return new Response("{}", { status: 200 });
    },
  });
  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  const cookies = [`${ADMIN_COOKIE}=${token}`];

  await application(event("GET", "/accounts", { cookies, query: { query: "examp", plan: "developer", status: "active", ignored: "x" } }));
  assert.match(calls[0], /\/internal\/admin\/accounts\?query=examp&plan=developer&status=active$/);

  await application(event("GET", "/balances", { cookies }));
  assert.match(calls[1], /\/internal\/admin\/balances$/);

  await application(event("GET", "/accounting", { cookies, query: { email: operatorEmail, ignored: "x" } }));
  assert.match(calls[2], /\/internal\/admin\/accounting\?email=op%40example.com$/);

  await application(event("GET", "/metrics", { cookies, query: { limit: "30", ignored: "x" } }));
  assert.match(calls[3], /\/internal\/admin\/metrics\?limit=30$/);

  await application(event("GET", "/metrics/day", { cookies, query: { date: "2026-12-05" } }));
  assert.match(calls[4], /\/internal\/admin\/metrics\/day\?date=2026-12-05$/);
});

test("metrics routes require a signed session like every other module route", async () => {
  const application = app();
  const denied = await application(event("GET", "/metrics", { query: { limit: "30" } }));
  assert.equal(denied.statusCode, 401);
  assert.equal(JSON.parse(denied.body).code, "admin_session_required");

  const deniedDay = await application(event("GET", "/metrics/day", { query: { date: "2026-12-05" } }));
  assert.equal(deniedDay.statusCode, 401);
  assert.equal(JSON.parse(deniedDay.body).code, "admin_session_required");
});

test("template no longer wires any password hash into the gateway function", async () => {
  const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");
  assert.doesNotMatch(template, /SOLVELANG_ADMIN_PASSWORD_SCRYPT/);
});

test("comma allowlist accepts www and apex console origins and echoes the requesting origin", async () => {
  const application = app({ adminOrigin: "https://www.solve-lang.com,https://solve-lang.com" });

  for (const consoleOrigin of ["https://www.solve-lang.com", "https://solve-lang.com"]) {
    const login = await application(event("POST", "/session/login", {
      headers: { origin: consoleOrigin },
      body: { email: operatorEmail, password },
    }));
    assert.equal(login.statusCode, 200);
    assert.equal(login.headers["access-control-allow-origin"], consoleOrigin);
    const token = cookieToken(login);

    const session = await application(event("GET", "/session", {
      headers: { origin: consoleOrigin },
      cookies: [`${ADMIN_COOKIE}=${token}`],
    }));
    assert.equal(session.statusCode, 200);
    assert.equal(session.headers["access-control-allow-origin"], consoleOrigin);

    const proxied = await application(event("GET", "/customers", {
      headers: { origin: consoleOrigin },
      cookies: [`${ADMIN_COOKIE}=${token}`],
    }));
    assert.equal(proxied.statusCode, 200);
    assert.equal(proxied.headers["access-control-allow-origin"], consoleOrigin);
  }

  const denied = await application(event("POST", "/session/login", {
    headers: { origin: "https://evil.example" },
    body: { email: operatorEmail, password },
  }));
  assert.equal(denied.statusCode, 403);
  assert.equal(JSON.parse(denied.body).code, "origin_denied");
  // A denied origin never gets its own origin reflected back.
  assert.equal(denied.headers["access-control-allow-origin"], "https://www.solve-lang.com");
});

test("allowlist rejects non-HTTPS entries at startup", () => {
  assert.throws(
    () => app({ adminOrigin: "https://www.solve-lang.com,http://solve-lang.com" }),
    /Admin origin must use HTTPS/,
  );
});

test("GET routes accept an allowlisted Referer when Origin is absent (browsers omit Origin on same-origin GETs)", async () => {
  const application = app();
  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  const cookies = [`${ADMIN_COOKIE}=${token}`];

  // No Origin + allowlisted Referer: the data GET is proxied.
  const proxied = await application({ ...event("GET", "/customers"), headers: { origin: undefined, referer: `${origin}/admin` }, cookies });
  assert.equal(proxied.statusCode, 200);

  // No Origin + foreign Referer: denied.
  const evilReferer = await application({ ...event("GET", "/customers"), headers: { origin: undefined, referer: "https://evil.example.com/" }, cookies });
  assert.equal(evilReferer.statusCode, 403);
  assert.equal(JSON.parse(evilReferer.body).code, "origin_denied");

  // No Origin + no Referer: proxied. This is the console's own real
  // shape — the page's no-referrer meta strips Referer and browsers
  // omit Origin on same-origin GETs — and the check runs behind the
  // session gate, whose __Host SameSite=Strict cookie no cross-site
  // request can carry. (Was "denied" until Dec 8, when exactly this
  // case turned out to be every data call the console makes.)
  const noSignals = await application({ ...event("GET", "/customers"), headers: { origin: undefined }, cookies });
  assert.equal(noSignals.statusCode, 200);

  // GET /session with no Origin + allowlisted Referer: normal answer.
  const session = await application({ ...event("GET", "/session"), headers: { origin: undefined, referer: `${origin}/admin` }, cookies });
  assert.equal(session.statusCode, 200);
  assert.equal(JSON.parse(session.body).authenticated, true);

  // POST login with no Origin stays denied, even with a good Referer.
  const loginNoOrigin = await application(event("POST", "/session/login", { headers: { origin: undefined, referer: `${origin}/admin` }, body: { email: operatorEmail, password } }));
  assert.equal(loginNoOrigin.statusCode, 403);
  assert.equal(JSON.parse(loginNoOrigin.body).code, "origin_denied");
});

test("governance routes stay dark (404) when Merge Governance is not configured", async () => {
  const application = app();
  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  const cookies = [`${ADMIN_COOKIE}=${token}`];
  const board = await application(event("GET", "/governance/board", { cookies, query: { owner: "saiidz", repo: "upcomingsounds-private" } }));
  assert.equal(board.statusCode, 404);
  const queue = await application(event("GET", "/governance/queue", { cookies }));
  assert.equal(queue.statusCode, 404);
});

test("governance proxy is session-bound and carries the MGOV admin token server-side only", async () => {
  const mgovBase = "https://mgov.example.execute-api.us-east-2.amazonaws.com";
  const mgovToken = "mgov-admin-token-0123456789";
  const tenantId = "acct_b234472a01a209f69aadac7f145c2dbe";
  const calls = [];
  const application = app({
    mgov: { base: mgovBase, adminToken: mgovToken, tenantId },
    fetchImpl: async (url, options) => {
      if (String(url).endsWith("/internal/admin/session/login")) return upstreamDouble(url, options);
      calls.push({ url: String(url), options });
      return new Response(JSON.stringify({ queue: [], stageCounts: {} }), { status: 200 });
    },
  });

  const anonymous = await application(event("GET", "/governance/board", { query: { owner: "saiidz", repo: "upcomingsounds-private" } }));
  assert.equal(anonymous.statusCode, 401);
  assert.equal(calls.length, 0);

  const login = await application(event("POST", "/session/login", { body: { email: operatorEmail, password } }));
  const token = cookieToken(login);
  const cookies = [`${ADMIN_COOKIE}=${token}`];

  const board = await application(event("GET", "/governance/board", { cookies, query: { owner: "saiidz", repo: "upcomingsounds-private", page: "9" } }));
  assert.equal(board.statusCode, 200);
  assert.deepEqual(JSON.parse(board.body), { queue: [], stageCounts: {} });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${mgovBase}/tenants/${tenantId}/board?owner=saiidz&repo=upcomingsounds-private`);
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[0].options.headers["x-admin-token"], mgovToken);
  assert.equal(calls[0].options.headers["x-solvelang-admin-actor"], operatorEmail);
  assert.doesNotMatch(board.body, /mgov-admin-token/);

  const wrongOrigin = await application({ ...event("GET", "/governance/board"), headers: { origin: "https://evil.example" }, cookies });
  assert.equal(wrongOrigin.statusCode, 403);
  assert.equal(calls.length, 1);
});
