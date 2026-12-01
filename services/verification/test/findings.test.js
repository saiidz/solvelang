// QA pins for findings collection + classification (Slice 3, Leg 1).
// The receipt text samples are the receipt builder's real shapes
// (site/app/change-impact-receipt/core/receipt.ts).
import assert from "node:assert/strict";
import test from "node:test";

import { classifyFindingText, collectRunFindings, findingKey } from "../src/findings.js";

test("classifier: the brief's pinned prefixes", () => {
  assert.equal(
    classifyFindingText("No tests in the diff: none of the 3 changed file(s) is a test file, and no test is added or updated."),
    "no-tests-in-diff"
  );
  assert.equal(
    classifyFindingText("PR Gate policy evaluation as printed by the tool (report-only mode, informational): verdict FAIL across 2 rule(s)."),
    "pr-gate-policy"
  );
  assert.equal(
    classifyFindingText("PR Gate policy verdict is not usable as clearance evidence: every policy rule was SKIPPED (for example because no policy file was found), whatever the headline verdict printed."),
    "pr-gate-policy"
  );
  assert.equal(
    classifyFindingText("No CI evidence exists for the head: the check-runs endpoint returned 0 check runs for the head SHA."),
    "ci-evidence"
  );
});

test("classifier: further real receipt prefixes map honestly", () => {
  assert.equal(classifyFindingText("Base comparison: status diverged, ahead 1 / behind 2 against the current base branch (main)."), "base-comparison");
  assert.equal(classifyFindingText("Base drift was not checked: no compare result was supplied for this receipt."), "base-comparison");
  assert.equal(classifyFindingText("The PR is reported not mergeable (mergeable_state: dirty); it cannot be merged as-is."), "mergeability");
  assert.equal(classifyFindingText("CI is green on the head as read: 2 check run(s), all success — Tests."), "ci-state");
  assert.equal(classifyFindingText("CI has failing check run(s) on the head: Tests."), "ci-state");
  assert.equal(classifyFindingText("No review exists: the reviews endpoint returned 0 submitted reviews for this PR."), "review-evidence");
  assert.equal(classifyFindingText("The diff touches 1 test file(s): src/a.test.js. Whether those tests pass is a separate question (see the CI finding)."), "tests-in-diff");
  assert.equal(classifyFindingText("SolveLang PR Gate / context-index route failed: boom. No tool report is claimed."), "pr-gate-route");
  assert.equal(classifyFindingText("Blast radius (Solve Graph impact, graph integrity verified, 3 nodes / 2 edges): headline."), "blast-radius");
  assert.equal(classifyFindingText("Runtime behaviour of the changed code was not executed for this receipt (read-only service)."), "runtime-behaviour");
});

test("classifier: fallback is a slug of the first clause, capped at 48 chars", () => {
  assert.equal(classifyFindingText("Something Entirely New happened: details follow."), "something-entirely-new-happened");
  assert.equal(classifyFindingText(""), "finding");
  assert.equal(classifyFindingText(null), "finding");
  const long = classifyFindingText(`${"word ".repeat(30)}: tail`);
  assert.ok(long.length <= 48);
});

test("collectRunFindings: receipt findings keep label/text, path null, source receipt", () => {
  const findings = collectRunFindings({
    receipt: {
      findings: [
        { label: "verified", text: "No tests in the diff: none of the 1 changed file(s) is a test file.", provenance: "p" },
        { label: "unverified", text: "Runtime behaviour of the changed code was not executed for this receipt (read-only service).", provenance: "p" },
      ],
    },
    gateResult: null,
  });
  assert.equal(findings.length, 2);
  assert.deepEqual(findings[0], {
    label: "verified",
    rule: "no-tests-in-diff",
    path: null,
    text: "No tests in the diff: none of the 1 changed file(s) is a test file.",
    source: "receipt",
  });
  assert.equal(findings[1].rule, "runtime-behaviour");
});

test("collectRunFindings: policy verdicts map status to label and extract the protected path", () => {
  const findings = collectRunFindings({
    receipt: { findings: [] },
    gateResult: {
      policy: {
        evaluation: {
          verdicts: [
            { rule: "protected-paths", status: "fail", detail: "Changed protected path(s): src/core/a.js, src/core/b.js." },
            { rule: "max-files", status: "pass" },
            { rule: "labels", status: "skip", detail: "No labels." },
          ],
        },
      },
    },
  });
  assert.equal(findings.length, 3);
  assert.equal(findings[0].label, "failed");
  assert.equal(findings[0].source, "policy");
  assert.equal(findings[0].path, "src/core/a.js");
  assert.equal(findings[0].text, "PR Gate policy rule protected-paths: fail. Changed protected path(s): src/core/a.js, src/core/b.js.");
  assert.equal(findings[1].label, "verified");
  assert.equal(findings[1].path, null);
  assert.equal(findings[1].text, "PR Gate policy rule max-files: pass.");
  assert.equal(findings[2].label, "unverified");
});

test("collectRunFindings: empty inputs yield an empty list", () => {
  assert.deepEqual(collectRunFindings({ receipt: null, gateResult: null }), []);
  assert.deepEqual(collectRunFindings({}), []);
});

test("findingKey joins rule and path", () => {
  assert.equal(findingKey({ rule: "protected-paths", path: "src/a.js" }), "protected-paths|src/a.js");
  assert.equal(findingKey({ rule: "no-tests-in-diff", path: null }), "no-tests-in-diff|");
  assert.equal(findingKey({ rule: "no-tests-in-diff" }), "no-tests-in-diff|");
});
