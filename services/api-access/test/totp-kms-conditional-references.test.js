import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// QA pins for the TOTP KMS conditional-reference cure: the
// CustomerTotpKmsKeyArn parameter defaults to a deliberately
// nonexistent ARN, so on a fresh CREATE (the test stack) every
// reference to it must render only when the TOTP feature is on —
// otherwise CloudFormation EarlyValidation rejects the template
// for pointing at a key that does not exist. Production deploys
// are UPDATEs reusing the stored real ARN and never tripped this.

const templateUrl = new URL("../template.yaml", import.meta.url);
const source = await readFile(templateUrl, "utf8");

const WRAP = "!If [CustomerTotpFeatureEnabled, !Ref CustomerTotpKmsKeyArn, disabled]";
const count = (text, needle) => text.split(needle).length - 1;

test("disabled path: every KMS env pointer is wrapped in the TOTP condition", () => {
  assert.equal(count(source, `API_CUSTOMER_TOTP_KMS_KEY_ARN: ${WRAP}`), 8);
  assert.equal(count(source, `API_PLATFORM_TOKENS_KMS_KEY_ARN: ${WRAP}`), 1);
  // No bare (unconditional) env pointer remains anywhere.
  assert.doesNotMatch(source, /KMS_KEY_ARN: !Ref CustomerTotpKmsKeyArn\s*$/m);
});

test("disabled path: both KMS policy statements are gated on conditions that require TOTP", () => {
  const resources = source.slice(source.indexOf("\nResources:"));
  const lines = resources.split("\n");
  const hits = [];
  lines.forEach((line, i) => {
    if (line.includes("Resource: !Ref CustomerTotpKmsKeyArn")) hits.push(i);
  });
  assert.equal(hits.length, 2);
  for (const i of hits) {
    let condition = null;
    for (let j = i - 1; j >= Math.max(0, i - 30); j--) {
      if (/^\s*- !If\s*$/.test(lines[j])) {
        condition = lines[j + 1].trim().replace(/^- /, "");
        break;
      }
    }
    assert.ok(
      condition === "CustomerTotpFeatureEnabled" || condition === "PlatformConnectionsKmsFeatureEnabled",
      `KMS statement governed by ${condition}`,
    );
  }
  // The combined condition requires customer accounts AND TOTP.
  assert.match(source, /PlatformConnectionsKmsFeatureEnabled: !And \[!Equals \[!Ref CustomerAccountsEnabled, "true"\], !Equals \[!Ref CustomerTotpEnabled, "true"\]\]/);
  assert.match(source, /CustomerTotpFeatureEnabled: !Equals \[!Ref CustomerTotpEnabled, "true"\]/);
});

test("every reference to the KMS parameter is accounted for", () => {
  // 1 enablement-rule assertion + 9 env wraps + 2 policy resources.
  assert.equal(count(source, "!Ref CustomerTotpKmsKeyArn"), 12);
});

test("enabled path: rendering is unchanged when TOTP is on", () => {
  // The wrap true branch is the exact pre-cure value, all 9 times.
  assert.equal(count(source, WRAP), 9);
  // Encryption-context scoping on both statements is untouched.
  assert.match(source, /kms:EncryptionContext:purpose: solvelang-customer-totp/);
  assert.match(source, /kms:EncryptionContext:purpose: solvelang-platform-connection/);
  // The parameter keeps its sentinel default and the enablement
  // rule still rejects that sentinel when TOTP is switched on.
  assert.match(source, /Default: arn:aws:kms:us-east-1:000000000000:key\/disabled/);
  assert.match(source, /Authenticator 2FA requires a dedicated KMS encryption key ARN/);
});
