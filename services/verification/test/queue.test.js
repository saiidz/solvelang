// QA pins for Slice 3 item 1 (merge-queue honesty mode), including
// the plan's acceptance shape: a staged queue whose per-PR receipts
// are green, where the combined tree carries an interaction defect
// — the queue receipt must fail with the interaction as a graded
// finding and say plainly that the combined tree was never verified
// until this run.
import assert from "node:assert/strict";
import fs from "node:fs";
import { writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";

import {
  buildQueueGateRoute,
  composeQueueReceipt,
  parseMergeGroupTrigger,
} from "../src/queue.js";
import { createVerificationRunner } from "../src/runner.js";

const HEAD = "c".repeat(40);
const BASE = "b".repeat(40);
const WORK_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "verification-queue-runs-"));
after(() => fs.rmSync(WORK_ROOT, { recursive: true, force: true }));

test("merge_group trigger parsing", () => {
  const payload = {
    action: "checks_requested",
    merge_group: {
      head_sha: HEAD,
      base_sha: BASE,
      head_ref: `refs/heads/gh-readonly-queue/main/pr-7-${HEAD}`,
    },
    repository: { name: "demo", owner: { login: "octo" } },
    installation: { id: 555 },
  };
  const trigger = parseMergeGroupTrigger(payload);
  assert.equal(trigger.headSha, HEAD);
  assert.equal(trigger.baseSha, BASE);
  assert.deepEqual(trigger.prNumbers, [7]);
  assert.equal(parseMergeGroupTrigger({ ...payload, action: "deleted" }), null);
  assert.equal(parseMergeGroupTrigger({ action: "checks_requested" }), null);
});

test("queue gate route derives from the combined-tree gate result", () => {
  assert.deepEqual(buildQueueGateRoute(null), { status: "failed", summary: null });
  const route = buildQueueGateRoute({
    policy: {
      evaluation: {
        verdicts: [
          { rule: "protected-paths", status: "fail" },
          { rule: "x", status: "pass" },
        ],
      },
    },
  });
  assert.equal(route.status, "ran");
  assert.equal(route.summary.policyPassed, false);
  assert.deepEqual(route.summary.policyVerdicts, [
    { rule: "protected-paths", status: "fail" },
    { rule: "x", status: "pass" },
  ]);
});

test("queue receipt states the honesty position plainly", () => {
  const text = composeQueueReceipt({
    prNumbers: [7],
    perPrReceipts: [{ pr: 7, conclusion: "success" }],
    grading: { verified: 0, failed: 1, unverified: 0 },
    blocked: true,
    reasons: ["PR Gate policy failed: protected-paths."],
    findings: [{ label: "failed", text: "PR Gate policy rule protected-paths: fail." }],
    mode: "enforce",
  });
  assert.match(text, /combined tree was never verified until this run/);
  assert.match(text, /PR #7: latest recorded conclusion — success/);
  assert.match(text, /protected-paths/);
});

function makeQueueHarness(overrides = {}) {
  const calls = { completed: [], audits: [] };
  const client = {
    async createCheckRun() {
      return { id: 9090, html_url: "https://github.com/o/r/runs/9090" };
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
    async completeCheckRun(owner, repo, id, body) {
      calls.completed.push({ id, ...body });
      return {};
    },
  };
  const gateResultDoc = overrides.gateResultDoc ?? {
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
  const deps = {
    getToken: async () => "ghs_fake",
    createClient: () => client,
    collectReceiptInput: async () => {
      throw new Error("queue runs never collect a PR receipt");
    },
    buildReceipt: () => {
      throw new Error("queue runs never build a PR receipt");
    },
    renderReceiptMarkdown: () => "",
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
    listChangedFiles: async () => [],
    listCompareFiles: async () => ["src/core.js", "src/other.js"],
    listRuns:
      overrides.listRuns ??
      (async () => [
        { repo: "octo/demo", pr: 7, conclusion: "success", storedAt: "2026-11-29T01:00:00.000Z" },
        { repo: "octo/demo", pr: 8, conclusion: "success", storedAt: "2026-11-29T01:05:00.000Z" },
      ]),
    matchGlob: () => false,
    postAudit: async (body) => {
      calls.audits.push(body);
      return { ok: true, decision: { id: "dec_q" } };
    },
    workRoot: WORK_ROOT,
    settleTimeoutMs: 1000,
    settlePollMs: 1,
    sleep: async () => {},
    log: () => {},
  };
  return { runner: createVerificationRunner(deps), calls };
}

const queueEvent = {
  installationId: 555,
  owner: "octo",
  repo: "demo",
  headSha: HEAD,
  baseSha: BASE,
  prNumbers: [7, 8],
};

test("ACCEPTANCE: per-PR green, combined tree fails on the interaction", async () => {
  const { runner, calls } = makeQueueHarness({
    configText: JSON.stringify({ version: 1, mode: "enforce" }),
  });
  const record = await runner.runQueueVerification(queueEvent);
  assert.equal(record.conclusion, "failure");
  assert.equal(calls.completed.length, 1);
  assert.equal(calls.completed[0].conclusion, "failure");
  // The interaction is a graded finding from the combined-tree gate.
  const interaction = record.findings.find((f) => f.rule === "protected-paths");
  assert.ok(interaction);
  assert.equal(interaction.label, "failed");
  assert.equal(record.grading.failed, 1);
  // And the receipt says the quiet part plainly.
  assert.match(calls.completed[0].text, /combined tree was never verified until this run/);
  assert.match(calls.completed[0].text, /PR #7: latest recorded conclusion — success/);
  assert.match(calls.completed[0].text, /PR #8: latest recorded conclusion — success/);
  assert.deepEqual(record.mergeGroup.prNumbers, [7, 8]);
  assert.equal(record.auditOk, true);
});

test("queue run: clean combined tree verifies, report-only never blocks", async () => {
  const clean = {
    changedFiles: [{ path: "src/other.js" }],
    policy: { evaluation: { verdicts: [{ rule: "protected-paths", status: "pass" }] } },
  };
  const { runner, calls } = makeQueueHarness({ gateResultDoc: clean });
  const record = await runner.runQueueVerification(queueEvent);
  assert.equal(record.conclusion, "success");
  assert.match(calls.completed[0].text, /The combined tree is verified by this run/);
});

test("queue run: report-only states blocking evidence without blocking", async () => {
  const { runner, calls } = makeQueueHarness();
  const record = await runner.runQueueVerification(queueEvent);
  assert.equal(record.mode, "report-only");
  assert.equal(record.conclusion, "success");
  assert.equal(record.blockedReasons.length, 1);
  assert.match(calls.completed[0].text, /Blocking evidence:/);
});
