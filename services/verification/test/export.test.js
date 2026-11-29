// QA pins for Slice 3 item 2 (audit export): the export document
// reconciles 1:1 with the governance decision log through the
// decision ids — every run is present, every decision id is listed
// once, and runs without a decision id are counted, not hidden.
import assert from "node:assert/strict";
import test from "node:test";

import { buildAuditExport } from "../src/export.js";

const runs = [
  {
    id: "run_2",
    repo: "octo/demo",
    pr: 7,
    conclusion: "success",
    decisionId: "dec_b",
    storedAt: "2026-11-29T02:00:00.000Z",
  },
  {
    id: "run_1",
    repo: "octo/demo",
    pr: 6,
    conclusion: "success",
    decisionId: "dec_a",
    storedAt: "2026-11-29T01:00:00.000Z",
  },
  {
    id: "run_3",
    repo: "octo/demo",
    pr: 8,
    conclusion: "error",
    decisionId: null,
    storedAt: "2026-11-29T03:00:00.000Z",
  },
];
const events = [
  {
    id: "ev_1",
    kind: "dismissal",
    repo: "octo/demo",
    findingKey: "ci-state|",
    storedAt: "2026-11-29T02:30:00.000Z",
  },
];

test("export: sorted runs, reconciliation counts every decision id", () => {
  const out = buildAuditExport({
    repo: "octo/demo",
    runs,
    events,
    generatedAt: "2026-11-29T04:00:00.000Z",
  });
  assert.equal(out.schema, "solvelang.verification.audit-export.v1");
  assert.equal(out.repo, "octo/demo");
  assert.deepEqual(
    out.runs.map((run) => run.id),
    ["run_1", "run_2", "run_3"]
  );
  assert.equal(out.reconciliation.runCount, 3);
  assert.equal(out.reconciliation.runsWithDecisionId, 2);
  assert.equal(out.reconciliation.runsWithoutDecisionId, 1);
  assert.deepEqual(out.reconciliation.decisionIds, ["dec_a", "dec_b"]);
  assert.equal(out.reconciliation.eventCount, 1);
  assert.equal(out.reconciliation.dismissalCount, 1);
});

test("export: an empty repo exports an honest empty document", () => {
  const out = buildAuditExport({ repo: "octo/none", runs: [], events: [] });
  assert.equal(out.reconciliation.runCount, 0);
  assert.deepEqual(out.reconciliation.decisionIds, []);
  assert.deepEqual(out.runs, []);
});
