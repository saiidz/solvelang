import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Phase 3 (M2) move pin: the entitlements deploy must build and deploy
// the private platform copy of services/entitlements, never this repo's
// public copy. If the re-point is ever reverted or reordered after the
// install step, this pin fails.
const workflowPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  ".github",
  "workflows",
  "deploy-entitlements.yml",
);
const workflow = readFileSync(workflowPath, "utf8");

test("entitlements deploy checks out the private platform source", () => {
  assert.ok(workflow.includes("repository: saiidz/solvelang-platform"));
  assert.ok(workflow.includes("ssh-key: ${{ secrets.PLATFORM_PRIVATE_REPO_DEPLOY_KEY }}"));
  assert.ok(workflow.includes("path: private-src"));
});

test("entitlements deploy assembles the private tree over the public copy", () => {
  assert.ok(workflow.includes("rm -rf services/entitlements"));
  assert.ok(workflow.includes("cp -r private-src/services/entitlements services/entitlements"));
});

test("entitlements deploy assembles before installing or testing", () => {
  const assemble = workflow.indexOf("Assemble the entitlements source from the private repo");
  const install = workflow.indexOf("npm install");
  const testRun = workflow.indexOf("npm test");
  assert.ok(assemble >= 0, "assemble step present");
  assert.ok(install > assemble, "assemble precedes npm install");
  assert.ok(testRun > assemble, "assemble precedes npm test");
});

test("entitlements deploy keeps the launch-gate env contract", () => {
  // ops/launch/launch-control.mjs asserts these markers on this workflow.
  assert.ok(workflow.includes("LEGAL_IDENTITY_VERIFIED"));
  assert.ok(workflow.includes("DURABLE_CONFIRMATION_PROVIDER"));
});
