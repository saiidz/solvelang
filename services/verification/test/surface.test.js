// QA pins for Slice 3 items 3 + 5 (trust surfaces): the ledger is
// generated from audit data only — a seeded mislabel appears with
// its correction, a cross-run label flip is derived as a
// correction, false "verified" labels are counted at the top — and
// the analytics figures reconcile with the audit export for the
// same window. Cost per verified PR stays absent (null), never a
// figure.
import assert from "node:assert/strict";
import test from "node:test";

import { buildAuditExport } from "../src/export.js";
import {
  deriveAnalytics,
  deriveCorrections,
  deriveFalseLabelLedger,
  renderAnalyticsPage,
  renderLedgerPage,
} from "../src/surface.js";

const runs = [
  {
    id: "run_1",
    repo: "octo/demo",
    pr: 7,
    conclusion: "success",
    decisionId: "dec_a",
    storedAt: "2026-11-29T01:00:00.000Z",
    grading: { verified: 2, failed: 0, unverified: 1 },
    findings: [
      { label: "verified", rule: "ci-state", path: null, text: "CI is green" },
      {
        label: "verified",
        rule: "no-tests-in-diff",
        path: null,
        text: "No tests in the diff: x",
        dismissal: { count: 1, lastReason: "e2e repo", lastActor: "rev", lastAt: "2026-11-29T01:30:00.000Z" },
      },
      { label: "unverified", rule: "blast-radius", path: null, text: "Blast radius …" },
    ],
  },
  {
    id: "run_2",
    repo: "octo/demo",
    pr: 7,
    conclusion: "success",
    decisionId: "dec_b",
    storedAt: "2026-11-29T02:00:00.000Z",
    grading: { verified: 1, failed: 1, unverified: 1 },
    findings: [
      // The same finding (ci-state|) graded differently by the
      // later run: the earlier "verified" label was wrong.
      { label: "failed", rule: "ci-state", path: null, text: "CI is failing" },
      { label: "unverified", rule: "blast-radius", path: null, text: "Blast radius …" },
    ],
  },
];

const events = [
  {
    id: "ev_seed",
    kind: "correction",
    repo: "octo/demo",
    pr: 9,
    findingKey: "mergeability|",
    originalLabel: "verified",
    correctedLabel: "unverified",
    reason: "Seeded staging mislabel: mergeable state was misread.",
    actor: "owner",
    storedAt: "2026-11-29T03:00:00.000Z",
  },
  {
    id: "ev_d1",
    kind: "dismissal",
    repo: "octo/demo",
    pr: 7,
    findingKey: "no-tests-in-diff|",
    reason: "e2e repo",
    storedAt: "2026-11-29T01:30:00.000Z",
  },
];

test("ledger: seeded mislabel appears with its correction", () => {
  const ledger = deriveFalseLabelLedger({ repo: "octo/demo", runs, events });
  const seeded = ledger.corrections.find((c) => c.source === "recorded");
  assert.ok(seeded);
  assert.equal(seeded.findingKey, "mergeability|");
  assert.equal(seeded.originalLabel, "verified");
  assert.equal(seeded.correctedLabel, "unverified");
  assert.match(seeded.reason, /Seeded staging mislabel/);
  const page = renderLedgerPage(ledger);
  assert.match(page, /mergeability\|/);
  assert.match(page, /Seeded staging mislabel/);
});

test("ledger: a cross-run label flip is derived as a correction", () => {
  const corrections = deriveCorrections({ runs, events });
  const flip = corrections.find((c) => c.source === "rerun");
  assert.ok(flip);
  assert.equal(flip.findingKey, "ci-state|");
  assert.equal(flip.originalLabel, "verified");
  assert.equal(flip.correctedLabel, "failed");
});

test("ledger: totals + false-verified count are stated, not buried", () => {
  const ledger = deriveFalseLabelLedger({ repo: "octo/demo", runs, events });
  assert.equal(ledger.runCount, 2);
  assert.equal(ledger.findingsGraded, 5);
  assert.deepEqual(ledger.byLabel, { verified: 2, failed: 1, unverified: 2 });
  // The seeded verified->unverified AND the flipped verified->failed.
  assert.equal(ledger.falseVerifiedCount, 2);
  assert.match(renderLedgerPage(ledger), /False "verified" labels: <strong>2<\/strong>/);
});

test("analytics reconciles with the audit export for the same window", () => {
  const analytics = deriveAnalytics({ repo: "octo/demo", runs, events });
  const exported = buildAuditExport({ repo: "octo/demo", runs, events });
  assert.equal(analytics.runCount, exported.reconciliation.runCount);
  const gradeSums = analytics.gradesOverTime.reduce(
    (acc, day) => ({
      verified: acc.verified + day.verified,
      failed: acc.failed + day.failed,
      unverified: acc.unverified + day.unverified,
    }),
    { verified: 0, failed: 0, unverified: 0 }
  );
  assert.deepEqual(gradeSums, { verified: 3, failed: 1, unverified: 2 });
  assert.deepEqual(analytics.topFailingRules, [{ rule: "ci-state", count: 1 }]);
  assert.equal(analytics.dismissals.events, 1);
  assert.equal(analytics.dismissals.dismissedFindings, 1);
  assert.equal(analytics.dismissals.totalFindings, 5);
  assert.equal(analytics.dismissals.rate, 0.2);
});

test("analytics: cost per verified PR is absent, and the page says why", () => {
  const analytics = deriveAnalytics({ repo: "octo/demo", runs, events });
  assert.equal(analytics.costPerVerifiedPr, null);
  const page = renderAnalyticsPage(analytics);
  assert.match(page, /Not published yet/);
  assert.match(page, /100 real runs/);
  assert.doesNotMatch(page, /\$\s?\d/);
});
