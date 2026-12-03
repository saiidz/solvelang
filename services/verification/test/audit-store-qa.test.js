// QA pins for the runner's audit dual-write (Slice 3, Leg 1):
// onAudit receives the stored record on every path — success runs
// carry findings + the MGOV decision id; a failed MGOV post still
// stores the record with auditOk false; the error path stores with
// findings null.
import assert from "node:assert/strict";
import fs from "node:fs";
import { writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";

import { createVerificationRunner } from "../src/runner.js";

const WORK_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "verification-audit-qa-"));
after(() => fs.rmSync(WORK_ROOT, { recursive: true, force: true }));

const HEAD = "a".repeat(40);
const BASE = "b".repeat(40);

function makeHarness(overrides = {}) {
  const stored = [];
  const client = {
    async createCheckRun() {
      return { id: 4242, html_url: "https://github.com/o/r/runs/4242" };
    },
    async getFileTextAtRef() {
      return null;
    },
    async listCheckRuns() {
      return [{ name: "test", status: "completed", conclusion: "success" }];
    },
    async getPullRequest() {
      return { labels: [] };
    },
    async completeCheckRun() {
      return {};
    },
    async upsertReceiptComment() {
      return {};
    },
  };
  const gateResultDoc = {
    changedFiles: [{ path: "src/calc.js" }],
    policy: {
      evaluation: {
        verdicts: [
          { rule: "protected-paths", status: "fail", detail: "Changed protected path(s): src/calc.js." },
        ],
      },
    },
  };
  const deps = {
    getToken: overrides.getToken ?? (async () => "ghs_fake"),
    createClient: () => client,
    collectReceiptInput: async () => ({
      pr: { headSha: HEAD },
      prGate: {
        status: "ran",
        summary: { policyPassed: true, policyVerdicts: [], integrityVerified: true },
      },
      checkRuns: [{ name: "test", status: "completed", conclusion: "success" }],
    }),
    buildReceipt: () => ({
      grading: { verified: 1, failed: 0, unverified: 0 },
      findings: [
        { label: "verified", text: "No tests in the diff: none of the 1 changed file(s) is a test file.", provenance: "p" },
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
    postAudit: overrides.postAudit ?? (async () => ({ ok: true, decision: { id: "dec_99" } })),
    onAudit: async (record) => {
      stored.push(record);
    },
    workRoot: WORK_ROOT,
    settleTimeoutMs: 1000,
    settlePollMs: 1,
    sleep: async () => {},
    log: () => {},
  };
  return { runner: createVerificationRunner(deps), stored };
}

const event = { installationId: 555, owner: "octo", repo: "demo", prNumber: 7, headSha: HEAD, baseSha: BASE };

test("success run: onAudit record carries findings, decisionId and auditOk true", async () => {
  const { runner, stored } = makeHarness();
  const record = await runner.runVerification(event);
  assert.equal(record.auditOk, true);
  assert.equal(record.decisionId, "dec_99");
  assert.deepEqual(record.decision, { id: "dec_99" });
  assert.equal(stored.length, 1);
  assert.equal(stored[0].decisionId, "dec_99");
  assert.equal(stored[0].auditOk, true);
  assert.ok(Array.isArray(stored[0].findings));
  const rules = stored[0].findings.map((finding) => `${finding.source}:${finding.rule}`);
  assert.ok(rules.includes("receipt:no-tests-in-diff"));
  assert.ok(rules.includes("policy:protected-paths"));
  const policy = stored[0].findings.find((finding) => finding.source === "policy");
  assert.equal(policy.path, "src/calc.js");
});

test("postAudit failure: record still stored, auditOk false, decisionId null", async () => {
  const { runner, stored } = makeHarness({
    postAudit: async () => {
      throw new Error("mgov_down");
    },
  });
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "success");
  assert.equal(record.auditOk, false);
  assert.equal(record.decisionId, null);
  assert.equal(record.decision, null);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].auditOk, false);
  assert.ok(Array.isArray(stored[0].findings));
});

test("error path: record stored with findings null", async () => {
  const { runner, stored } = makeHarness({
    getToken: async () => {
      throw new Error("mint_failed");
    },
  });
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "error");
  assert.equal(stored.length, 1);
  assert.equal(stored[0].findings, null);
  assert.equal(stored[0].conclusion, "error");
});
