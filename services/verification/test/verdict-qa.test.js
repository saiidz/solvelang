// QA pins for the verification verdict fixes the root suite covers
// only at the unit level: the inconsistent-policy edge case and the
// missing-vs-invalid config distinction, exercised end to end
// through parse -> blocking -> summary composition, exactly as the
// runner wires them.
import assert from "node:assert/strict";
import test from "node:test";

import {
  computeBlocking,
  composeCheckSummary,
  parseVerificationConfig,
} from "../src/verdict.js";

const OWN = "SolveLang Verification";

const ranGate = (summary) => ({ status: "ran", summary });

// --- Fix 1: failed policy, no verdicts/reasons ---

test("qa: policyPassed=false with policyVerdicts absent from the summary object blocks", () => {
  const { blocked, reasons } = computeBlocking({
    gateRoute: ranGate({ policyPassed: false, integrityVerified: true }),
    checkRuns: [],
    requiredChecks: [],
    ownCheckName: OWN,
  });
  assert.equal(blocked, true);
  assert.equal(reasons.length, 1);
  assert.match(reasons[0], /supplied no verdicts or reasons/);
});

test("qa: the inconsistency reason reaches the composed check summary verbatim", () => {
  const { blocked, reasons } = computeBlocking({
    gateRoute: ranGate({ policyPassed: false, policyVerdicts: [], integrityVerified: true }),
    checkRuns: [],
    requiredChecks: [],
    ownCheckName: OWN,
  });
  const { title, summary } = composeCheckSummary({
    mode: "enforce",
    blocked,
    reasons,
    grading: { verified: 0, failed: 0, unverified: 0 },
    configInvalid: false,
    ignoredCount: 0,
    durationMs: 500,
  });
  assert.match(title, /Verification failed/);
  assert.match(summary, /Blocking evidence:/);
  assert.match(summary, /inconsistent policy result/);
});

test("qa: a passing policy with empty verdicts does NOT trip the inconsistency branch", () => {
  const { blocked, reasons } = computeBlocking({
    gateRoute: ranGate({ policyPassed: true, policyVerdicts: [], integrityVerified: true }),
    checkRuns: [],
    requiredChecks: [],
    ownCheckName: OWN,
  });
  assert.equal(blocked, false);
  assert.deepEqual(reasons, []);
});

// --- Fix 2: missing config vs invalid config, wired end to end ---

test("qa: missing config -> report-only default, unblocked, no config error in summary", () => {
  const { config, invalid, present } = parseVerificationConfig(null);
  assert.equal(present, false);
  assert.equal(invalid, false);
  const { blocked } = computeBlocking({
    gateRoute: ranGate({ policyPassed: true, policyVerdicts: [], integrityVerified: true }),
    checkRuns: [],
    requiredChecks: config.requiredChecks,
    ownCheckName: OWN,
    configInvalid: invalid,
  });
  assert.equal(blocked, false);
  const { title, summary } = composeCheckSummary({
    mode: config.mode,
    blocked,
    reasons: [],
    grading: { verified: 1, failed: 0, unverified: 0 },
    configInvalid: invalid,
    ignoredCount: 0,
    durationMs: 500,
  });
  assert.equal(config.mode, "report-only");
  assert.match(title, /report-only/);
  assert.doesNotMatch(summary, /Config error/);
});

test("qa: invalid config -> blocked, explicit config error in summary, no silent fallback wording", () => {
  const { config, invalid, present } = parseVerificationConfig(
    JSON.stringify({ version: 1, mode: "strict" })
  );
  assert.equal(present, true);
  assert.equal(invalid, true);
  const { blocked, reasons } = computeBlocking({
    gateRoute: ranGate({ policyPassed: true, policyVerdicts: [], integrityVerified: true }),
    checkRuns: [],
    requiredChecks: config.requiredChecks,
    ownCheckName: OWN,
    configInvalid: invalid,
  });
  assert.equal(blocked, true);
  assert.match(reasons.join(" "), /Verification config error/);
  const { summary } = composeCheckSummary({
    mode: config.mode,
    blocked,
    reasons,
    grading: { verified: 0, failed: 0, unverified: 0 },
    configInvalid: invalid,
    ignoredCount: 0,
    durationMs: 500,
  });
  assert.match(summary, /\*\*Config error:\*\*/);
  assert.match(summary, /no verification policy was applied for this run/);
  assert.match(summary, /NOT silently replaced with report-only defaults/);
  assert.doesNotMatch(summary, /defaults were applied \(report-only/);
});
