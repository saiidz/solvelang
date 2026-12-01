import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { createAgentActionsHandler } from "../src/agent-actions-handler.js";

// Regression pins for the Phase 2 step-18 failure (Dec 1, 2026): with
// customer accounts OFF, the composition root has no customer auth
// service, but the agent-actions handler's constructor demanded one -
// module init threw and every route on every handler-sharing function
// answered HTTP 500. The disabled handler answers 503
// agent_actions_disabled before customerAuth is ever touched, so the
// requirement applies only when the handler is enabled.

const stubService = {
  requireEnabled() {
    throw new Error("Agent actions are unavailable.");
  },
};

function event(path, method = "GET", headers = {}) {
  return { rawPath: path, headers, requestContext: { http: { method, path } }, isBase64Encoded: false };
}

test("disabled agent-actions handler constructs without a customer auth service", async () => {
  const handler = createAgentActionsHandler({
    service: stubService,
    customerAuth: undefined,
    siteOrigin: "https://www.solve-lang.com",
    enabled: false,
  });
  for (const [path, method] of [["/customer/agent-tokens", "GET"], ["/agent/actions", "POST"], ["/customer/agent-plan-purchases", "GET"]]) {
    const response = await handler(event(path, method));
    assert.equal(response.statusCode, 503, path);
    assert.ok(response.body.includes("agent_actions_disabled"), path);
  }
});

test("enabled agent-actions handler still fails fast without a customer auth service", () => {
  assert.throws(
    () =>
      createAgentActionsHandler({
        service: stubService,
        customerAuth: undefined,
        siteOrigin: "https://www.solve-lang.com",
        enabled: true,
      }),
    /Customer authentication service is required\./,
  );
});

test("composition root loads with customer accounts off and serves /health + /admin/status", async () => {
  // Build the foundation-mode environment the way the template wires
  // it: every variable the config/composition reads gets a plausible
  // value, with the feature flags in their foundation state.
  const configSource = await readFile(new URL("../src/config.js", import.meta.url), "utf8");
  const handlerSource = await readFile(new URL("../src/handler.js", import.meta.url), "utf8");
  const names = new Set();
  for (const match of configSource.matchAll(/environment\.([A-Z0-9_]+)/g)) names.add(match[1]);
  for (const match of configSource.matchAll(/required\(environment, "([A-Z0-9_]+)"/g)) names.add(match[1]);
  for (const match of handlerSource.matchAll(/process\.env\.([A-Z0-9_]+)/g)) names.add(match[1]);
  for (const name of names) {
    if (/_ARN$/.test(name)) process.env[name] = "arn:aws:kms:us-east-2:817198673108:key/abcd1234-abcd-1234-abcd-1234567890ab";
    else if (/(_URL|_ORIGIN)$/.test(name)) process.env[name] = "https://example.com";
    else if (/_EMAIL|_SENDER|_REPLY_TO$/.test(name)) process.env[name] = "ops@example.com";
    else process.env[name] = "x".repeat(40);
  }
  Object.assign(process.env, {
    API_ACCESS_MODE: "test",
    API_ACCESS_ENABLED: "true",
    API_SUBSCRIPTION_BILLING_ENABLED: "false",
    API_CUSTOMER_ACCOUNTS_ENABLED: "false",
    API_CUSTOMER_TOTP_ENABLED: "false",
    API_ADMIN_CRM_ENABLED: "false",
    SITE_ORIGIN: "https://www.solve-lang.com",
    API_CUSTOMER_TOTP_KMS_KEY_ARN: "disabled",
    API_PLATFORM_TOKENS_KMS_KEY_ARN: "disabled",
    API_ADMIN_CRM_TABLE: "disabled",
    STUDIO_ACCEPTANCE_ORIGIN: "",
    AWS_REGION: "us-east-2",
  });

  const { handler } = await import("../src/handler.js");
  const health = await handler(event("/health"));
  assert.equal(health.statusCode, 200);
  const status = await handler(
    event("/admin/status", "GET", { "x-solvelang-admin-secret": "x".repeat(40) }),
  );
  assert.equal(status.statusCode, 200);
  assert.equal(JSON.parse(status.body).customerAccountsEnabled, false);
});
