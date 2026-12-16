import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import { ADMIN_COOKIE, SSO_COOKIE, createAdminConsoleGateway } from "../src/gateway.js";

const operatorEmail = "op@example.com";
const upstreamSecret = "upstream-secret-0123456789-abcdefghijklmnopqrstuvwxyz";
const sessionSecret = "session-secret-0123456789-abcdefghijklmnopqrstuvwxyz";
const origin = "https://admin.solve-lang.com";
const upstreamBase = "https://api.example.execute-api.us-east-2.amazonaws.com";
const accountId = "acct_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const issuer = "https://auth.example.test";
const clientId = "solvelang-admin";
const NOW_MS = 1_800_000_000_000;
const NOW_S = Math.floor(NOW_MS / 1000);

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test-key-1", alg: "RS256", use: "sig" };

function b64(value) {
  return Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");
}

function mintIdToken(claims = {}, { kid = "test-key-1", key = privateKey } = {}) {
  const header = b64({ alg: "RS256", kid, typ: "JWT" });
  const payload = b64({
    iss: issuer,
    aud: clientId,
    exp: NOW_S + 600,
    iat: NOW_S,
    sub: "authentik-user-1",
    email: operatorEmail,
    email_verified: true,
    ...claims,
  });
  const signature = sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), key).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

// The fake world: Authentik (discovery/JWKS/token) + the api-access
// upstream double (SSO assertion door). `world.idToken` is what the
// token endpoint hands back; tests set it per scenario.
function makeWorld() {
  const world = { idToken: null, upstreamCalls: [] };
  world.fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target === `${issuer}/.well-known/openid-configuration`) {
      return new Response(JSON.stringify({
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/jwks`,
      }), { status: 200 });
    }
    if (target === `${issuer}/jwks`) return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 });
    if (target === `${issuer}/token`) {
      const params = new URLSearchParams(options.body);
      assert.equal(params.get("grant_type"), "authorization_code");
      assert.equal(params.get("client_id"), clientId);
      assert.ok(params.get("code_verifier"));
      return new Response(JSON.stringify({ id_token: world.idToken, access_token: "at", token_type: "Bearer" }), { status: 200 });
    }
    if (target.endsWith("/internal/admin/session/sso")) {
      world.upstreamCalls.push({ url: target, options });
      const body = JSON.parse(options.body);
      if (body.email === operatorEmail) {
        return new Response(JSON.stringify({ operator: { accountId, email: operatorEmail, username: "op" } }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: "Invalid credentials.", code: "invalid_credentials" }), { status: 401 });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  return world;
}

function app(world, overrides = {}) {
  return createAdminConsoleGateway({
    upstreamBase,
    upstreamSecret,
    adminOrigin: origin,
    sessionSecret,
    sso: { issuer, clientId, clientSecret: "test-client-secret-0123456789", redirectUri: "https://www.solve-lang.com/admin/gateway/auth/callback" },
    now: () => NOW_MS,
    random: (size) => Buffer.alloc(size, 7),
    fetchImpl: world.fetchImpl,
    logger: { warn() {}, error() {} },
    ...overrides,
  });
}

function event(method, path, { headers = {}, cookies, query } = {}) {
  return {
    rawPath: `/admin-gateway${path}`,
    headers: { origin, ...headers },
    cookies,
    queryStringParameters: query,
    requestContext: { http: { method, sourceIp: "203.0.113.5" } },
  };
}

function cookieFrom(response, name) {
  const cookie = (response.cookies ?? []).find((entry) => entry.startsWith(`${name}=`));
  assert.ok(cookie, `expected a ${name} cookie`);
  return cookie.split(";")[0].slice(`${name}=`.length);
}

async function beginLogin(application) {
  const login = await application(event("GET", "/auth/login"));
  assert.equal(login.statusCode, 302);
  const location = new URL(login.headers.location);
  assert.equal(location.origin + location.pathname, `${issuer}/authorize`);
  assert.equal(location.searchParams.get("client_id"), clientId);
  assert.equal(location.searchParams.get("code_challenge_method"), "S256");
  const state = location.searchParams.get("state");
  const nonce = location.searchParams.get("nonce");
  assert.ok(state && nonce);
  return { state, nonce, cookie: cookieFrom(login, SSO_COOKIE) };
}

test("sso login completes the code flow and issues the standard admin session", async () => {
  const world = makeWorld();
  const application = app(world);
  const { state, nonce, cookie } = await beginLogin(application);
  world.idToken = mintIdToken({ nonce });

  const callback = await application(event("GET", "/auth/callback", {
    cookies: [`${SSO_COOKIE}=${cookie}`],
    query: { code: "the-code", state },
  }));
  assert.equal(callback.statusCode, 302);
  assert.equal(callback.headers.location, `${origin}/admin/`);
  const sessionToken = cookieFrom(callback, ADMIN_COOKIE);
  assert.equal(cookieFrom(callback, SSO_COOKIE), "");

  // The upstream assertion carried the admin secret and the
  // verified email, and nothing else.
  assert.equal(world.upstreamCalls.length, 1);
  assert.equal(world.upstreamCalls[0].options.headers["x-solvelang-admin-secret"], upstreamSecret);
  assert.deepEqual(JSON.parse(world.upstreamCalls[0].options.body), { email: operatorEmail });

  // The issued cookie is a real gateway session.
  const session = await application(event("GET", "/session", { cookies: [`${ADMIN_COOKIE}=${sessionToken}`] }));
  assert.equal(session.statusCode, 200);
  assert.equal(JSON.parse(session.body).operator.email, operatorEmail);
});

test("sso callback refuses state mismatch, bad nonce, wrong audience, expired and unverified-email tokens", async () => {
  const scenarios = [
    ["state mismatch", (ctx) => ({ state: "forged-state", token: mintIdToken({ nonce: ctx.nonce }) })],
    ["nonce mismatch", (ctx) => ({ state: ctx.state, token: mintIdToken({ nonce: "other-nonce" }) })],
    ["wrong audience", (ctx) => ({ state: ctx.state, token: mintIdToken({ nonce: ctx.nonce, aud: "someone-else" }) })],
    ["expired", (ctx) => ({ state: ctx.state, token: mintIdToken({ nonce: ctx.nonce, exp: NOW_S - 10 }) })],
    ["unverified email", (ctx) => ({ state: ctx.state, token: mintIdToken({ nonce: ctx.nonce, email_verified: false }) })],
    ["wrong issuer", (ctx) => ({ state: ctx.state, token: mintIdToken({ nonce: ctx.nonce, iss: "https://evil.example.test" }) })],
  ];
  for (const [name, build] of scenarios) {
    const world = makeWorld();
    const application = app(world);
    const ctx = await beginLogin(application);
    const { state, token } = build(ctx);
    world.idToken = token;
    const callback = await application(event("GET", "/auth/callback", {
      cookies: [`${SSO_COOKIE}=${ctx.cookie}`],
      query: { code: "the-code", state },
    }));
    assert.equal(callback.statusCode, 302, name);
    assert.equal(callback.headers.location, `${origin}/admin/?sso_error=1`, name);
    assert.equal((callback.cookies ?? []).some((entry) => entry.startsWith(`${ADMIN_COOKIE}=`) && !entry.startsWith(`${ADMIN_COOKIE}=;`)), false, name);
    assert.equal(world.upstreamCalls.length, 0, name);
  }
});

test("sso callback refuses a verified identity the operator gate rejects", async () => {
  const world = makeWorld();
  const application = app(world);
  const { state, nonce, cookie } = await beginLogin(application);
  world.idToken = mintIdToken({ nonce, email: "intruder@example.com" });
  const callback = await application(event("GET", "/auth/callback", {
    cookies: [`${SSO_COOKIE}=${cookie}`],
    query: { code: "the-code", state },
  }));
  assert.equal(callback.statusCode, 302);
  assert.equal(callback.headers.location, `${origin}/admin/?sso_error=1`);
  assert.equal(world.upstreamCalls.length, 1);
});

test("sso routes are dark when SSO is not configured", async () => {
  const world = makeWorld();
  const application = app(world, { sso: undefined });
  const login = await application(event("GET", "/auth/login"));
  assert.equal(login.statusCode, 404);
  const callback = await application(event("GET", "/auth/callback", { query: { code: "x", state: "y" } }));
  assert.equal(callback.statusCode, 404);
});
