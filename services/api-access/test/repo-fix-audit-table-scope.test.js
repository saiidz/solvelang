import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// QA pins for the Phase 2 audit-table mode-scope cure:
// the shared template named RepoFixAuditTable with the FIXED literal
// "solvelang-api-access-production-audits" (the env-size cure's name).
// CloudFormation early validation probes the explicitly named table,
// so the TEST stack's create probed — and collided with — the live
// production table and failed ResourceExistenceCheck (CloudTrail,
// Dec 1 2026: GetResourcePolicy on the production table as the deploy
// role, invokedBy cloudformation.amazonaws.com, PolicyNotFoundException).
// The cure scopes the physical name by ApiAccessMode: live keeps the
// production name byte-identical (the live table is never replaced);
// test resolves to its own table. These pins hold both directions and
// the negatives, so the collision cannot silently return.

const templateUrl = new URL("../template.yaml", import.meta.url);
const PRODUCTION_NAME = "solvelang-api-access-production-audits";
const TEST_NAME = "solvelang-api-access-test-audits";
const SCOPED_TABLE_NAME =
  `TableName: !If [LiveModeEnabled, ${PRODUCTION_NAME}, ${TEST_NAME}]`;

function resourceBlock(source, name) {
  const start = source.indexOf(`\n  ${name}:`);
  assert.notEqual(start, -1, `${name} exists in the template`);
  const rest = source.slice(start + 1);
  const next = rest.slice(name.length + 3).search(/\n  [A-Z][A-Za-z0-9]+:/);
  return next === -1 ? rest : rest.slice(0, name.length + 3 + next);
}

test("the mode condition keys off ApiAccessMode exactly", async () => {
  const source = await readFile(templateUrl, "utf8");
  assert.ok(
    source.includes('  LiveModeEnabled: !Equals [!Ref ApiAccessMode, "live"]'),
    "LiveModeEnabled is defined as ApiAccessMode == \"live\"",
  );
  const params = source.slice(source.indexOf("  ApiAccessMode:"), source.indexOf("  CustomerAccountsEnabled:"));
  assert.ok(
    params.includes("AllowedValues: [test, live]"),
    "ApiAccessMode keeps its [test, live] values — the cure must not rename the modes",
  );
});

test("the audit table name resolves per mode, production byte-identical", async () => {
  const source = await readFile(templateUrl, "utf8");
  const table = resourceBlock(source, "RepoFixAuditTable");
  assert.ok(
    table.includes(SCOPED_TABLE_NAME),
    "RepoFixAuditTable TableName is the mode-scoped !If (live branch first, test branch second)",
  );
  assert.ok(
    table.includes("DeletionPolicy: Retain") && table.includes("UpdateReplacePolicy: Retain"),
    "the table keeps its Retain policies — the live table is never replaced",
  );
});

test("no bare shared literal survives anywhere in the template", async () => {
  const source = await readFile(templateUrl, "utf8");
  assert.equal(
    source.split(`TableName: ${PRODUCTION_NAME}`).length - 1,
    0,
    "no resource declares the production name as a bare TableName anymore",
  );
  assert.equal(
    source.split(PRODUCTION_NAME).length - 1,
    1,
    "the production name occurs exactly once in the whole template (the live branch)",
  );
  assert.equal(
    source.split(TEST_NAME).length - 1,
    1,
    "the test name occurs exactly once in the whole template (the test branch)",
  );
});

test("every consumer still resolves the table through the resource reference", async () => {
  const source = await readFile(templateUrl, "utf8");
  assert.equal(
    source.split("REPO_FIX_AUDIT_TABLE: !Ref RepoFixAuditTable").length - 1,
    2,
    "both function environments keep the !Ref pointer (it resolves per stack)",
  );
  assert.equal(
    source.split("TableName: !Ref RepoFixAuditTable").length - 1,
    1,
    "the IAM policy keeps the !Ref TableName (it resolves per stack)",
  );
});
