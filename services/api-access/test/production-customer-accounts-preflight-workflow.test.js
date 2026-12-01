import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workflowUrl = new URL("../../../.github/workflows/preflight-api-access-production-customer-accounts.yml", import.meta.url);

async function workflow() {
  return await readFile(workflowUrl, "utf8");
}

test("production customer-account preflight is manual, protected, main-only, and validation-only", async () => {
  const source = await workflow();
  assert.match(source, /workflow_dispatch:/);
  assert.match(source, /environment: api-access-production/);
  assert.match(source, /confirm_customer_accounts_preflight/);
  assert.match(source, /GITHUB_REF.*refs\/heads\/main/);
  assert.match(source, /API_ACCESS_MODE: live/);
  assert.match(source, /API_ACCESS_ENABLED: "false"/);
  assert.match(source, /CUSTOMER_ACCOUNTS_ENABLED: "false"/);
  assert.match(source, /SUBSCRIPTION_BILLING_ENABLED: "false"/);
  assert.doesNotMatch(source, /sam deploy/);
  assert.doesNotMatch(source, /STRIPE_SECRET_KEY/);
  assert.doesNotMatch(source, /STRIPE_SUBSCRIPTION_WEBHOOK_SECRET/);
});

test("production customer-account preflight validates auth independence, live health, and SES readiness", async () => {
  const source = await workflow();
  assert.match(source, /CUSTOMER_AUTH_PEPPER/);
  assert.match(source, /CUSTOMER_AUTH_PEPPER.*API_KEY_PEPPER/);
  assert.match(source, /CUSTOMER_AUTH_PEPPER.*API_ACCESS_ADMIN_SECRET/);
  assert.match(source, /customerAccountsEnabled == true/);
  assert.match(source, /subscriptionBillingEnabled == true/);
  assert.match(source, /sesv2 get-email-identity/);
  assert.match(source, /VerifiedForSendingStatus/);
  assert.match(source, /sesv2 get-account/);
  assert.match(source, /ProductionAccessEnabled/);
});

test("production customer-account preflight requires the frontend to target the production API public base only", async () => {
  const source = await workflow();
  assert.match(source, /Verify deployed customer frontend targets the production API public base/);
  assert.match(source, /SITE_ORIGIN.*account\/api-keys\//);
  assert.match(source, /PUBLIC_API_BASE: https:\/\/api\.solve-lang\.com/);
  assert.match(source, /grep -Fq -- "\\"\$PUBLIC_API_BASE\\""/);
  assert.match(source, /grep -Fq -- "'\$PUBLIC_API_BASE'"/);
  assert.ok(source.includes("grep -Eq -- '\\.execute-api\\.[a-z0-9-]+\\.amazonaws\\.com'"));
  assert.match(source, /raw execute-api API base; it must target only the production API public base/);
  assert.match(source, /NEXT_PUBLIC_API_ACCESS_BASE_URL exactly to the production API public base/);
  assert.doesNotMatch(source, /exact production API base string from CloudFormation/);
});

test("production customer-account preflight validates live account requirements while preserving billing-off behavior", async () => {
  const source = await workflow();
  assert.match(source, /CustomerAccountsRequirements/);
  assert.match(source, /Customer accounts require API access to be enabled\./);
  assert.match(source, /Customer accounts require a separate authentication pepper\./);
  assert.match(source, /Customer accounts require a verified SES sender\./);
  assert.match(source, /SubscriptionBillingRequirements/);
  assert.match(source, /! grep -q 'SubscriptionBillingRemainsTestOnly'/);
  assert.match(source, /! grep -q 'Subscription billing is test-mode only until production review is complete\.'/);
  assert.doesNotMatch(source, /grep -q 'CustomerAccountsRemainTestOnly'/);
  assert.match(source, /Deployment performed: \*\*no\*\*/);
  assert.match(source, /Email sent: \*\*no\*\*/);
  assert.match(source, /Charges performed: \*\*no\*\*/);
});

test("production customer-account preflight live-state guard asserts the live billing-enabled stack", async () => {
  const source = await workflow();
  assert.match(source, /Verify current production stack is live with billing enabled/);
  assert.match(source, /\.enabled == true/);
  assert.match(source, /Current API access enabled: \*\*true\*\*/);
  assert.match(source, /Current customer accounts enabled: \*\*true\*\*/);
  assert.match(source, /Current subscription billing enabled: \*\*true\*\*/);
  assert.doesNotMatch(source, /remains inert/);
  assert.doesNotMatch(source, /customerAccountsEnabled == false/);
  assert.doesNotMatch(source, /subscriptionBillingEnabled == false/);
});

test("production customer-account preflight never demands the raw CloudFormation API base in frontend assets", async () => {
  const source = await workflow();
  assert.doesNotMatch(source, /Verify deployed customer frontend targets exact production API/);
  assert.doesNotMatch(source, /grep -Fq -- "\\"\$API_BASE\\""/);
  assert.doesNotMatch(source, /grep -Fq -- "'\$API_BASE'"/);
  assert.doesNotMatch(source, /does not contain the exact production API base/);
});
