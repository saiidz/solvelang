import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

// QA pins for the Repo Fix Audit env-size cure (Cure 1+2):
// the production redeploy (run 46543186808) failed at the SAM step
// because ApiAccessFunction's Lambda environment measured 4104 bytes
// against the 4096-byte hard limit once the audit feature added its
// variables. The stack rolled back cleanly; production was unharmed.
//   Cure 1: RepoFixAuditTable gets an explicit physical name that is
//     SHORTER than the auto-generated one (~63 chars) — the name is
//     the value carried by the REPO_FIX_AUDIT_TABLE pointer in two
//     function environments, so the saved characters buy the bytes
//     back. The name must stay inside the stack-prefixed namespace:
//     the production deploy policy only allows
//     table/solvelang-api-access-production-* (a shorter
//     out-of-namespace name failed the Dec 1 redeploy with
//     AccessDenied on create; the stack rolled back cleanly).
//   Cure 2: every variable on ApiAccessFunction was audited against
//     the codebase — all 64 are read under src/ (config.js parses the
//     environment centrally), so NONE qualified for removal. The last
//     pin below keeps that audit executable: a variable that stops
//     being read fails here instead of silently costing bytes.
// The table pointer must stay on ApiAccessFunction: the Stripe
// webhook recording path on the main function writes the audit
// record (design intent — removing it is not a cure).

const templateUrl = new URL("../template.yaml", import.meta.url);
const TABLE_POINTER = "REPO_FIX_AUDIT_TABLE: !Ref RepoFixAuditTable";
const SHORT_TABLE_NAME = "solvelang-api-access-production-audits";

function resourceBlock(source, name) {
  const start = source.indexOf(`\n  ${name}:`);
  assert.notEqual(start, -1, `${name} exists in the template`);
  const rest = source.slice(start + 1);
  const next = rest.slice(name.length + 3).search(/\n  [A-Z][A-Za-z0-9]+:/);
  return next === -1 ? rest : rest.slice(0, name.length + 3 + next);
}

function apiAccessVariableNames(source) {
  const block = resourceBlock(source, "ApiAccessFunction");
  const variablesStart = block.indexOf("        Variables:");
  assert.notEqual(variablesStart, -1, "ApiAccessFunction declares a Variables block");
  const names = [];
  for (const line of block.slice(variablesStart).split("\n").slice(1)) {
    const match = line.match(/^ {10}([A-Z0-9_]+):/);
    if (!match) break;
    names.push(match[1]);
  }
  return names;
}

test("the audit table carries the explicit short physical name, mode-scoped", async () => {
  const source = await readFile(templateUrl, "utf8");
  const table = resourceBlock(source, "RepoFixAuditTable");
  assert.ok(
    table.includes(
      `TableName: !If [LiveModeEnabled, ${SHORT_TABLE_NAME}, solvelang-api-access-test-audits]`,
    ),
    "RepoFixAuditTable declares the short explicit TableName, scoped by mode (live keeps the production name byte-identical; test gets its own table)",
  );
  assert.ok(SHORT_TABLE_NAME.length <= 40, "the explicit name stays well under the ~63-char auto-generated name — that is the cure");
  assert.ok(
    SHORT_TABLE_NAME.startsWith("solvelang-api-access-production-"),
    "the explicit name stays inside the namespace the production deploy policy allows",
  );
  assert.equal(
    source.split(SHORT_TABLE_NAME).length - 1,
    1,
    "the production name appears exactly once (the live branch of the mode-scoped TableName)",
  );
  assert.equal(
    source.split("solvelang-api-access-test-audits").length - 1,
    1,
    "the test name appears exactly once (the test branch of the mode-scoped TableName)",
  );
});

test("the audit table pointer stays on the webhook writer and the satellite", async () => {
  const source = await readFile(templateUrl, "utf8");
  assert.ok(
    resourceBlock(source, "ApiAccessFunction").includes(TABLE_POINTER),
    "ApiAccessFunction keeps REPO_FIX_AUDIT_TABLE (webhook recording path)",
  );
  assert.ok(
    resourceBlock(source, "RepoFixAuditFunction").includes(TABLE_POINTER),
    "RepoFixAuditFunction keeps REPO_FIX_AUDIT_TABLE",
  );
  assert.equal(
    source.split(TABLE_POINTER).length - 1,
    2,
    "REPO_FIX_AUDIT_TABLE appears exactly twice",
  );
});

test("every ApiAccessFunction environment variable is read under src/", async () => {
  const source = await readFile(templateUrl, "utf8");
  const names = apiAccessVariableNames(source);
  assert.ok(names.length >= 60, `expected the full ApiAccessFunction env block, got ${names.length}`);
  const srcRoot = new URL("../src/", import.meta.url);
  const entries = await readdir(srcRoot, { recursive: true });
  let corpus = "";
  for (const entry of entries) {
    if (entry.endsWith(".js")) {
      corpus += await readFile(new URL(entry, srcRoot), "utf8");
    }
  }
  assert.ok(corpus.length > 0, "src corpus loaded");
  for (const name of names) {
    assert.ok(
      new RegExp(`${name}(?![A-Z0-9_])`).test(corpus),
      `${name} is declared on ApiAccessFunction but never read under src/ — remove it or restore the read`,
    );
  }
});
