// QA pins for Slice 3 item 4 (dismissal learning): the comment
// command parser, the dismissal attachment (grades never change),
// the annotation-level tuning (repeat dismissals only), and the
// runner wiring — a dismissed finding stays visible in the receipt
// with its reason, and a dismissal never suppresses blocking
// evidence.
import assert from "node:assert/strict";
import fs from "node:fs";
import { writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";

import {
  attachDismissals,
  countDismissals,
} from "../src/findings.js";
import { createVerificationRunner } from "../src/runner.js";
import {
  parseDismissalCommands,
  parseDismissalLines,
} from "../src/trigger.js";
import { computeAnnotations } from "../src/verdict.js";

test("dismissal lines: rule, optional path, required reason", () => {
  assert.deepEqual(
    parseDismissalLines("/solvelang dismiss no-tests-in-diff: tests live in the e2e repo"),
    [
      {
        rule: "no-tests-in-diff",
        path: null,
        reason: "tests live in the e2e repo",
        findingKey: "no-tests-in-diff|",
      },
    ]
  );
  assert.deepEqual(
    parseDismissalLines(
      "looks fine\n/solvelang dismiss protected-paths src/core.js: accepted risk, owner call\nthanks"
    ),
    [
      {
        rule: "protected-paths",
        path: "src/core.js",
        reason: "accepted risk, owner call",
        findingKey: "protected-paths|src/core.js",
      },
    ]
  );
  // No reason, no command.
  assert.deepEqual(parseDismissalLines("/solvelang dismiss no-tests-in-diff:"), []);
  assert.deepEqual(parseDismissalLines("/solvelang dismiss no-tests-in-diff"), []);
  // A discussed command inside a sentence does not fire.
  assert.deepEqual(
    parseDismissalLines("we could run /solvelang dismiss x: y here"),
    []
  );
});

test("dismissal commands: payload guards mirror the verify trigger", () => {
  const payload = {
    action: "created",
    issue: { number: 9, pull_request: { url: "https://api.github.com/x" } },
    comment: {
      id: 77,
      user: { login: "reviewer1" },
      body: "/solvelang dismiss ci-state: flaky runner, known\n/solvelang dismiss mergeability: discussed on the call",
    },
    repository: { name: "demo", owner: { login: "octo" } },
    installation: { id: 555 },
  };
  const commands = parseDismissalCommands(payload);
  assert.equal(commands.length, 2);
  assert.equal(commands[0].actor, "reviewer1");
  assert.equal(commands[0].prNumber, 9);
  assert.equal(commands[0].findingKey, "ci-state|");
  assert.equal(commands[1].findingKey, "mergeability|");
  // Edits do not re-fire; plain issues are not PRs.
  assert.deepEqual(parseDismissalCommands({ ...payload, action: "edited" }), []);
  assert.deepEqual(
    parseDismissalCommands({
      ...payload,
      issue: { number: 9 },
    }),
    []
  );
});

test("attachDismissals: counts + latest reason, grade untouched", () => {
  const findings = [
    { label: "verified", rule: "no-tests-in-diff", path: null, text: "No tests in the diff: x" },
    { label: "failed", rule: "ci-state", path: null, text: "CI is failing" },
  ];
  const events = [
    {
      kind: "dismissal",
      findingKey: "no-tests-in-diff|",
      reason: "first",
      actor: "a",
      storedAt: "2026-11-29T01:00:00.000Z",
    },
    {
      kind: "dismissal",
      findingKey: "no-tests-in-diff|",
      reason: "second",
      actor: "b",
      storedAt: "2026-11-29T02:00:00.000Z",
    },
    { kind: "run", findingKey: "ci-state|" },
  ];
  assert.equal(countDismissals(events).get("no-tests-in-diff|"), 2);
  const attached = attachDismissals(findings, events);
  assert.equal(attached[0].label, "verified");
  assert.deepEqual(attached[0].dismissal, {
    count: 2,
    lastReason: "second",
    lastActor: "b",
    lastAt: "2026-11-29T02:00:00.000Z",
  });
  assert.equal(attached[1].dismissal, null);
  assert.equal(attached[1].label, "failed");
});

const HEAD = "a".repeat(40);
const BASE = "b".repeat(40);
const WORK_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "verification-dismissal-runs-"));
after(() => fs.rmSync(WORK_ROOT, { recursive: true, force: true }));

function makeHarness(overrides = {}) {
  const calls = { completed: [], comments: [], audits: [] };
  const client = {
    async createCheckRun() {
      return { id: 4242, html_url: "https://github.com/o/r/runs/4242" };
    },
    async getFileTextAtRef() {
      return overrides.configText ?? null;
    },
    async listCheckRuns() {
      return [
        { name: "test", status: "completed", conclusion: "success" },
        { name: "SolveLang Verification", status: "in_progress", conclusion: null },
      ];
    },
    async getPullRequest() {
      return { labels: [] };
    },
    async completeCheckRun(owner, repo, id, body) {
      calls.completed.push({ id, ...body });
      return {};
    },
    async upsertReceiptComment(owner, repo, pr, body) {
      calls.comments.push({ pr, body });
      return {};
    },
  };
  const gateResultDoc = overrides.gateResultDoc ?? {
    changedFiles: [{ path: "src/calc.js" }],
    policy: { evaluation: { verdicts: [] } },
  };
  const deps = {
    getToken: async () => "ghs_fake",
    createClient: () => client,
    collectReceiptInput: async () => ({
      pr: { headSha: HEAD },
      prGate: overrides.prGate ?? {
        status: "ran",
        summary: {
          policyPassed: true,
          policyVerdicts: [{ rule: "protected-paths", status: "pass" }],
          integrityVerified: true,
        },
      },
      checkRuns: [{ name: "test", status: "completed", conclusion: "success" }],
    }),
    buildReceipt: () => ({
      grading: { verified: 1, failed: 0, unverified: 0 },
      findings: [
        {
          label: "verified",
          text: "No tests in the diff: 1 changed file(s) have no test evidence.",
        },
      ],
    }),
    renderReceiptMarkdown: () => "# Change Impact Receipt\n",
    runGate: async ({ outDir }) => {
      const { mkdir } = await import("node:fs/promises");
      await mkdir(outDir, { recursive: true });
      await writeFile(path.join(outDir, "result.json"), JSON.stringify(gateResultDoc));
      return { exitCode: 0 };
    },
    fetchTree: async ({ destDir }) => {
      const { mkdir } = await import("node:fs/promises");
      await mkdir(destDir, { recursive: true });
    },
    listChangedFiles: async () => ["src/calc.js"],
    matchGlob: () => false,
    postAudit: async () => ({ ok: true, decision: { id: "dec_1" } }),
    listDismissals: overrides.listDismissals ?? (async () => []),
    workRoot: WORK_ROOT,
    settleTimeoutMs: 1000,
    settlePollMs: 1,
    sleep: async () => {},
    log: () => {},
  };
  return { runner: createVerificationRunner(deps), calls };
}

const event = {
  installationId: 555,
  owner: "octo",
  repo: "demo",
  prNumber: 7,
  headSha: HEAD,
  baseSha: BASE,
};

test("runner: a dismissed finding stays in the receipt with its reason", async () => {
  const { runner, calls } = makeHarness({
    listDismissals: async () => [
      {
        kind: "dismissal",
        findingKey: "no-tests-in-diff|",
        reason: "tests live in the e2e repo",
        actor: "reviewer1",
        storedAt: "2026-11-29T02:00:00.000Z",
      },
    ],
  });
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "success");
  assert.equal(record.dismissedFindings, 1);
  assert.equal(record.findings[0].label, "verified");
  assert.equal(record.findings[0].dismissal.count, 1);
  assert.equal(record.findings[0].dismissal.lastReason, "tests live in the e2e repo");
  assert.match(calls.completed[0].summary, /Dismissed findings/);
  assert.match(calls.completed[0].summary, /tests live in the e2e repo/);
});

test("runner: a dismissal never suppresses blocking evidence", async () => {
  const { runner, calls } = makeHarness({
    configText: JSON.stringify({ version: 1, mode: "enforce" }),
    prGate: {
      status: "ran",
      summary: {
        policyPassed: false,
        policyVerdicts: [{ rule: "protected-paths", status: "fail" }],
        integrityVerified: true,
      },
    },
    listDismissals: async () => [
      {
        kind: "dismissal",
        findingKey: "no-tests-in-diff|",
        reason: "whatever",
        actor: "reviewer1",
        storedAt: "2026-11-29T02:00:00.000Z",
      },
    ],
  });
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "failure");
  assert.equal(calls.completed[0].conclusion, "failure");
});

test("annotations: repeat dismissals lower the level, never the grade", () => {
  const receipt = { findings: [] };
  const gateResult = {
    changedFiles: [{ path: "src/core.js" }],
    policy: {
      evaluation: {
        verdicts: [
          {
            rule: "protected-paths",
            status: "fail",
            detail: "Changed protected path(s): src/core.js.",
          },
        ],
      },
    },
  };
  const once = computeAnnotations({
    receipt,
    gateResult,
    dismissals: new Map([["protected-paths|src/core.js", 1]]),
  });
  assert.equal(once.length, 1);
  assert.equal(once[0].annotation_level, "failure");
  const twice = computeAnnotations({
    receipt,
    gateResult,
    dismissals: new Map([["protected-paths|src/core.js", 2]]),
  });
  assert.equal(twice.length, 1);
  assert.equal(twice[0].annotation_level, "warning");
  assert.match(twice[0].message, /grade is unchanged/);
});
