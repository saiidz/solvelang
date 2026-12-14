import assert from "node:assert/strict";
import test from "node:test";
import { createAccountTokenValidator } from "../src/account-validator.js";
import { createRemoteSolveLangHttpServer } from "../src/remote.js";
import type { AccountTokenValidator } from "../src/account-validator.js";

const SECRET = "v".repeat(48);
const VALID_TOKEN = `slmcp_live_${"a".repeat(24)}_${"A".repeat(43)}`;
const REVOKED_TOKEN = `slmcp_live_${"b".repeat(24)}_${"B".repeat(43)}`;
const UNKNOWN_TOKEN = `slmcp_live_${"c".repeat(24)}_${"C".repeat(43)}`;

function fakeFetch(behavior: (token: string) => { status: number; body: unknown } | "throw") {
  const calls: string[] = [];
  const fetchImpl = async (_url: string, init: Record<string, unknown>) => {
    const body = JSON.parse(String(init.body)) as { token: string };
    calls.push(body.token);
    const outcome = behavior(body.token);
    if (outcome === "throw") throw new Error("connection refused");
    return { status: outcome.status, json: async () => outcome.body };
  };
  return { calls, fetchImpl };
}

function verdictFor(token: string) {
  if (token === VALID_TOKEN) return { status: 200, body: { valid: true, accountId: "acct_1", keyId: "key_1" } };
  if (token === REVOKED_TOKEN || token === UNKNOWN_TOKEN) return { status: 200, body: { valid: false } };
  return { status: 500, body: { error: "boom" } };
}

test("valid token authenticates; verdict is cached inside the TTL", async () => {
  const { calls, fetchImpl } = fakeFetch(verdictFor);
  const validator = createAccountTokenValidator({ url: "https://api.example/internal/mcp/validate", secret: SECRET, fetchImpl });
  const first = await validator.authenticate(VALID_TOKEN);
  assert.deepEqual(first, { kind: "account", accountId: "acct_1", keyId: "key_1" });
  const second = await validator.authenticate(VALID_TOKEN);
  assert.deepEqual(second, first);
  assert.equal(calls.length, 1, "second call served from cache");
});

test("revoked and unknown tokens are denied", async () => {
  const { fetchImpl } = fakeFetch(verdictFor);
  const validator = createAccountTokenValidator({ url: "https://api.example/internal/mcp/validate", secret: SECRET, fetchImpl });
  assert.equal(await validator.authenticate(REVOKED_TOKEN), undefined);
  assert.equal(await validator.authenticate(UNKNOWN_TOKEN), undefined);
});

test("malformed tokens are denied locally without any network call", async () => {
  const { calls, fetchImpl } = fakeFetch(verdictFor);
  const validator = createAccountTokenValidator({ url: "https://api.example/internal/mcp/validate", secret: SECRET, fetchImpl });
  assert.equal(await validator.authenticate("sl_live_not-an-mcp-token"), undefined);
  assert.equal(await validator.authenticate("slmcp_live_short"), undefined);
  assert.equal(await validator.authenticate(""), undefined);
  assert.equal(await validator.authenticate(undefined), undefined);
  assert.equal(calls.length, 0);
});

test("validation-service failure denies and is never cached (fail closed)", async () => {
  let down = true;
  const { calls, fetchImpl } = fakeFetch((token) => (down ? "throw" : verdictFor(token)));
  const validator = createAccountTokenValidator({ url: "https://api.example/internal/mcp/validate", secret: SECRET, fetchImpl });
  assert.equal(await validator.authenticate(VALID_TOKEN), undefined);
  down = false;
  const recovered = await validator.authenticate(VALID_TOKEN);
  assert.equal(recovered?.accountId, "acct_1");
  assert.equal(calls.length, 2, "the failure was retried, not cached");
});

test("a cached positive verdict expires with the TTL (revocation bound)", async () => {
  let clock = 1_000_000;
  const { calls, fetchImpl } = fakeFetch(verdictFor);
  const validator = createAccountTokenValidator({
    url: "https://api.example/internal/mcp/validate",
    secret: SECRET,
    fetchImpl,
    cacheTtlMs: 60_000,
    now: () => clock,
  });
  await validator.authenticate(VALID_TOKEN);
  clock += 59_000;
  await validator.authenticate(VALID_TOKEN);
  assert.equal(calls.length, 1);
  clock += 2_000;
  await validator.authenticate(VALID_TOKEN);
  assert.equal(calls.length, 2, "verdict re-fetched after the TTL");
});

test("factory refuses a weak secret or a non-URL endpoint", () => {
  assert.throws(() => createAccountTokenValidator({ url: "https://api.example/x", secret: "short" }), /32/);
  assert.throws(() => createAccountTokenValidator({ url: "not-a-url", secret: SECRET }), /URL/);
});

const OPERATOR_TOKEN = "o".repeat(48);

async function withServer<T>(validator: AccountTokenValidator, run: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = createRemoteSolveLangHttpServer({
    bearerToken: OPERATOR_TOKEN,
    accountTokenValidator: validator,
    rateLimit: false,
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  try {
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function initialize(baseUrl: string, token: string) {
  return fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "validator-test", version: "0" } },
    }),
  });
}

test("mixed-mode server gate: validated account token reaches MCP, revoked fails closed, anonymous still admitted", async () => {
  const { fetchImpl } = fakeFetch(verdictFor);
  const validator = createAccountTokenValidator({ url: "https://api.example/internal/mcp/validate", secret: SECRET, fetchImpl });
  const server = createRemoteSolveLangHttpServer({
    bearerToken: OPERATOR_TOKEN,
    accountTokenValidator: validator,
    authMode: "mixed",
    rateLimit: false,
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "validator-mixed-test", version: "0" } },
    });
    const init = (token?: string) => fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body,
    });
    assert.equal((await init(VALID_TOKEN)).status, 200);
    assert.equal((await init(REVOKED_TOKEN)).status, 401, "revoked account token never downgrades to anonymous");
    assert.equal((await init(OPERATOR_TOKEN)).status, 200, "the operator token path is untouched");
    assert.equal((await init()).status, 200, "credential-free initialize uses the anonymous lane");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("server gate: a validated account token reaches MCP; a denied one gets 401", async () => {
  const { fetchImpl } = fakeFetch(verdictFor);
  const validator = createAccountTokenValidator({ url: "https://api.example/internal/mcp/validate", secret: SECRET, fetchImpl });
  await withServer(validator, async (baseUrl) => {
    const ok = await initialize(baseUrl, VALID_TOKEN);
    assert.equal(ok.status, 200);
    const denied = await initialize(baseUrl, REVOKED_TOKEN);
    assert.equal(denied.status, 401);
    const operator = await initialize(baseUrl, OPERATOR_TOKEN);
    assert.equal(operator.status, 200, "the operator token path is untouched");
  });
});
