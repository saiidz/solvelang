import assert from "node:assert/strict";
import test from "node:test";

// Composition guard: the unit suites construct every service with
// doubles, but nothing imported the real composition root
// (src/handler.js) with a production-shaped environment. That blind
// spot let a block-scoped binding referenced by the admin wiring
// (totpProtector) ship and fail every request at Lambda init. This
// test imports the real handler with the production flag shape and
// proves the module constructs and answers.

const kmsArn = "arn:aws:kms:us-east-2:817198673108:key/00000000-0000-0000-0000-000000000000";
const secret = "x".repeat(64);

Object.assign(process.env, {
  API_ACCESS_MODE: "live",
  API_ACCESS_ENABLED: "true",
  API_CUSTOMER_ACCOUNTS_ENABLED: "true",
  API_CUSTOMER_TOTP_ENABLED: "true",
  API_SUBSCRIPTION_BILLING_ENABLED: "true",
  API_ADMIN_CRM_ENABLED: "true",
  AGENT_TALKBACK_ENABLED: "true",
  AGENT_ACTIONS_ENABLED: "true",
  AGENT_OPS_ENABLED: "true",
  SECURITY_SCAN_ENABLED: "true",
  CI_BILL_CHECK_ENABLED: "true",
  SITE_ORIGIN: "https://www.solve-lang.com",
  API_CUSTOMER_AUTH_EMAIL_SENDER: "hello@solve-lang.com",
  AWS_REGION: "us-east-2",
  AWS_ACCESS_KEY_ID: "dummy",
  AWS_SECRET_ACCESS_KEY: "dummy",
  AWS_EC2_METADATA_DISABLED: "true",
  PUBLIC_STATUS_TABLE: "dummy-table",
  RUN_TELEMETRY_TABLE: "dummy-table",
  API_GITHUB_INSTALLATIONS_TABLE: "dummy-table",
  API_PLATFORM_TOKENS_KMS_KEY_ARN: kmsArn,
  API_CUSTOMER_AUTH_TABLE: "dummy-table",
  API_CUSTOMER_TOTP_KMS_KEY_ARN: kmsArn,
  API_CUSTOMER_AUTH_PEPPER: secret,
  API_KEY_PEPPER: secret,
  API_ACCOUNTS_TABLE: "dummy-table",
  API_KEYS_TABLE: "dummy-table",
  API_USAGE_TABLE: "dummy-table",
  API_USAGE_IDEMPOTENCY_TABLE: "dummy-table",
  API_SUBSCRIPTION_EVENTS_TABLE: "dummy-table",
  STRIPE_SECRET_KEY: secret,
  STRIPE_SUBSCRIPTION_WEBHOOK_SECRET: secret,
  STRIPE_API_DEVELOPER_PRICE_ID: "dummy-id",
  STRIPE_API_PRO_PRICE_ID: "dummy-id",
  STRIPE_API_BUSINESS_PRICE_ID: "dummy-id",
  API_ADMIN_CRM_TABLE: "dummy-table",
  API_ACCESS_ADMIN_SECRET: secret,
  RUNNERS_LEDGER_BASE_URL: "https://example.invalid",
  RUNNERS_LEDGER_ADMIN_TOKEN: secret,
});

function event(method, rawPath, headers = {}) {
  return {
    rawPath,
    headers,
    requestContext: { http: { method, sourceIp: "203.0.113.8" } },
  };
}

test("the production-shaped composition constructs and answers", async () => {
  const { handler } = await import("../src/handler.js");

  const health = await handler(event("GET", "/public/status/health"));
  assert.equal(health.statusCode, 200);

  // The admin application (operator service included) constructed:
  // without the admin secret its own guard answers, not a 500.
  const customers = await handler(event("GET", "/internal/admin/customers"));
  assert.equal(customers.statusCode, 403);
  assert.equal(JSON.parse(customers.body).code, "admin_denied");

  const accounts = await handler(event("GET", "/internal/admin/accounts"));
  assert.equal(accounts.statusCode, 403);
  assert.equal(JSON.parse(accounts.body).code, "admin_denied");
});
