import { test } from "node:test";
import assert from "node:assert/strict";
import {
  billedMinutes, solvelangCost, classifyJob, jobSeconds,
  summarize, formatReport, parseArgs,
} from "./index.mjs";

test("GitHub rounds every job up to a whole minute", () => {
  assert.equal(billedMinutes(1), 1);
  assert.equal(billedMinutes(59), 1);
  assert.equal(billedMinutes(60), 1);
  assert.equal(billedMinutes(61), 2);
  assert.equal(billedMinutes(600), 10);
});

test("SolveLang bills per second with a 10s minimum", () => {
  assert.equal(solvelangCost(3), (10 / 60) * 0.004);
  assert.equal(solvelangCost(10), (10 / 60) * 0.004);
  assert.equal(solvelangCost(60), 0.004);
  assert.equal(solvelangCost(90), 0.006);
});

test("OS classification from labels, exclusions named", () => {
  assert.deepEqual(classifyJob(["ubuntu-latest"]), { os: "linux" });
  assert.deepEqual(classifyJob(["windows-2022"]), { os: "windows" });
  assert.deepEqual(classifyJob(["macos-14"]), { os: "macos" });
  assert.equal(classifyJob(["self-hosted", "linux"]).excluded, "self-hosted");
  assert.match(classifyJob(["ubuntu-latest-4-cores"]).excluded, /larger/);
  assert.match(classifyJob(["ubuntu-24.04-arm"]).excluded, /larger/);
  assert.equal(classifyJob(["custom-label"]).excluded, "unknown-runner");
  assert.deepEqual(classifyJob([], "macos-runner-1"), { os: "macos" });
});

test("jobSeconds only for completed jobs with both timestamps", () => {
  const base = { status: "completed", started_at: "2026-12-24T00:00:00Z", completed_at: "2026-12-24T00:01:30Z" };
  assert.equal(jobSeconds(base), 90);
  assert.equal(jobSeconds({ ...base, status: "in_progress" }), null);
  assert.equal(jobSeconds({ ...base, completed_at: null }), null);
});

test("summarize: OS rates, waste, savings, excluded counted", () => {
  const s = summarize([
    { seconds: 30, os: "linux" },     // billed 1 min × $0.006
    { seconds: 61, os: "windows" },   // billed 2 min × $0.010
    { seconds: 60, os: "macos" },     // billed 1 min × $0.062
    { seconds: 120, excluded: "self-hosted" },
  ]);
  assert.equal(s.jobs, 3);
  assert.equal(s.billedMinutes, 4);
  assert.ok(Math.abs(s.githubCost - (0.006 + 0.02 + 0.062)) < 1e-12);
  assert.ok(Math.abs(s.actualMinutes - 151 / 60) < 1e-12);
  assert.ok(Math.abs(s.roundingWastePct - ((4 - 151 / 60) / 4) * 100) < 1e-9);
  assert.ok(Math.abs(s.solvelangCost - ((30 + 61 + 60) / 60) * 0.004) < 1e-12);
  assert.ok(Math.abs(s.savings - (s.githubCost - s.solvelangCost)) < 1e-12);
  assert.deepEqual(s.excluded, { "self-hosted": 1 });
});

test("markdown output is a table with savings and free-minutes line", () => {
  const report = {
    repo: "acme/app", days: 30, runsScanned: 12, truncated: false,
    summary: summarize([{ seconds: 45, os: "linux" }]),
  };
  const md = formatReport(report, { markdown: true });
  assert.match(md, /\| Metric \| Value \|/);
  assert.match(md, /acme\/app/);
  assert.match(md, /300 free minutes/);
  assert.match(md, /solve-lang\.com/);
  const plain = formatReport(report);
  assert.match(plain, /Rounding waste:/);
  assert.match(plain, /Savings:/);
});

test("parseArgs: positional repo, flags, defaults", () => {
  assert.deepEqual(parseArgs(["acme/app"]),
    { repo: "acme/app", days: 30, markdown: false, json: false, help: false });
  const o = parseArgs(["--repo", "acme/app", "--days", "7", "--markdown"]);
  assert.equal(o.repo, "acme/app"); assert.equal(o.days, 7); assert.equal(o.markdown, true);
  assert.throws(() => parseArgs(["--nope"]));
});
