import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ADMIN_COOKIE, createAdminConsoleGateway } from "../src/gateway.js";

const password = "correct horse battery staple";
const operatorEmail = "op@example.com";
const upstreamSecret = "upstream-secret-0123456789-abcdefghijklmnopqrstuvwxyz";
const sessionSecret = "session-secret-0123456789-abcdefghijklmnopqrstuvwxyz";
const origin = "https://www.solve-lang.com";
const upstreamBase = "https://api.example.execute-api.us-east-2.amazonaws.com";
const accountId = "acct_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

// The upstream double: api-access answers the delegated operator
// login; every other upstream call returns a generic 200.
async function upstreamDouble(url, options) {
  if (String(url).endsWith("/internal/admin/session/login")) {
    const body = JSON.parse(options.body);
    if (body.email === operatorEmail && body.password === password) {
      return new Response(JSON.stringify({ operator: { accountId, email: operatorEmail, username: "op" } }), { status: 200 });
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

// Console requests arrive under /admin on the main domain: statics
// at /admin and /admin/<asset> (before login, without any cookie),
// the data API at /admin/gateway/* (legacy mount: /admin-gateway/*).
function rawEvent(method, rawPath, { headers = {}, cookies, query, body } = {}) {
  return {
    rawPath,
    headers,
    cookies,
    queryStringParameters: query,
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: { http: { method, sourceIp: "203.0.113.5" } },
  };
}

function gatewayEvent(mount, method, path, options = {}) {
  return rawEvent(method, `${mount}${path}`, {
    ...options,
    headers: { origin, ...(options.headers ?? {}) },
  });
}

function cookieToken(response) {
  const cookie = response.cookies?.[0];
  assert.ok(cookie?.startsWith(`${ADMIN_COOKIE}=`));
  return cookie.split(";")[0].slice(`${ADMIN_COOKIE}=`.length);
}

test("gateway serves the console page and its assets under /admin, without a session", async () => {
  const application = app();

  const page = await application(rawEvent("GET", "/admin"));
  assert.equal(page.statusCode, 200);
  assert.equal(page.headers["content-type"], "text/html; charset=utf-8");
  assert.equal(page.headers["cache-control"], "no-store");
  assert.match(page.body, /id="business-results"/);

  const index = await application(rawEvent("GET", "/admin/index.html"));
  assert.equal(index.statusCode, 200);
  assert.equal(index.body, page.body);

  const script = await application(rawEvent("GET", "/admin/app.js"));
  assert.equal(script.statusCode, 200);
  assert.equal(script.headers["content-type"], "text/javascript; charset=utf-8");
  assert.equal(script.headers["cache-control"], "no-store");
  // The served app.js is the merged Slice C build (Business module).
  assert.match(script.body, /First snapshot pending/);

  const config = await application(rawEvent("GET", "/admin/config.js"));
  assert.equal(config.statusCode, 200);
  assert.equal(config.headers["content-type"], "text/javascript; charset=utf-8");
  // The page calls the data API on its own origin under /admin/gateway.
  assert.match(config.body, /\/admin\/gateway/);

  const styles = await application(rawEvent("GET", "/admin/styles.css"));
  assert.equal(styles.statusCode, 200);
  assert.equal(styles.headers["content-type"], "text/css; charset=utf-8");
  assert.equal(styles.headers["cache-control"], "no-store");

  const head = await application(rawEvent("HEAD", "/admin"));
  assert.equal(head.statusCode, 200);
  assert.equal(head.headers["content-type"], "text/html; charset=utf-8");
  assert.equal(head.body, "");
});

test("packaged statics stay byte-identical to the reviewed console source", async () => {
  for (const file of ["index.html", "app.js", "styles.css", "config.js"]) {
    const packaged = await readFile(new URL(`../src/static/${file}`, import.meta.url), "utf8");
    const source = await readFile(new URL(`../../../admin-console-static/${file}`, import.meta.url), "utf8");
    assert.equal(packaged, source, `${file} drifted from admin-console-static`);
  }
});

test("paths outside the /admin mount are 404, and bare data paths are never proxied", async () => {
  const calls = [];
  const application = app({
    fetchImpl: async (url, options) => {
      calls.push(String(url));
      return upstreamDouble(url, options);
    },
  });

  // The assets moved under /admin: the site root and bare asset
  // paths are not the gateway's to serve.
  assert.equal((await application(rawEvent("GET", "/"))).statusCode, 404);
  assert.equal((await application(rawEvent("GET", "/app.js"))).statusCode, 404);

  const unknown = await application(rawEvent("GET", "/admin/favicon.ico"));
  assert.equal(unknown.statusCode, 404);
  assert.equal(JSON.parse(unknown.body).code, "not_found");

  const posted = await application(rawEvent("POST", "/admin/app.js"));
  assert.equal(posted.statusCode, 404);

  // The data routes exist only under the gateway mounts: the same
  // path without the mount must never be proxied upstream.
  const bare = await application(rawEvent("GET", "/admin/metrics"));
  assert.equal(bare.statusCode, 404);
  assert.equal(calls.length, 0);
});

test("data API under /admin/gateway dispatches to the existing routes with the session lock intact", async () => {
  const calls = [];
  const application = app({
    fetchImpl: async (url, options) => {
      calls.push(String(url));
      return upstreamDouble(url, options);
    },
  });

  const denied = await application(gatewayEvent("/admin/gateway", "GET", "/metrics", { query: { limit: "30" } }));
  assert.equal(denied.statusCode, 401);
  assert.equal(JSON.parse(denied.body).code, "admin_session_required");

  const login = await application(gatewayEvent("/admin/gateway", "POST", "/session/login", { body: { email: operatorEmail, password } }));
  assert.equal(login.statusCode, 200);
  const token = cookieToken(login);
  calls.length = 0;

  const metrics = await application(gatewayEvent("/admin/gateway", "GET", "/metrics", {
    cookies: [`${ADMIN_COOKIE}=${token}`],
    query: { limit: "30" },
  }));
  assert.equal(metrics.statusCode, 200);
  assert.match(calls[0], /\/internal\/admin\/metrics\?limit=30$/);
});

test("legacy /admin-gateway mount keeps working during the transition", async () => {
  const calls = [];
  const application = app({
    fetchImpl: async (url, options) => {
      calls.push(String(url));
      return upstreamDouble(url, options);
    },
  });

  const login = await application(gatewayEvent("/admin-gateway", "POST", "/session/login", { body: { email: operatorEmail, password } }));
  assert.equal(login.statusCode, 200);
  const token = cookieToken(login);
  calls.length = 0;

  const metrics = await application(gatewayEvent("/admin-gateway", "GET", "/metrics", {
    cookies: [`${ADMIN_COOKIE}=${token}`],
    query: { limit: "30" },
  }));
  assert.equal(metrics.statusCode, 200);
  assert.match(calls[0], /\/internal\/admin\/metrics\?limit=30$/);
});

test("template mounts the console at /admin on the gateway API — no subdomain machinery", async () => {
  const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");
  assert.match(template, /RouteKey: 'ANY \/admin\/\{proxy\+\}'/);
  assert.match(template, /RouteKey: 'ANY \/admin'/);
  // Legacy mount retained for backward compatibility.
  assert.match(template, /RouteKey: 'ANY \/admin-gateway\/\{proxy\+\}'/);
  // The console is a path on the main domain: no certificate, custom
  // domain or API mapping resources anywhere in the template.
  assert.doesNotMatch(template, /CertificateManager|ApiGatewayV2::DomainName|ApiGatewayV2::ApiMapping/);
});
