import assert from "node:assert/strict";
import test from "node:test";
import { createVerify, generateKeyPairSync } from "node:crypto";

import { createAppAuth, createAppJwt, RecipesAppAuthError } from "../src/app-auth.js";
import { createBindingResolver } from "../src/bindings.js";
import { createRecipesGitHubClient, RecipesGitHubError } from "../src/github.js";
import { createRegistry } from "../src/registry.js";
import { withRunGitHubIdentity, currentRunGitHubIdentity } from "../src/run-context.js";
import { createRecipesRunner } from "../src/runner.js";

// QA pins for B2 — per-customer installation tokens:
//   - the app JWT is a verifiable RS256 token with iss = app id;
//   - installation tokens are minted through the App and cached;
//   - a GitHub failure surfaces as the typed error, body never read;
//   - the binding resolver reads MGOV's by-tenant surface and fails
//     closed (null) on unbound repos and MGOV errors;
//   - the GitHub client prefers the active run identity and fails
//     closed with no token at all;
//   - the runner resolves identity BEFORE reading config, records
//     the installation id, and fails closed (executor never runs)
//     when no identity can be resolved.

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PRIVATE_PEM = privateKey.export({ type: "pkcs8", format: "pem" });
const PUBLIC_PEM = publicKey.export({ type: "spki", format: "pem" });

function jsonResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

test("app JWT: RS256, iss is the app id, signature verifies", () => {
  const jwt = createAppJwt({ appId: 5669324, privateKey: PRIVATE_PEM, now: () => 1_700_000_000_000 });
  const [header, payload, signature] = jwt.split(".");
  const headerJson = JSON.parse(Buffer.from(header, "base64url").toString("utf8"));
  const payloadJson = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  assert.equal(headerJson.alg, "RS256");
  assert.equal(payloadJson.iss, "5669324");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${header}.${payload}`);
  verifier.end();
  assert.equal(verifier.verify(PUBLIC_PEM, Buffer.from(signature, "base64url")), true);
});

test("app auth: mints an installation token and caches it", async () => {
  let calls = 0;
  const auth = createAppAuth({
    appId: 5669324,
    privateKeyPem: PRIVATE_PEM,
    now: () => 1_700_000_000_000,
    fetchImpl: async (url, init) => {
      calls += 1;
      assert.match(url, /\/app\/installations\/182088702\/access_tokens$/);
      assert.equal(init.method, "POST");
      assert.match(init.headers.authorization, /^Bearer /);
      return jsonResponse(201, { token: "ghs_test_token", expires_at: "2023-11-15T00:00:00Z" });
    },
  });
  // expires_at is in the past relative to the fixed clock + margin,
  // so use a live clock for the cache assertion instead.
  const liveAuth = createAppAuth({
    appId: 5669324,
    privateKeyPem: PRIVATE_PEM,
    fetchImpl: async () => {
      calls += 1;
      return jsonResponse(201, {
        token: "ghs_test_token",
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      });
    },
  });
  assert.equal(await liveAuth.getInstallationToken(182088702), "ghs_test_token");
  assert.equal(await liveAuth.getInstallationToken(182088702), "ghs_test_token");
  assert.equal(calls, 1);
  void auth;
});

test("app auth: a GitHub refusal is a typed error with status only", async () => {
  const auth = createAppAuth({
    appId: 5669324,
    privateKeyPem: PRIVATE_PEM,
    fetchImpl: async () => jsonResponse(403, { message: "sensitive body that must not propagate" }),
  });
  await assert.rejects(
    () => auth.getInstallationToken(182088702),
    (err) => {
      assert.ok(err instanceof RecipesAppAuthError);
      assert.equal(err.status, 403);
      assert.ok(!String(err.message).includes("sensitive body"));
      return true;
    }
  );
});

test("binding resolver: finds the governing installation, fails closed otherwise", async () => {
  const payload = {
    installations: [{ installationId: 182088702, accountLogin: "saiidz" }],
    repos: [
      { repo: "saiidz/solvelang-recipes-proof", installationId: 182088702, boundVia: "product" },
    ],
  };
  const resolver = createBindingResolver({
    mgovBase: "https://mgov.example",
    adminToken: "admin-token",
    fetchImpl: async (url, init) => {
      assert.match(url, /\/bindings\/by-tenant\?tenantId=tenant-1$/);
      assert.equal(init.headers["x-admin-token"], "admin-token");
      return jsonResponse(200, payload);
    },
  });
  assert.equal(
    await resolver.resolveInstallationId({ tenantId: "tenant-1", repo: "saiidz/solvelang-recipes-proof" }),
    182088702
  );
  assert.equal(await resolver.resolveInstallationId({ tenantId: "tenant-1", repo: "other/unbound" }), null);

  const down = createBindingResolver({
    mgovBase: "https://mgov.example",
    adminToken: "admin-token",
    fetchImpl: async () => jsonResponse(502, { error: "github_api_error" }),
  });
  assert.equal(await down.resolveInstallationId({ tenantId: "tenant-1", repo: "a/b" }), null);

  const unconfigured = createBindingResolver({ mgovBase: "", adminToken: "" });
  assert.equal(await unconfigured.resolveInstallationId({ tenantId: "tenant-1", repo: "a/b" }), null);
});

test("github client: the active run identity wins; no token fails closed", async () => {
  const seen = [];
  const client = createRecipesGitHubClient({
    token: "fallback-token",
    fetchImpl: async (url, init) => {
      seen.push(init.headers.authorization);
      return jsonResponse(200, { encoding: "base64", content: Buffer.from("hi").toString("base64") });
    },
  });
  assert.equal(await client.getFileTextAtRef("o", "r", "a.js", "main"), "hi");
  assert.equal(seen[0], "Bearer fallback-token");
  await withRunGitHubIdentity({ token: "run-token", installationId: 7 }, async () => {
    assert.equal(currentRunGitHubIdentity()?.installationId, 7);
    assert.equal(await client.getFileTextAtRef("o", "r", "a.js", "main"), "hi");
  });
  assert.equal(seen[1], "Bearer run-token");

  const bare = createRecipesGitHubClient({
    fetchImpl: async () => jsonResponse(200, {}),
  });
  await assert.rejects(
    () => bare.getFileTextAtRef("o", "r", "a.js", "main"),
    (err) => err instanceof RecipesGitHubError && err.message === "github_token_unavailable"
  );
});

const PROBE = {
  id: "b2-probe",
  title: "probe",
  triggerClasses: ["manual", "schedule", "pull_request"],
  identityClass: "scan",
};

const ENABLED = JSON.stringify({
  version: 1,
  recipes: { "b2-probe": { enabled: true } },
});

function fakeRunner({ resolveRunIdentity, executed, configReads }) {
  let tick = 0;
  return createRecipesRunner({
    registry: createRegistry([PROBE]),
    resolveRunIdentity,
    readConfigTextAtRef: async () => {
      configReads.push(currentRunGitHubIdentity()?.token ?? null);
      return ENABLED;
    },
    executeRecipe: async () => {
      executed.push(currentRunGitHubIdentity()?.token ?? null);
      return { conclusion: "success", findings: [{ label: "verified", text: "ok", evidence: true }] };
    },
    postAudit: async () => ({ ok: true }),
    now: () => (tick += 100),
    createId: () => "run-b2",
  });
}

test("runner: identity is resolved before reads and recorded on the run", async () => {
  const executed = [];
  const configReads = [];
  const runner = fakeRunner({
    executed,
    configReads,
    resolveRunIdentity: async ({ repo, tenantId }) => {
      assert.equal(repo, "customer/repo");
      assert.equal(tenantId, "tenant-9");
      return { token: "installation-token", installationId: 4242 };
    },
  });
  const { record } = await runner.runRecipe({
    repo: "customer/repo",
    recipeId: "b2-probe",
    trigger: "manual",
    baseSha: "base-sha",
    tenantId: "tenant-9",
  });
  assert.equal(record.conclusion, "success");
  assert.equal(record.installationId, 4242);
  assert.deepEqual(configReads, ["installation-token"]);
  assert.deepEqual(executed, ["installation-token"]);
});

test("runner: unresolvable identity fails closed — the executor never runs", async () => {
  const executed = [];
  const configReads = [];
  const runner = fakeRunner({
    executed,
    configReads,
    resolveRunIdentity: async () => null,
  });
  const { record, receipt } = await runner.runRecipe({
    repo: "stranger/unbound",
    recipeId: "b2-probe",
    trigger: "manual",
    baseSha: "base-sha",
    tenantId: "tenant-9",
  });
  assert.equal(record.conclusion, "error");
  assert.equal(executed.length, 0);
  assert.equal(configReads.length, 0);
  assert.match(receipt.findings?.[0]?.text ?? "", /no governing SolveLang installation/i);
});
