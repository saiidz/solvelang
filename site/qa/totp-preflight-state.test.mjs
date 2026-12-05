import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Tidy-up pin: the production TOTP preflight verifies the ENABLED state
// (authenticator 2FA has been live since Nov 30, 2026). The retired
// first-enable guard asserted the opposite and could only ever fail as
// "not applicable"; if it ever comes back, this pin fails.
const workflowPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  ".github",
  "workflows",
  "preflight-api-access-production-totp.yml",
);
const workflow = readFileSync(workflowPath, "utf8");

test("TOTP preflight asserts the enabled live state", () => {
  assert.ok(workflow.includes('[[ "$totp" == true ]]'));
  assert.ok(workflow.includes(".customerTotpEnabled == true"));
  assert.ok(workflow.includes("- Current authenticator 2FA enabled: **true**"));
});

test("TOTP preflight no longer carries the first-enable guard", () => {
  assert.ok(!workflow.includes('[[ "$totp" == false ]]'));
  assert.ok(!workflow.includes("first-enable preflight is not applicable"));
  assert.ok(!workflow.includes("- Current authenticator 2FA enabled: **false**"));
});
