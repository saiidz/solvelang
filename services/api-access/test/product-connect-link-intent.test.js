import assert from "node:assert/strict";
import test from "node:test";
import { createApiAccessHandler } from "../src/api-handler.js";
import {
  PRODUCT_CONNECT_STATE_TTL_MS,
  PRODUCT_CONNECT_STATE_TTL_SECONDS,
  createProductConnectLinkService,
  mintProductConnectState,
} from "../src/product-connect-link.js";
import { ApiAccessError } from "../src/service.js";

// QA pins for the binding-cure companion wiring: every minted connect
// state is anchored on the Merge Governance service as a
// pending-install intent before the link is issued, and the minted
// exp is epoch seconds (the receiving side's verifyBindingState
// compares against epoch seconds).

const ADMIN_SECRET = "qa-admin-secret-0123456789abcdef0123456789";
const BINDING_SECRET = "qa-binding-secret";
const MGOV_BASE_URL = "https://mgov.example.test";
const MGOV_ADMIN_TOKEN = "mgov-admin-token";
const ACCOUNT_ID = "acct_session";
const NOW = Date.now();

function recordingFetch({ fail = null } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (fail === "throw") throw new Error("network down");
    if (fail === "status") return { ok: false, status: 502 };
    return { ok: true, status: 201 };
  };
  return { calls, fetchImpl };
}

function serviceWith(fetchImpl, overrides = {}) {
  return createProductConnectLinkService({
    bindingSecret: BINDING_SECRET,
    slug: "solvelang-process-solution",
    now: () => NOW,
    mgovBaseUrl: MGOV_BASE_URL,
    mgovAdminToken: MGOV_ADMIN_TOKEN,
    fetchImpl,
    ...overrides,
  });
}

function stateOf(installUrl) {
  return new URL(installUrl).searchParams.get("state");
}

function decodePayload(state) {
  const [payloadPart] = state.split(".");
  return JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
}

test("mint records the install intent with the exact state before issuing the link", async () => {
  const { calls, fetchImpl } = recordingFetch();
  const link = serviceWith(fetchImpl);
  const { installUrl } = await link.createConnectLink(ACCOUNT_ID);
  assert.equal(calls.length, 1, "exactly one upstream call per mint");
  const [{ url, init }] = calls;
  assert.equal(url, `${MGOV_BASE_URL}/bindings/install-intent`);
  assert.equal(init.method, "POST");
  assert.equal(init.headers["x-admin-token"], MGOV_ADMIN_TOKEN);
  const body = JSON.parse(init.body);
  // The intent carries the tenant and the EXACT state string that the
  // issued link carries - the upstream fingerprints that string.
  assert.equal(body.tenantId, ACCOUNT_ID);
  assert.equal(body.state, stateOf(installUrl));
});

test("the issued link is unchanged in shape for a tenant the intent does not concern", async () => {
  // A tenant with a recorded GitHub identity does not need the
  // intent (the callback verifies the identity instead and ignores
  // unneeded intents upstream). The link such a tenant receives is
  // exactly the link the minter has always produced for the same
  // inputs: same install URL, same state the bare minter mints.
  const { fetchImpl } = recordingFetch();
  const link = serviceWith(fetchImpl);
  const { installUrl } = await link.createConnectLink(ACCOUNT_ID);
  const url = new URL(installUrl);
  assert.equal(url.origin + url.pathname, "https://github.com/apps/solvelang-process-solution/installations/new");
  assert.equal(
    stateOf(installUrl),
    mintProductConnectState({ tenantId: ACCOUNT_ID, bindingSecret: BINDING_SECRET, now: () => NOW }),
  );
});

test("an intent transport failure fails the mint closed: no link is issued", async () => {
  const { fetchImpl } = recordingFetch({ fail: "throw" });
  const link = serviceWith(fetchImpl);
  await assert.rejects(link.createConnectLink(ACCOUNT_ID), (err) => {
    assert.ok(err instanceof ApiAccessError);
    assert.equal(err.statusCode, 503);
    assert.equal(err.code, "connect_intent_unavailable");
    return true;
  });
});

test("a non-2xx intent answer fails the mint closed: no link is issued", async () => {
  const { fetchImpl } = recordingFetch({ fail: "status" });
  const link = serviceWith(fetchImpl);
  await assert.rejects(link.createConnectLink(ACCOUNT_ID), (err) => {
    assert.ok(err instanceof ApiAccessError);
    assert.equal(err.statusCode, 503);
    assert.equal(err.code, "connect_intent_unavailable");
    return true;
  });
});

test("an unconfigured Merge Governance pair fails the mint closed", async () => {
  const link = createProductConnectLinkService({
    bindingSecret: BINDING_SECRET,
    slug: "solvelang-process-solution",
    now: () => NOW,
    fetchImpl: async () => ({ ok: true, status: 201 }),
  });
  await assert.rejects(link.createConnectLink(ACCOUNT_ID), (err) => {
    assert.ok(err instanceof ApiAccessError);
    assert.equal(err.statusCode, 503);
    assert.equal(err.code, "connect_intent_unavailable");
    return true;
  });
});

test("the minted exp is epoch seconds, ten minutes out - not milliseconds", () => {
  const state = mintProductConnectState({ tenantId: ACCOUNT_ID, bindingSecret: BINDING_SECRET, now: () => NOW });
  const payload = decodePayload(state);
  assert.equal(payload.exp, Math.floor(NOW / 1_000) + PRODUCT_CONNECT_STATE_TTL_SECONDS);
  // Seconds scale: exp * 1000 lands on the same instant the old
  // millisecond mint produced, and exp itself is far below any
  // millisecond-scale timestamp.
  assert.equal(payload.exp * 1_000, Math.floor(NOW / 1_000) * 1_000 + PRODUCT_CONNECT_STATE_TTL_MS);
  assert.ok(payload.exp < 100_000_000_000, "exp is seconds-scale");
  assert.ok(payload.exp > Math.floor(Date.now() / 1_000), "a freshly minted state is unexpired in seconds");
});

function gateFixture({ productConnectLink }) {
  const customerAuth = {
    async authenticate() {
      return { accountId: ACCOUNT_ID, email: "owner@example.com", csrfToken: "csrf_session" };
    },
    assertCsrf(session, presented) {
      if (presented !== session.csrfToken) throw new ApiAccessError(403, "invalid_csrf", "The request could not be verified.");
    },
  };
  return createApiAccessHandler({
    service: {},
    enabled: true,
    adminSecret: ADMIN_SECRET,
    siteOrigin: "https://www.solve-lang.com",
    customerAccountsEnabled: true,
    customerAuth,
    customerAccount: {},
    productConnectLink,
    logger: { error() {} },
  });
}

function getEvent(path) {
  return {
    requestContext: { http: { method: "GET", sourceIp: "127.0.0.1" } },
    rawPath: path,
    headers: { cookie: "sl_api_session=session" },
    queryStringParameters: {},
  };
}

test("the connect-link route records the intent for the session tenant and returns the link", async () => {
  const { calls, fetchImpl } = recordingFetch();
  const handler = gateFixture({ productConnectLink: serviceWith(fetchImpl) });
  const response = await handler(getEvent("/customer/github/connect-link"));
  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(calls.length, 1);
  const intentBody = JSON.parse(calls[0].init.body);
  assert.equal(intentBody.tenantId, ACCOUNT_ID, "the tenant is the session's own account id");
  assert.equal(intentBody.state, stateOf(body.installUrl), "the recorded state is the issued link's state");
});

test("the connect-link route answers 503 and issues no link when the intent cannot be recorded", async () => {
  const { fetchImpl } = recordingFetch({ fail: "status" });
  const handler = gateFixture({ productConnectLink: serviceWith(fetchImpl) });
  const response = await handler(getEvent("/customer/github/connect-link"));
  assert.equal(response.statusCode, 503);
  const body = JSON.parse(response.body);
  assert.equal(body.code, "connect_intent_unavailable");
  assert.equal(body.installUrl, undefined, "no link is handed out");
});
