import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workflowUrl = new URL("../../../.github/workflows/preflight-api-access-production-password-auth.yml", import.meta.url);

async function workflow() {
  return await readFile(workflowUrl, "utf8");
}

test("production password-auth preflight is manual, protected, main-only, and validation-only", async () => {
  const source = await workflow();
  assert.match(source, /workflow_dispatch:/);
  assert.match(source, /environment: api-access-production/);
  assert.match(source, /confirm_password_auth_preflight/);
  assert.match(source, /GITHUB_REF.*refs\/heads\/main/);
  assert.match(source, /git rev-parse HEAD/);
  assert.match(source, /GITHUB_SHA/);
  assert.match(source, /API_ACCESS_MODE: live/);
  assert.match(source, /API_ACCESS_ENABLED: "true"/);
  assert.match(source, /CUSTOMER_ACCOUNTS_ENABLED: "true"/);
  assert.match(source, /SUBSCRIPTION_BILLING_ENABLED: "false"/);
  assert.doesNotMatch(source, /sam deploy/);
  assert.doesNotMatch(source, /secrets\.STRIPE_SECRET_KEY/);
  assert.doesNotMatch(source, /secrets\.STRIPE_SUBSCRIPTION_WEBHOOK_SECRET/);
});

test("production password-auth preflight validates the already-live customer-account baseline", async () => {
  const source = await workflow();
  assert.match(source, /current_api_access_enabled.*== true/);
  assert.match(source, /current_customer_accounts_enabled.*== true/);
  assert.match(source, /current_subscription_billing_enabled.*== true/);
  assert.match(source, /\.enabled == true/);
  assert.match(source, /\.customerAccountsEnabled == true/);
  assert.match(source, /\.subscriptionBillingEnabled == true/);
  assert.doesNotMatch(source, /customerAccountsEnabled == false/);
});

test("production password-auth preflight validates auth independence, SES readiness, and production API public-base frontend targeting", async () => {
  const source = await workflow();
  assert.match(source, /CUSTOMER_AUTH_PEPPER/);
  assert.match(source, /CUSTOMER_AUTH_PEPPER.*API_KEY_PEPPER/);
  assert.match(source, /CUSTOMER_AUTH_PEPPER.*API_ACCESS_ADMIN_SECRET/);
  assert.match(source, /sesv2 get-email-identity/);
  assert.match(source, /VerifiedForSendingStatus/);
  assert.match(source, /sesv2 get-account/);
  assert.match(source, /ProductionAccessEnabled/);
  assert.match(source, /Verify deployed customer frontend targets the production API public base/);
  assert.match(source, /SITE_ORIGIN.*account\/api-keys\//);
  assert.match(source, /PUBLIC_API_BASE: https:\/\/api\.solve-lang\.com/);
  assert.match(source, /grep -Fq -- "\\"\$PUBLIC_API_BASE\\""/);
  assert.match(source, /grep -Fq -- "'\$PUBLIC_API_BASE'"/);
  assert.ok(source.includes("grep -Eq -- '\\.execute-api\\.[a-z0-9-]+\\.amazonaws\\.com'"));
  assert.match(source, /raw execute-api API base; it must target only the production API public base/);
  assert.doesNotMatch(source, /does not contain the exact production API base string from CloudFormation/);
});

test("production password-auth preflight verifies password routes, revocation hardening, and safe redeploy controls", async () => {
  const source = await workflow();
  assert.match(source, /Path: \/customer\/auth\/password/);
  assert.match(source, /Path: \/customer\/auth\/credentials/);
  assert.match(source, /scrypt-v1/);
  assert.match(source, /authVersion/);
  assert.match(source, /SubscriptionBillingRequirements/);
  assert.match(source, /! grep -q 'SubscriptionBillingRemainsTestOnly'/);
  assert.match(source, /Wait for earlier production deployment requests/);
  assert.match(source, /INITIAL_API_ACCESS_ENABLED/);
  assert.match(source, /INITIAL_CUSTOMER_ACCOUNTS_ENABLED/);
  assert.match(source, /rollback-production-customer-accounts\.sh/);
});

test("production password-auth preflight writes an explicit no-side-effect readiness summary", async () => {
  const source = await workflow();
  assert.match(source, /Validated commit: `%s`/);
  assert.match(source, /Current API access enabled: \*\*true\*\*/);
  assert.match(source, /Current customer accounts enabled: \*\*true\*\*/);
  assert.match(source, /Current subscription billing enabled: \*\*true\*\*/);
  assert.match(source, /Deployment performed: \*\*no\*\*/);
  assert.match(source, /Email sent: \*\*no\*\*/);
  assert.match(source, /Stripe\/webhook used: \*\*no\*\*/);
  assert.match(source, /Charges performed: \*\*no\*\*/);
});

test("production password-auth preflight live-state guard asserts billing is already enabled", async () => {
  const source = await workflow();
  assert.match(source, /Verify current production stack remains live with billing enabled/);
  assert.match(source, /Production subscription billing must already be enabled\./);
  assert.doesNotMatch(source, /remains live with billing disabled/);
  assert.doesNotMatch(source, /current_subscription_billing_enabled.*== false/);
  assert.doesNotMatch(source, /\.subscriptionBillingEnabled == false/);
});

test("production password-auth preflight never demands the raw CloudFormation API base in frontend assets", async () => {
  const source = await workflow();
  assert.doesNotMatch(source, /Verify deployed customer frontend targets exact production API/);
  assert.doesNotMatch(source, /grep -Fq -- "\\"\$API_BASE\\""/);
  assert.doesNotMatch(source, /grep -Fq -- "'\$API_BASE'"/);
  assert.doesNotMatch(source, /does not contain the exact production API base/);
});
