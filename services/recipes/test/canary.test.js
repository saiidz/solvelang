// QA pins for the fix-dispatch canary (services/recipes/canary/).
//
// The canary is an operator shell tool, so its contract is pinned
// structurally: it must parse under bash, keep both tiers, write the
// status file on every run, clean up after the full tier, verify the
// bot author before declaring health, and never print a token.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const scriptPath = join(here, "..", "canary", "fix-dispatch-canary.sh");
const readmePath = join(here, "..", "canary", "README.md");
const script = readFileSync(scriptPath, "utf8");
const readme = readFileSync(readmePath, "utf8");

test("canary script parses under bash", () => {
  execFileSync("bash", ["-n", scriptPath]);
});

test("canary keeps both tiers and the probe checks the token path", () => {
  assert.match(script, /TIER="probe"/);
  assert.match(script, /"full"/);
  assert.match(script, /\/health/);
  assert.match(script, /\/apps\/product\/installations\/\$CANARY_INSTALLATION_ID\/repositories/);
});

test("canary full tier dispatches through the recipes service and verifies the bot author", () => {
  assert.match(script, /\/dispatch\/manual/);
  assert.match(script, /EXPECTED_AUTHOR="solvelang-process-solution\[bot\]"/);
  assert.match(script, /solvelang-recipes\/license-headers\//);
});

test("canary always cleans up the full tier (trap + revert + close + branch delete)", () => {
  assert.match(script, /trap cleanup EXIT/);
  assert.match(script, /git revert --no-edit/);
  assert.match(script, /state=closed/);
  assert.match(script, /git\/refs\/heads\//);
});

test("canary writes the status file on success and failure", () => {
  assert.match(script, /write_status true/);
  assert.match(script, /write_status false/);
  assert.match(script, /CANARY_STATUS_FILE/);
});

test("canary reads tokens from files and never echoes them", () => {
  assert.match(script, /MGOV_TOKEN="\$\(cat "\$MGOV_ADMIN_TOKEN_FILE"\)"/);
  assert.doesNotMatch(script, /echo[^"\n]*\$MGOV_TOKEN/);
  assert.doesNotMatch(script, /echo[^"\n]*\$RECIPES_TOKEN/);
});

test("canary README documents the schedule and the red-status rule", () => {
  assert.match(readme, /\*\/30 \* \* \* \*/);
  assert.match(readme, /full/);
  assert.match(readme, /do not sell or\s+deliver a Repo Fix Audit fix PR/i);
});
