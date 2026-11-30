import assert from "node:assert/strict";
import test from "node:test";

import { createRegistry, defaultRegistry } from "../src/registry.js";
import { createRecipesRunner } from "../src/runner.js";
import { AUDIT_PROFILE_NOTE, buildAuditProfileConfig } from "../src/audit-profile.js";

// QA pins for B3 — the config-free audit profile:
//   - a repo with NO config file + profile:"audit" runs the recipe
//     (graded report instead of silence) and the substitution is
//     announced in the record AND the receipt;
//   - a repo WITH a config file is governed by it byte for byte
//     (the profile never overrides);
//   - an INVALID config file keeps safe defaults even under the
//     audit profile (the profile never rescues a broken file);
//   - without profile:"audit", a missing config still skips — the
//     pre-B3 behaviour is byte-compatible;
//   - the profile itself is check-mode only for every recipe.

const PROBE = {
  id: "audit-profile-probe",
  title: "probe",
  triggerClasses: ["manual", "schedule", "pull_request"],
  identityClass: "scan",
};

function fakeRunner({ configText, audits, executed }) {
  const registry = createRegistry([PROBE]);
  let tick = 0;
  return createRecipesRunner({
    registry,
    readConfigTextAtRef: async () => configText,
    executeRecipe: async (args) => {
      executed.push(args);
      return {
        conclusion: "success",
        findings: [{ label: "verified", text: "Probe observed the fixture.", evidence: true }],
      };
    },
    postAudit: async (record) => {
      audits.push(record);
      return { ok: true };
    },
    now: () => (tick += 100),
    createId: () => "run-test-1",
  });
}

test("audit profile: missing config + profile audit runs the recipe with the note", async () => {
  const audits = [];
  const executed = [];
  const runner = fakeRunner({ configText: null, audits, executed });
  const { record, receipt } = await runner.runRecipe({
    repo: "stranger/no-config",
    recipeId: "audit-profile-probe",
    trigger: "manual",
    baseSha: "base-sha",
    profile: "audit",
  });
  assert.equal(record.conclusion, "success");
  assert.equal(executed.length, 1);
  assert.deepEqual(executed[0].options, { mode: "check" });
  assert.ok(record.notes.includes(AUDIT_PROFILE_NOTE));
  assert.ok(receipt.notes.includes(AUDIT_PROFILE_NOTE));
  assert.equal(audits.length, 1);
});

test("audit profile: a present config governs — disabled stays skipped", async () => {
  const audits = [];
  const executed = [];
  const configText = JSON.stringify({
    version: 1,
    recipes: { "audit-profile-probe": { enabled: false } },
  });
  const runner = fakeRunner({ configText, audits, executed });
  const { record } = await runner.runRecipe({
    repo: "owner/has-config",
    recipeId: "audit-profile-probe",
    trigger: "manual",
    baseSha: "base-sha",
    profile: "audit",
  });
  assert.equal(record.conclusion, "skipped");
  assert.equal(executed.length, 0);
  assert.ok(!record.notes.includes(AUDIT_PROFILE_NOTE));
});

test("audit profile: an invalid config keeps safe defaults (no rescue)", async () => {
  const audits = [];
  const executed = [];
  const runner = fakeRunner({ configText: "{ not json", audits, executed });
  const { record } = await runner.runRecipe({
    repo: "owner/broken-config",
    recipeId: "audit-profile-probe",
    trigger: "manual",
    baseSha: "base-sha",
    profile: "audit",
  });
  assert.equal(record.conclusion, "skipped");
  assert.equal(executed.length, 0);
  assert.ok(!record.notes.includes(AUDIT_PROFILE_NOTE));
  assert.ok(record.notes.some((note) => note.includes("invalid")));
});

test("no audit profile: missing config still skips (pre-B3 behaviour unchanged)", async () => {
  const audits = [];
  const executed = [];
  const runner = fakeRunner({ configText: null, audits, executed });
  const { record } = await runner.runRecipe({
    repo: "stranger/no-config",
    recipeId: "audit-profile-probe",
    trigger: "manual",
    baseSha: "base-sha",
  });
  assert.equal(record.conclusion, "skipped");
  assert.equal(executed.length, 0);
});

test("the audit profile enables the whole catalog in check mode only", () => {
  const config = buildAuditProfileConfig(defaultRegistry);
  const catalogIds = defaultRegistry.catalog().map((definition) => definition.id);
  assert.deepEqual(Object.keys(config.recipes).sort(), [...catalogIds].sort());
  for (const entry of Object.values(config.recipes)) {
    assert.equal(entry.enabled, true);
    assert.equal(entry.options.mode, "check");
  }
});
