import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  billedMinutes, solvelangCost, classifyJob, jobSeconds,
  summarize, formatReport, parseArgs, isMainModule,
  isValidRepoSlug, ghGet, main, CLI_VERSION,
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
  assert.match(classifyJob(["windows-latest-8-core"]).excluded, /larger/);
  assert.match(classifyJob(["ubuntu-24.04-large"]).excluded, /larger/);
  assert.match(classifyJob(["ubuntu-slim"]).excluded, /larger/);
  assert.match(classifyJob(["ubuntu-24.04-arm"]).excluded, /larger/);
  assert.equal(classifyJob(["custom-label"]).excluded, "unknown-runner");
  assert.deepEqual(classifyJob([], "macos-runner-1"), { os: "macos" });
});

test("jobSeconds excludes skipped, zero-duration, and incomplete jobs", () => {
  const base = { status: "completed", conclusion: "success", started_at: "2026-12-24T00:00:00Z", completed_at: "2026-12-24T00:01:30Z" };
  assert.equal(jobSeconds(base), 90);
  assert.equal(jobSeconds({ ...base, conclusion: "skipped" }), null);
  assert.equal(jobSeconds({ ...base, completed_at: "2026-12-24T00:00:00Z" }), null);
  assert.equal(jobSeconds({ ...base, status: "in_progress" }), null);
  assert.equal(jobSeconds({ ...base, completed_at: null }), null);
});

test("summarize: Linux priced on SolveLang; Windows/macOS stay GitHub-only", () => {
  const s = summarize([
    { seconds: 30, os: "linux" },     // billed 1 min × $0.006 vs SolveLang 30s × $0.004/min = $0.002
    { seconds: 61, os: "windows" },   // billed 2 min × $0.010 (not priced on SolveLang)
    { seconds: 60, os: "macos" },     // billed 1 min × $0.062 (not priced on SolveLang)
    { seconds: 120, excluded: "self-hosted" },
    { seconds: 0, excluded: "skipped" },
  ]);
  assert.equal(s.jobs, 3);
  assert.equal(s.billedMinutes, 4);
  assert.ok(Math.abs(s.githubCost - (0.006 + 0.02 + 0.062)) < 1e-12);
  assert.ok(Math.abs(s.linuxGithubCost - 0.006) < 1e-12);
  assert.ok(Math.abs((s.linuxGithubCost - s.solvelangCost) - s.savings) < 1e-12);
  assert.equal(s.linux.jobs, 1);
  assert.equal(s.linux.billedMinutes, 1);
  assert.ok(Math.abs(s.linux.githubCost - 0.006) < 1e-12);
  assert.ok(Math.abs(s.solvelangCost - (30 / 60) * 0.004) < 1e-12);
  assert.ok(Math.abs(s.savings - (0.006 - (30 / 60) * 0.004)) < 1e-12);
  assert.equal(s.nonLinux.jobs, 2);
  assert.ok(Math.abs(s.nonLinux.githubCost - (0.02 + 0.062)) < 1e-12);
  assert.deepEqual(s.excluded, { "self-hosted": 1, skipped: 1 });
});

test("markdown and plain output separate non-Linux jobs and use canonical URL", () => {
  const report = {
    repo: "acme/app", days: 30, runsScanned: 12, truncated: false,
    summary: summarize([
      { seconds: 45, os: "linux" },
      { seconds: 90, os: "macos" },
    ]),
  };
  const md = formatReport(report, { markdown: true });
  assert.match(md, /\| Metric \| Value \|/);
  assert.match(md, /acme\/app/);
  assert.match(md, /300 free Standard minutes/);
  assert.match(md, /https:\/\/www\.solve-lang\.com\/pricing\//);
  assert.match(md, /SolveLang is Linux-only today/);
  const plain = formatReport(report);
  assert.match(plain, /Linux rounding waste:/);
  assert.match(plain, /Linux savings:/);
  assert.match(plain, /Non-Linux GitHub jobs/);
});

test("parseArgs, --version, repo traversal rejection, and --days bounds", async () => {
  assert.deepEqual(parseArgs(["acme/app"]),
    { repo: "acme/app", days: 30, markdown: false, json: false, help: false, version: false });
  const o = parseArgs(["--repo", "acme/app", "--days", "7", "--markdown"]);
  assert.equal(o.repo, "acme/app"); assert.equal(o.days, 7); assert.equal(o.markdown, true);
  assert.equal(parseArgs(["--version"]).version, true);
  assert.throws(() => parseArgs(["--nope"]));

  assert.equal(isValidRepoSlug("acme/app"), true);
  assert.equal(isValidRepoSlug("../secret"), false);
  assert.equal(isValidRepoSlug("acme/.."), false);
  assert.equal(isValidRepoSlug("./app"), false);

  assert.equal(await main(["--version"]), 0);
  assert.equal(await main(["../secret"]), 2);
  assert.equal(await main(["acme/app", "--days", "1e9"]), 2);
});

test("ghGet reports secondary rate-limit 403 Retry-After distinctly from missing access", async () => {
  const fakeFetch = async (_url, init) => {
    assert.ok(init.signal, "fetch must carry an AbortSignal timeout");
    return new Response("{}", {
      status: 403,
      headers: { "retry-after": "60", "x-ratelimit-remaining": "42" },
    });
  };
  await assert.rejects(
    () => ghGet("/repos/acme/app/actions/runs", null, 1, fakeFetch),
    /secondary rate limit reached\. Retry after 60s/,
  );
});

test("entry guard: runs when invoked through a symlink (npx bin shim)", () => {
  const entry = fileURLToPath(new URL("./index.mjs", import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), "ci-check-bin-"));
  const link = join(dir, "ci-check");
  symlinkSync(entry, link);
  assert.equal(isMainModule(link, new URL("./index.mjs", import.meta.url).href), true);
  assert.equal(isMainModule(entry, new URL("./index.mjs", import.meta.url).href), true);
  assert.equal(isMainModule(join(dir, "nope.mjs"), new URL("./index.mjs", import.meta.url).href), false);
  assert.equal(isMainModule(undefined), false);
  const out = execFileSync(process.execPath, [link, "--help"], { encoding: "utf8" });
  assert.match(out, /Usage:/);
  const ver = execFileSync(process.execPath, [link, "--version"], { encoding: "utf8" }).trim();
  assert.equal(ver, CLI_VERSION);
});
