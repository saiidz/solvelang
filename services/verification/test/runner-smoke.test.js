// Runtime smoke pins (Verification Slice 4, item 3): the opt-in
// smoke run through the full runner pipeline with fakes, plus the
// real createSmokeRunner factory against real shell commands.
//
// Pipeline assertions: smoke never runs unless the BASE-sha config
// opts in; its evidence rides in the receipt input; a failed run is
// blocking evidence (enforce concludes failure); the audit record
// and the check summary carry the billed smoke entry.
import assert from "node:assert/strict";
import fs from "node:fs";
import { writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";

import { createSmokeRunner, createVerificationRunner } from "../src/runner.js";

const WORK_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "verification-smoke-runs-"));
after(() => fs.rmSync(WORK_ROOT, { recursive: true, force: true }));

const HEAD = "a".repeat(40);
const BASE = "b".repeat(40);

const SMOKE_CONFIG = (extra = {}) =>
  JSON.stringify({
    version: 1,
    mode: "enforce",
    runtimeSmoke: { enabled: true, command: "npm run smoke", ...extra },
  });

function makeHarness(overrides = {}) {
  const calls = { completed: [], comments: [], audits: [], smokeRuns: [], receiptInputs: [] };
  const client = {
    async createCheckRun() {
      return { id: 4242, html_url: "https://github.com/o/r/runs/4242" };
    },
    async getFileTextAtRef() {
      return overrides.configText ?? null;
    },
    async listCheckRuns() {
      return [{ name: "test", status: "completed", conclusion: "success" }];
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
  const input = {
    pr: { headSha: HEAD },
    prGate: {
      status: "ran",
      summary: {
        policyPassed: true,
        policyVerdicts: [{ rule: "protected-paths", status: "pass" }],
        integrityVerified: true,
      },
    },
    checkRuns: [{ name: "test", status: "completed", conclusion: "success" }],
  };
  const deps = {
    getToken: async () => "ghs_fake",
    createClient: () => client,
    collectReceiptInput: async () => input,
    buildReceipt: (receiptInput) => {
      calls.receiptInputs.push(receiptInput);
      return { grading: { verified: 4, failed: 0, unverified: 1 }, findings: [] };
    },
    renderReceiptMarkdown: () => "# Change Impact Receipt\n",
    runGate: async ({ outDir }) => {
      const { mkdir } = await import("node:fs/promises");
      await mkdir(outDir, { recursive: true });
      await writeFile(
        path.join(outDir, "result.json"),
        JSON.stringify({ changedFiles: [{ path: "src/calc.js" }], policy: { evaluation: { verdicts: [] } } })
      );
      return { exitCode: 0 };
    },
    runSmoke:
      overrides.runSmoke ??
      (async (args) => {
        calls.smokeRuns.push(args);
        return overrides.smokeResult ?? { exitCode: 0, timedOut: false, durationMs: 25, output: "smoke ok" };
      }),
    fetchTree: async ({ destDir }) => {
      const { mkdir } = await import("node:fs/promises");
      await mkdir(destDir, { recursive: true });
    },
    listChangedFiles: async () => ["src/calc.js"],
    matchGlob: () => false,
    postAudit: async (body) => {
      calls.audits.push(body);
      return { ok: true, decision: { id: "dec_1" } };
    },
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

test("smoke off by default: no run, no record entry, no audit entry", async () => {
  const { runner, calls } = makeHarness();
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "success");
  assert.equal(calls.smokeRuns.length, 0);
  assert.equal(record.smoke, null);
  assert.equal(calls.audits[0].smoke, undefined);
  assert.equal(calls.receiptInputs[0].runtimeSmoke, undefined);
});

test("smoke passes with its assertion observed: evidence in receipt, audit and summary", async () => {
  const { runner, calls } = makeHarness({
    configText: SMOKE_CONFIG({ assertContains: "smoke ok" }),
    smokeResult: { exitCode: 0, timedOut: false, durationMs: 40, output: "boot log\nsmoke ok\n" },
  });
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "success");
  assert.equal(calls.smokeRuns.length, 1);
  assert.equal(calls.smokeRuns[0].command, "npm run smoke");
  assert.equal(record.smoke.status, "passed");
  assert.equal(record.smoke.billed, true);
  const evidence = calls.receiptInputs[0].runtimeSmoke;
  assert.equal(evidence.exitCode, 0);
  assert.deepEqual(evidence.assertion, { marker: "smoke ok", observed: true });
  assert.equal(calls.audits[0].smoke.status, "passed");
  assert.equal(calls.audits[0].smoke.billed, true);
  assert.match(calls.completed[0].summary, /Runtime smoke \(opt-in, billed as verification usage\): passed/);
});

test("smoke breaks (non-zero exit): failed evidence blocks in enforce mode", async () => {
  const { runner, calls } = makeHarness({
    configText: SMOKE_CONFIG(),
    smokeResult: { exitCode: 3, timedOut: false, durationMs: 15, output: "Error: cannot start" },
  });
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "failure");
  assert.equal(record.smoke.status, "failed");
  assert.ok(record.blockedReasons.some((reason) => reason.includes("Runtime smoke failed")));
  assert.equal(calls.completed[0].conclusion, "failure");
  assert.equal(calls.audits[0].smoke.status, "failed");
  assert.equal(calls.audits[0].smoke.exitCode, 3);
});

test("smoke exits 0 but the assertion marker is missing: failed evidence", async () => {
  const { runner, calls } = makeHarness({
    configText: SMOKE_CONFIG({ assertContains: "ready" }),
    smokeResult: { exitCode: 0, timedOut: false, durationMs: 15, output: "boot log only" },
  });
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "failure");
  assert.equal(record.smoke.status, "failed");
  assert.deepEqual(calls.receiptInputs[0].runtimeSmoke.assertion, { marker: "ready", observed: false });
});

test("smoke times out: failed evidence", async () => {
  const { runner } = makeHarness({
    configText: SMOKE_CONFIG(),
    smokeResult: { exitCode: null, timedOut: true, durationMs: 120_000, output: "" },
  });
  const record = await runner.runVerification(event);
  assert.equal(record.conclusion, "failure");
  assert.equal(record.smoke.status, "failed");
  assert.equal(record.smoke.timedOut, true);
});

// --- The real factory -------------------------------------------------

const SMOKE_SHELL_SKIP =
  process.platform === "win32"
    ? "Runtime smoke shell (sh -c) is a Linux-container deployment feature"
    : false;

test("createSmokeRunner: a healthy command passes with its output", { skip: SMOKE_SHELL_SKIP }, async () => {
  const runSmoke = createSmokeRunner();
  const result = await runSmoke({
    root: "/tmp",
    command: "node -e \"console.log('ready')\"",
    timeoutMs: 30_000,
  });
  assert.equal(result.exitCode, 0);
  assert.equal(result.timedOut, false);
  assert.match(result.output, /ready/);
});

test("createSmokeRunner: a startup-breaking command reports its exit code", { skip: SMOKE_SHELL_SKIP }, async () => {
  const runSmoke = createSmokeRunner();
  const result = await runSmoke({
    root: "/tmp",
    command: "node -e \"process.exit(3)\"",
    timeoutMs: 30_000,
  });
  assert.equal(result.exitCode, 3);
  assert.equal(result.timedOut, false);
});

test("createSmokeRunner: the child environment is scrubbed of service credentials", { skip: SMOKE_SHELL_SKIP }, async () => {
  process.env.VERIFICATION_MGOV_ADMIN_TOKEN = "must-not-leak";
  try {
    const runSmoke = createSmokeRunner();
    const result = await runSmoke({
      root: "/tmp",
      command: "node -e \"console.log(process.env.VERIFICATION_MGOV_ADMIN_TOKEN ?? 'ABSENT')\"",
      timeoutMs: 30_000,
    });
    assert.match(result.output, /ABSENT/);
    assert.doesNotMatch(result.output, /must-not-leak/);
  } finally {
    delete process.env.VERIFICATION_MGOV_ADMIN_TOKEN;
  }
});

test("createSmokeRunner: a hanging command is stopped at the timeout", { skip: SMOKE_SHELL_SKIP }, async () => {
  const runSmoke = createSmokeRunner();
  const result = await runSmoke({
    root: "/tmp",
    command: "node -e \"setTimeout(() => {}, 30000)\"",
    timeoutMs: 1_000,
  });
  assert.equal(result.timedOut, true);
  assert.ok(result.durationMs < 15_000, `timeout should bound the run, took ${result.durationMs}ms`);
});
