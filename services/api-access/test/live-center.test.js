import assert from "node:assert/strict";
import test from "node:test";
import { createApiAccessHandler } from "../src/api-handler.js";
import { parseApiAccessEnvironment } from "../src/config.js";
import { createLiveCenterService } from "../src/live-center.js";
import { ApiAccessError } from "../src/service.js";

const ADMIN_SECRET = "test-admin-secret-with-at-least-32-chars";
const BOARD_PATH = "/customer/live-center/board";

const PILOT_CONFIG = {
  enabled: true,
  baseUrl: "https://pilot.example.com",
  adminToken: "pilot-admin-token",
  tenant: "saiidz-pilot",
  owner: "saiidz",
  repo: "upcomingsounds-private",
  installationId: "179351888",
};

const BOARD = {
  repo: "saiidz/upcomingsounds-private",
  queue: [{ number: 42, title: "Fix the thing", position: 1, state: "QUEUED" }],
  pullRequests: [],
  runners: [],
  ownerActions: [],
};

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return { ok, status, async json() { return body; } };
}

// --- config ---------------------------------------------------------------

function baseEnvironment(overrides = {}) {
  return {
    API_ACCESS_ENABLED: "true",
    API_KEY_PEPPER: "p".repeat(32),
    API_ACCOUNTS_TABLE: "accounts",
    API_KEYS_TABLE: "keys",
    API_USAGE_TABLE: "usage",
    API_USAGE_IDEMPOTENCY_TABLE: "idempotency",
    API_SUBSCRIPTION_EVENTS_TABLE: "events",
    API_ACCESS_ADMIN_SECRET: ADMIN_SECRET,
    SITE_ORIGIN: "https://www.solve-lang.com",
    ...overrides,
  };
}

test("live center config is disabled until every pilot pointer is set", () => {
  const unset = parseApiAccessEnvironment(baseEnvironment());
  assert.equal(unset.liveCenter.enabled, false);
  assert.equal(unset.liveCenter.baseUrl, undefined);

  const partial = parseApiAccessEnvironment(baseEnvironment({
    MGOV_PILOT_BASE_URL: "https://pilot.example.com",
    MGOV_ADMIN_TOKEN: "pilot-admin-token",
  }));
  assert.equal(partial.liveCenter.enabled, false);
  assert.equal(partial.liveCenter.tenant, undefined);
});

test("live center config parses the full pilot pointer set", () => {
  const parsed = parseApiAccessEnvironment(baseEnvironment({
    MGOV_PILOT_BASE_URL: "https://pilot.example.com",
    MGOV_ADMIN_TOKEN: "pilot-admin-token",
    MGOV_PILOT_TENANT: "saiidz-pilot",
    MGOV_PILOT_OWNER: "saiidz",
    MGOV_PILOT_REPO: "upcomingsounds-private",
    MGOV_PILOT_INSTALLATION_ID: "179351888",
  }));
  assert.deepEqual(parsed.liveCenter, PILOT_CONFIG);
});

// --- service ---------------------------------------------------------------

test("unconfigured live center service fails closed with 503 and never fetches", async () => {
  let fetches = 0;
  const service = createLiveCenterService({
    config: { enabled: false },
    fetchImpl: async () => { fetches += 1; return jsonResponse(BOARD); },
  });
  await assert.rejects(
    service.getBoard(),
    (error) => error instanceof ApiAccessError && error.statusCode === 503 && error.code === "mgov_not_configured",
  );
  assert.equal(fetches, 0);
});

test("live center service calls the pilot board endpoint with the admin token and passes the board through", async () => {
  const seen = [];
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async (url, options) => { seen.push({ url, options }); return jsonResponse(BOARD); },
  });
  const board = await service.getBoard();
  assert.deepEqual(board, BOARD);
  assert.equal(seen.length, 1);
  assert.equal(
    seen[0].url,
    "https://pilot.example.com/tenants/saiidz-pilot/board?owner=saiidz&repo=upcomingsounds-private&installationId=179351888",
  );
  assert.equal(seen[0].options.method, "GET");
  assert.equal(seen[0].options.headers["x-admin-token"], "pilot-admin-token");
});

test("live center service maps upstream failures to 502", async () => {
  const failingFetch = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => { throw new Error("connection refused"); },
  });
  await assert.rejects(
    failingFetch.getBoard(),
    (error) => error instanceof ApiAccessError && error.statusCode === 502 && error.code === "upstream_unavailable",
  );

  const errorStatus = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => jsonResponse({ error: "nope" }, { ok: false, status: 500 }),
  });
  await assert.rejects(
    errorStatus.getBoard(),
    (error) => error instanceof ApiAccessError && error.statusCode === 502 && error.code === "upstream_unavailable",
  );

  const badJson = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => ({ ok: true, status: 200, async json() { throw new Error("not json"); } }),
  });
  await assert.rejects(
    badJson.getBoard(),
    (error) => error instanceof ApiAccessError && error.statusCode === 502 && error.code === "upstream_unavailable",
  );
});

// --- handler ---------------------------------------------------------------

// Mirrors the merge-governance handler fixture: authenticate() throws
// 401 invalid_session when the sl_api_session cookie is missing/invalid.
function handlerFixture({ authenticated = true, liveCenter } = {}) {
  const customerAuth = {
    async authenticate() {
      if (!authenticated) throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
      return { accountId: "acct_session", email: "owner@example.com", csrfToken: "csrf_session" };
    },
    assertCsrf(session, presented) {
      if (presented !== session.csrfToken) throw new ApiAccessError(403, "invalid_csrf", "The request could not be verified.");
    },
  };
  const handler = createApiAccessHandler({
    service: {},
    enabled: true,
    adminSecret: ADMIN_SECRET,
    siteOrigin: "https://www.solve-lang.com",
    customerAccountsEnabled: true,
    customerAuth,
    customerAccount: {},
    liveCenter,
    logger: { error() {} },
  });
  return { handler };
}

function boardEvent() {
  return {
    requestContext: { http: { method: "GET", sourceIp: "127.0.0.1" } },
    rawPath: BOARD_PATH,
    headers: { cookie: "sl_api_session=sess_test" },
  };
}

test("unauthenticated board request is rejected by the session gate (401 invalid_session)", async () => {
  let calls = 0;
  const { handler } = handlerFixture({
    authenticated: false,
    liveCenter: { async getBoard() { calls += 1; return BOARD; } },
  });
  const response = await handler(boardEvent());
  assert.equal(response.statusCode, 401);
  assert.equal(JSON.parse(response.body).code, "invalid_session");
  assert.equal(calls, 0);
});

test("board route returns 503 mgov_not_configured when the live center is not wired", async () => {
  const { handler } = handlerFixture({ liveCenter: undefined });
  const response = await handler(boardEvent());
  assert.equal(response.statusCode, 503);
  assert.equal(JSON.parse(response.body).code, "mgov_not_configured");
});

test("board route passes the board JSON through unchanged for a signed-in customer", async () => {
  const { handler } = handlerFixture({
    liveCenter: { async getBoard() { return BOARD; } },
  });
  const response = await handler(boardEvent());
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), BOARD);
});

test("board route surfaces an upstream failure as 502", async () => {
  const { handler } = handlerFixture({
    liveCenter: {
      async getBoard() { throw new ApiAccessError(502, "upstream_unavailable", "Live Center is temporarily unavailable."); },
    },
  });
  const response = await handler(boardEvent());
  assert.equal(response.statusCode, 502);
  assert.equal(JSON.parse(response.body).code, "upstream_unavailable");
});

// --- pagination passthrough + the minutes seam -------------------------

test("minutes pointers join the config only when both are set", () => {
  const base = parseApiAccessEnvironment(baseEnvironment({
    MGOV_PILOT_BASE_URL: "https://pilot.example.com",
    MGOV_ADMIN_TOKEN: "pilot-admin-token",
    MGOV_PILOT_TENANT: "saiidz-pilot",
    MGOV_PILOT_OWNER: "saiidz",
    MGOV_PILOT_REPO: "upcomingsounds-private",
    MGOV_PILOT_INSTALLATION_ID: "179351888",
  }));
  assert.deepEqual(base.liveCenter, PILOT_CONFIG);

  const half = parseApiAccessEnvironment(baseEnvironment({
    RUNNERS_LEDGER_BASE_URL: "https://runners.example.com",
  }));
  assert.equal(half.liveCenter.minutesEnabled, undefined);

  const wired = parseApiAccessEnvironment(baseEnvironment({
    RUNNERS_LEDGER_BASE_URL: "https://runners.example.com",
    RUNNERS_LEDGER_ADMIN_TOKEN: "runners-token",
  }));
  assert.equal(wired.liveCenter.minutesEnabled, true);
  assert.equal(wired.liveCenter.minutesBaseUrl, "https://runners.example.com");
});

test("live center service forwards clean pagination params and drops dirty ones", async () => {
  const seen = [];
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async (url) => { seen.push(url); return jsonResponse(BOARD); },
    // TTL 0: every call revalidates upstream, so each URL the service
    // builds is observable here (dirty-param calls and the no-param
    // call build the same URL and would otherwise share a cache hit).
    boardCacheTtlMs: 0,
  });
  await service.getBoard({ page: "2", perPage: "25" });
  assert.match(seen[0], /&page=2&perPage=25$/);
  await service.getBoard({ page: "abc", perPage: "-1" });
  assert.doesNotMatch(seen[1], /page=/);
  await service.getBoard();
  assert.doesNotMatch(seen[2], /page=/);
});

test("minutes seam answers not-configured until the ledger pointers exist", async () => {
  let fetches = 0;
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => { fetches += 1; return jsonResponse({}); },
  });
  assert.deepEqual(await service.getMinutes(), { configured: false });
  assert.equal(fetches, 0);

  const disabled = createLiveCenterService({
    config: { enabled: false },
    fetchImpl: async () => { fetches += 1; return jsonResponse({}); },
  });
  await assert.rejects(
    disabled.getMinutes(),
    (error) => error instanceof ApiAccessError && error.statusCode === 503 && error.code === "mgov_not_configured",
  );
});

test("minutes seam proxies the ledger summary and stamps it configured", async () => {
  const seen = [];
  const service = createLiveCenterService({
    config: {
      ...PILOT_CONFIG,
      minutesEnabled: true,
      minutesBaseUrl: "https://runners.example.com",
      minutesAdminToken: "runners-token",
    },
    fetchImpl: async (url, options) => {
      seen.push({ url, options });
      return jsonResponse({ balances: [{ kind: "standard", minutesLeft: 812 }] });
    },
  });
  // The owner's session reads the pilot key's per-tenant breakdown
  // route; the upstream body passes through with configured stamped,
  // exactly like the combined summary did.
  const minutes = await service.getMinutes({
    accountId: "acct_b234472a01a209f69aadac7f145c2dbe",
    email: "saiidzeidan@gmail.com",
  });
  assert.equal(minutes.configured, true);
  assert.equal(minutes.balances[0].minutesLeft, 812);
  assert.equal(seen[0].url, "https://runners.example.com/accounts/saiidz-pilot/minutes-summary/tenants");
  assert.equal(seen[0].options.headers["x-admin-token"], "runners-token");
});

// --- per-account minutes resolution -------------------------------------

const MINUTES_CONFIG = {
  ...PILOT_CONFIG,
  minutesEnabled: true,
  minutesBaseUrl: "https://runners.example.com",
  minutesAdminToken: "runners-token",
};

function minutesService(seen, body) {
  return createLiveCenterService({
    config: MINUTES_CONFIG,
    fetchImpl: async (url, options) => {
      seen.push({ url, options });
      return jsonResponse(body);
    },
  });
}

test("minutes seam fetches a non-owner session's OWN tenant summary", async () => {
  const seen = [];
  const service = minutesService(seen, { balances: [{ kind: "standard", minutesLeft: 5000 }] });
  const minutes = await service.getMinutes({ accountId: "acct_customer_1", email: "customer@example.com" });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://runners.example.com/accounts/acct_customer_1/minutes-summary");
  assert.equal(seen[0].options.headers["x-admin-token"], "runners-token");
  assert.equal(minutes.configured, true);
  assert.equal(minutes.balances[0].minutesLeft, 5000);
});

test("minutes seam keeps the pilot path ONLY for the owner's full identity", async () => {
  const seen = [];
  const service = minutesService(seen, { balances: [] });
  // Right account id, wrong email: not the owner - reads its own
  // tenant directly, never the pilot name.
  await service.getMinutes({ accountId: "acct_b234472a01a209f69aadac7f145c2dbe", email: "someone-else@example.com" });
  assert.equal(seen[0].url, "https://runners.example.com/accounts/acct_b234472a01a209f69aadac7f145c2dbe/minutes-summary");
  // Right email, different account: not the owner either.
  await service.getMinutes({ accountId: "acct_customer_2", email: "saiidzeidan@gmail.com" });
  assert.equal(seen[1].url, "https://runners.example.com/accounts/acct_customer_2/minutes-summary");
});

test("minutes seam fetches the per-tenant breakdown for the owner session", async () => {
  const seen = [];
  const body = {
    tenants: [
      { tenantId: "acct_b234472a01a209f69aadac7f145c2dbe", label: "Owner account", paused: true, balances: [] },
      { tenantId: "acct_proof", label: "Proof tenant", paused: true, balances: [{ kind: "standard", minutesLeft: 0 }] },
    ],
  };
  const service = minutesService(seen, body);
  const minutes = await service.getMinutes({
    accountId: "acct_b234472a01a209f69aadac7f145c2dbe",
    email: "saiidzeidan@gmail.com",
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://runners.example.com/accounts/saiidz-pilot/minutes-summary/tenants");
  assert.equal(seen[0].options.headers["x-admin-token"], "runners-token");
  assert.equal(minutes.configured, true);
  assert.equal(minutes.tenants.length, 2);
  assert.equal(minutes.tenants[0].label, "Owner account");
  assert.equal(minutes.tenants[0].paused, true);
  assert.equal(minutes.tenants[1].tenantId, "acct_proof");
});

test("minutes seam passes an empty summary through with configured stamped", async () => {
  const seen = [];
  const empty = {
    balances: [],
    cache: {},
    lanes: { windowLabel: "Last 24 hours", spotMinutes: 0, onDemandMinutes: 0, creditsDrawn: 0 },
    byRepository: [],
    recentJobs: [],
  };
  const service = minutesService(seen, empty);
  const minutes = await service.getMinutes({ accountId: "acct_new_customer", email: "new@example.com" });
  assert.equal(seen[0].url, "https://runners.example.com/accounts/acct_new_customer/minutes-summary");
  assert.deepEqual(minutes, { ...empty, configured: true });
});

test("minutes seam fetches nothing when the session carries no account", async () => {
  const seen = [];
  const service = minutesService(seen, { balances: [] });
  assert.deepEqual(await service.getMinutes(), { configured: false });
  assert.deepEqual(await service.getMinutes({}), { configured: false });
  assert.deepEqual(await service.getMinutes({ email: "no-account@example.com" }), { configured: false });
  assert.equal(seen.length, 0);
});

const MINUTES_PATH = "/customer/live-center/minutes";

function minutesEvent() {
  return {
    requestContext: { http: { method: "GET", sourceIp: "127.0.0.1" } },
    rawPath: MINUTES_PATH,
    headers: { cookie: "sl_api_session=sess_test" },
  };
}

test("minutes route is session-gated and serves the seam answer", async () => {
  const unauthenticated = handlerFixture({
    authenticated: false,
    liveCenter: { async getMinutes() { return { configured: false }; } },
  });
  const rejected = await unauthenticated.handler(minutesEvent());
  assert.equal(rejected.statusCode, 401);

  const unwired = handlerFixture({ liveCenter: undefined });
  const missing = await unwired.handler(minutesEvent());
  assert.equal(missing.statusCode, 503);
  assert.equal(JSON.parse(missing.body).code, "mgov_not_configured");

  const wired = handlerFixture({
    liveCenter: { async getMinutes() { return { configured: false }; } },
  });
  const response = await wired.handler(minutesEvent());
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { configured: false });
});

test("minutes route hands the signed-in session to the seam", async () => {
  const seen = [];
  const { handler } = handlerFixture({
    liveCenter: { async getMinutes(session) { seen.push(session); return { configured: false }; } },
  });
  const response = await handler(minutesEvent());
  assert.equal(response.statusCode, 200);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].accountId, "acct_session");
});

test("minutes route rejects a missing session with 401 invalid_session and never calls the seam", async () => {
  let calls = 0;
  const { handler } = handlerFixture({
    authenticated: false,
    liveCenter: { async getMinutes() { calls += 1; return { configured: false }; } },
  });
  const response = await handler(minutesEvent());
  assert.equal(response.statusCode, 401);
  assert.equal(JSON.parse(response.body).code, "invalid_session");
  assert.equal(calls, 0);
});

// --- owner minutes admin --------------------------------------------------

const OWNER_SESSION = {
  accountId: "acct_b234472a01a209f69aadac7f145c2dbe",
  email: "saiidzeidan@gmail.com",
  csrfToken: "csrf_owner",
};

function ownerAdminFixture({ session = OWNER_SESSION, liveCenter } = {}) {
  const customerAuth = {
    async authenticate() {
      return session;
    },
    assertCsrf(sess, presented) {
      if (presented !== sess.csrfToken) throw new ApiAccessError(403, "invalid_csrf", "The request could not be verified.");
    },
  };
  const handler = createApiAccessHandler({
    service: {},
    enabled: true,
    adminSecret: ADMIN_SECRET,
    siteOrigin: "https://www.solve-lang.com",
    customerAccountsEnabled: true,
    customerAuth,
    customerAccount: {},
    liveCenter,
    logger: { error() {} },
  });
  return { handler };
}

test("owner identity overrides join the config only with the minutes wiring", () => {
  const bare = parseApiAccessEnvironment(baseEnvironment({
    RUNNERS_LEDGER_OWNER_ACCOUNT_ID: "acct_stage",
  }));
  assert.equal(bare.liveCenter.minutesOwnerAccountId, undefined);

  const wired = parseApiAccessEnvironment(baseEnvironment({
    RUNNERS_LEDGER_BASE_URL: "https://runners.example.com",
    RUNNERS_LEDGER_ADMIN_TOKEN: "runners-token",
    RUNNERS_LEDGER_OWNER_ACCOUNT_ID: "acct_stage",
    RUNNERS_LEDGER_OWNER_EMAIL: "stage@example.com",
  }));
  assert.equal(wired.liveCenter.minutesOwnerAccountId, "acct_stage");
  assert.equal(wired.liveCenter.minutesOwnerEmail, "stage@example.com");
});

test("minutes owner gate matches only the owner's full identity", () => {
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => jsonResponse({}),
  });
  assert.equal(service.isMinutesOwner(OWNER_SESSION), true);
  assert.equal(service.isMinutesOwner({ ...OWNER_SESSION, email: "SaiidZeidan@Gmail.com" }), true);
  assert.equal(service.isMinutesOwner({ ...OWNER_SESSION, email: "other@example.com" }), false);
  assert.equal(service.isMinutesOwner({ ...OWNER_SESSION, accountId: "acct_other" }), false);
  assert.equal(service.isMinutesOwner({ email: "saiidzeidan@gmail.com" }), false);
  assert.equal(service.isMinutesOwner(null), false);

  const staging = createLiveCenterService({
    config: { ...PILOT_CONFIG, minutesOwnerAccountId: "acct_stage", minutesOwnerEmail: "stage@example.com" },
    fetchImpl: async () => jsonResponse({}),
  });
  assert.equal(staging.isMinutesOwner({ accountId: "acct_stage", email: "stage@example.com" }), true);
  assert.equal(staging.isMinutesOwner(OWNER_SESSION), false);
});

test("owner admin accounts proxy the ledger admin list and stamp configured", async () => {
  const seen = [];
  const service = createLiveCenterService({
    config: {
      ...PILOT_CONFIG,
      minutesEnabled: true,
      minutesBaseUrl: "https://runners.example.com",
      minutesAdminToken: "runners-token",
    },
    fetchImpl: async (url, options) => {
      seen.push({ url, options });
      return jsonResponse({ accounts: [{ tenantId: "acct_1", status: "active" }] });
    },
  });
  const out = await service.getMinutesAdminAccounts();
  assert.equal(out.configured, true);
  assert.equal(out.accounts[0].tenantId, "acct_1");
  assert.equal(seen[0].url, "https://runners.example.com/admin/accounts");
  assert.equal(seen[0].options.method, "GET");
  assert.equal(seen[0].options.headers["x-admin-token"], "runners-token");
});

test("owner admin accounts answer not-configured until the ledger pointers exist", async () => {
  let fetches = 0;
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => { fetches += 1; return jsonResponse({}); },
  });
  assert.deepEqual(await service.getMinutesAdminAccounts(), { configured: false });
  assert.equal(fetches, 0);
});

test("owner admin action posts to the ledger admin route; unwired minutes throw 503", async () => {
  const seen = [];
  const service = createLiveCenterService({
    config: {
      ...PILOT_CONFIG,
      minutesEnabled: true,
      minutesBaseUrl: "https://runners.example.com/",
      minutesAdminToken: "runners-token",
    },
    fetchImpl: async (url, options) => {
      seen.push({ url, options });
      return jsonResponse({ account: { tenantId: "acct_1" }, detail: { action: "credit" } });
    },
  });
  const out = await service.minutesAdminAction("acct_1", "credit", { pool: "standard", minutes: 25 });
  assert.equal(out.detail.action, "credit");
  assert.equal(seen[0].url, "https://runners.example.com/admin/accounts/acct_1/credit");
  assert.equal(seen[0].options.method, "POST");
  assert.deepEqual(JSON.parse(seen[0].options.body), { pool: "standard", minutes: 25 });
  assert.equal(seen[0].options.headers["x-admin-token"], "runners-token");
  assert.equal(seen[0].options.headers["content-type"], "application/json");

  const unwired = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => jsonResponse({}),
  });
  await assert.rejects(
    unwired.minutesAdminAction("acct_1", "pause", {}),
    (error) => error instanceof ApiAccessError && error.statusCode === 503 && error.code === "minutes_not_configured",
  );
});

const ADMIN_ACCOUNTS_PATH = "/customer/runner-minutes-admin/accounts";

function adminListEvent() {
  return {
    requestContext: { http: { method: "GET", sourceIp: "127.0.0.1" } },
    rawPath: ADMIN_ACCOUNTS_PATH,
    headers: { cookie: "sl_api_session=sess_test" },
  };
}

function adminActionEvent(action, csrf) {
  return {
    requestContext: { http: { method: "POST", sourceIp: "127.0.0.1" } },
    rawPath: `${ADMIN_ACCOUNTS_PATH}/acct_1/${action}`,
    headers: { cookie: "sl_api_session=sess_test", "x-solvelang-csrf": csrf, "content-type": "application/json" },
    body: JSON.stringify({ pool: "standard", minutes: 25 }),
  };
}

test("owner admin list route serves accounts only to the owner", async () => {
  const liveCenter = {
    isMinutesOwner: (s) => s.accountId === OWNER_SESSION.accountId,
    async getMinutesAdminAccounts() { return { configured: true, accounts: [{ tenantId: "acct_1" }] }; },
  };
  const owner = ownerAdminFixture({ liveCenter });
  const res = await owner.handler(adminListEvent());
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).accounts[0].tenantId, "acct_1");

  const stranger = ownerAdminFixture({
    session: { accountId: "acct_other", email: "other@example.com", csrfToken: "csrf_x" },
    liveCenter,
  });
  const hidden = await stranger.handler(adminListEvent());
  assert.equal(hidden.statusCode, 200);
  assert.deepEqual(JSON.parse(hidden.body), { configured: false });
});

test("owner admin action route: owner passes through, non-owner refused, data never moves", async () => {
  const calls = [];
  const liveCenter = {
    isMinutesOwner: (s) => s.accountId === OWNER_SESSION.accountId,
    async minutesAdminAction(tenantId, action, body) {
      calls.push({ tenantId, action, body });
      return { account: { tenantId }, detail: { action } };
    },
  };
  const owner = ownerAdminFixture({ liveCenter });
  const res = await owner.handler(adminActionEvent("credit", "csrf_owner"));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls[0], { tenantId: "acct_1", action: "credit", body: { pool: "standard", minutes: 25 } });

  const stranger = ownerAdminFixture({
    session: { accountId: "acct_other", email: "other@example.com", csrfToken: "csrf_x" },
    liveCenter,
  });
  const refused = await stranger.handler(adminActionEvent("pause", "csrf_x"));
  assert.equal(refused.statusCode, 403);
  assert.equal(JSON.parse(refused.body).code, "owner_panel_unavailable");
  assert.equal(calls.length, 1);
});

// --- board cache + stale-on-error ------------------------------------------

const BOARD_SNAPSHOT = {
  ...BOARD,
  generatedAt: "2026-11-23T18:04:00.000Z",
};

test("board reads are cached for the TTL — repeat reads do not re-fetch", async () => {
  let t = 1_000_000;
  let fetches = 0;
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => { fetches += 1; return jsonResponse(BOARD_SNAPSHOT); },
    now: () => t,
    boardCacheTtlMs: 60_000,
  });
  const first = await service.getBoard();
  t += 59_999;
  const second = await service.getBoard();
  assert.equal(fetches, 1);
  assert.deepEqual(first, BOARD_SNAPSHOT);
  assert.deepEqual(second, BOARD_SNAPSHOT);
  assert.equal("stale" in second, false);
});

test("after the TTL the board revalidates and the fresh payload replaces the cache", async () => {
  let t = 1_000_000;
  let fetches = 0;
  const fresher = { ...BOARD_SNAPSHOT, generatedAt: "2026-11-23T18:06:00.000Z" };
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => { fetches += 1; return jsonResponse(fetches === 1 ? BOARD_SNAPSHOT : fresher); },
    now: () => t,
    boardCacheTtlMs: 60_000,
  });
  await service.getBoard();
  t += 60_000;
  const revalidated = await service.getBoard();
  assert.equal(fetches, 2);
  assert.deepEqual(revalidated, fresher);
  assert.equal("stale" in revalidated, false);
});

test("when revalidation fails the last good board is served stale, generatedAt untouched", async () => {
  let t = 1_000_000;
  let fail = false;
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => {
      if (fail) throw new Error("connection refused");
      return jsonResponse(BOARD_SNAPSHOT);
    },
    now: () => t,
    boardCacheTtlMs: 60_000,
  });
  await service.getBoard();
  // Item 5 (Nov 28 2026): the stale grace is capped at 5 minutes —
  // this test previously advanced a full hour, pinning the uncapped
  // behaviour that let a pre-removal runner fleet board be served
  // indefinitely. It now advances inside the cap.
  t += 240_000;
  fail = true;
  const stale = await service.getBoard();
  assert.deepEqual(stale, { ...BOARD_SNAPSHOT, stale: true });
  assert.equal(stale.generatedAt, "2026-11-23T18:04:00.000Z");
  // The cached snapshot itself is never stamped — a later fresh read
  // returns the new payload without the marker.
  fail = false;
  const recovered = await service.getBoard();
  assert.equal("stale" in recovered, false);
});

test("board cache is keyed by the full request — different pagination fetches separately", async () => {
  let fetches = 0;
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => { fetches += 1; return jsonResponse(BOARD_SNAPSHOT); },
    now: () => 1_000_000,
    boardCacheTtlMs: 60_000,
  });
  await service.getBoard();
  await service.getBoard({ page: 2, perPage: 25 });
  await service.getBoard();
  await service.getBoard({ page: 2, perPage: 25 });
  assert.equal(fetches, 2);
});

test("minutes tenants provider answers not-configured until the ledger pointers exist", async () => {
  let fetches = 0;
  const service = createLiveCenterService({
    config: PILOT_CONFIG,
    fetchImpl: async () => { fetches += 1; return jsonResponse({}); },
  });
  assert.deepEqual(await service.getMinutesTenants(), { configured: false, tenants: [] });
  assert.equal(fetches, 0);

  const disabled = createLiveCenterService({
    config: { enabled: false },
    fetchImpl: async () => { fetches += 1; return jsonResponse({}); },
  });
  await assert.rejects(
    disabled.getMinutesTenants(),
    (error) => error instanceof ApiAccessError && error.statusCode === 503 && error.code === "mgov_not_configured",
  );
});

test("minutes tenants provider fetches the pilot breakdown with the admin token and passes tenants through uncombined", async () => {
  const seen = [];
  const service = minutesService(seen, {
    tenants: [
      { tenantId: "acct_one", label: "One", paused: false, balances: [{ kind: "standard", minutesLeft: 10 }] },
      { tenantId: "acct_two", label: "Two", paused: true, balances: [{ kind: "standard", minutesLeft: 20 }] },
    ],
  });
  const result = await service.getMinutesTenants();
  assert.equal(result.configured, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://runners.example.com/accounts/saiidz-pilot/minutes-summary/tenants");
  assert.equal(seen[0].options.headers["x-admin-token"], "runners-token");
  assert.equal(result.tenants.length, 2);
  assert.equal(result.tenants[0].balances[0].minutesLeft, 10);
  assert.equal(result.tenants[1].balances[0].minutesLeft, 20);
  assert.equal(result.tenants[1].paused, true);
});
