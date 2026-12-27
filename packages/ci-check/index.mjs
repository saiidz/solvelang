#!/usr/bin/env node
// solvelang-ci-check — read-only GitHub Actions cost check.
//
// Runs entirely on your machine. The only network calls are GET requests to
// api.github.com. Nothing is sent to SolveLang servers. Your token (if any)
// is read from GITHUB_TOKEN / GH_TOKEN or `gh auth token` and is never printed.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

// GitHub-hosted standard runner rates, USD per billed minute (2026 rates,
// checked 2026-12-24 against GitHub's Actions billing docs). GitHub rounds
// every job UP to the next whole minute.
export const GITHUB_RATES_USD_PER_MIN = { linux: 0.006, windows: 0.01, macos: 0.062 };
// SolveLang: per-second billing, 10-second minimum per job.
export const SOLVELANG_USD_PER_MIN = 0.004;
export const SOLVELANG_MIN_SECONDS = 10;
export const MAX_RUNS = 1000;
export const MAX_DAYS = 3650;
export const CLI_VERSION = "0.1.1";
const API = "https://api.github.com";

// ---------- pure math (exported for tests) ----------

/** Classify a job's runner from its labels / runner name.
 *  Returns { os: 'linux'|'windows'|'macos' } or { excluded: '<reason>' }. */
export function classifyJob(labels = [], runnerName = "") {
  const ls = labels.map((l) => String(l).toLowerCase());
  const name = String(runnerName || "").toLowerCase();
  if (ls.includes("self-hosted")) return { excluded: "self-hosted" };
  // Larger / slim / ARM / GPU runners bill at different rates — don't guess.
  if (ls.some((l) => /-\d+-cores?|-large|xlarge|ubuntu-slim|-arm|gpu/.test(l)))
    return { excluded: "larger-or-arm-runner (rate not estimated)" };
  const hay = [...ls, name].join(" ");
  if (/macos|mac-/.test(hay)) return { os: "macos" };
  if (/windows|win-/.test(hay)) return { os: "windows" };
  if (/ubuntu|linux/.test(hay)) return { os: "linux" };
  return { excluded: "unknown-runner" };
}

/** Actual run seconds for a completed job that ran, or null if skipped/unmeasurable. */
export function jobSeconds(job) {
  if (!job || job.status !== "completed" || job.conclusion === "skipped") return null;
  if (!job.started_at || !job.completed_at) return null;
  const sec = (Date.parse(job.completed_at) - Date.parse(job.started_at)) / 1000;
  return Number.isFinite(sec) && sec > 0 ? sec : null;
}

/** GitHub billed minutes for one job: rounded up to the next whole minute. */
export function billedMinutes(seconds) {
  return seconds <= 0 ? 0 : Math.ceil(seconds / 60);
}

/** SolveLang cost for one Linux job: per-second, 10s minimum. */
export function solvelangCost(seconds) {
  return (Math.max(seconds, SOLVELANG_MIN_SECONDS) / 60) * SOLVELANG_USD_PER_MIN;
}

/** Summarize normalized entries: [{ seconds, os|null, excluded? }].
 *  SolveLang runners are Linux-only today, so SolveLang pricing and savings
 *  are computed on Linux jobs only; Windows/macOS jobs are reported at GitHub
 *  rates without a SolveLang comparison. */
export function summarize(entries) {
  const linux = {
    jobs: 0, actualSeconds: 0, billedMinutes: 0,
    githubCost: 0, solvelangCost: 0,
  };
  const nonLinux = {
    jobs: 0, actualSeconds: 0, billedMinutes: 0, githubCost: 0,
  };
  const excluded = {};
  for (const e of entries) {
    if (!e.os) {
      const k = e.excluded || "unknown-runner";
      excluded[k] = (excluded[k] || 0) + 1;
      continue;
    }
    const bm = billedMinutes(e.seconds);
    const ghCost = bm * GITHUB_RATES_USD_PER_MIN[e.os];
    if (e.os === "linux") {
      linux.jobs += 1;
      linux.actualSeconds += e.seconds;
      linux.billedMinutes += bm;
      linux.githubCost += ghCost;
      linux.solvelangCost += solvelangCost(e.seconds);
    } else {
      nonLinux.jobs += 1;
      nonLinux.actualSeconds += e.seconds;
      nonLinux.billedMinutes += bm;
      nonLinux.githubCost += ghCost;
    }
  }
  linux.actualMinutes = linux.actualSeconds / 60;
  linux.roundingWastePct = linux.billedMinutes > 0
    ? ((linux.billedMinutes - linux.actualMinutes) / linux.billedMinutes) * 100 : 0;
  linux.savings = linux.githubCost - linux.solvelangCost;
  linux.savingsPct = linux.githubCost > 0 ? (linux.savings / linux.githubCost) * 100 : 0;

  nonLinux.actualMinutes = nonLinux.actualSeconds / 60;

  const jobs = linux.jobs + nonLinux.jobs;
  const actualSeconds = linux.actualSeconds + nonLinux.actualSeconds;
  const actualMinutes = actualSeconds / 60;
  const totalBilledMinutes = linux.billedMinutes + nonLinux.billedMinutes;
  const githubCost = linux.githubCost + nonLinux.githubCost;
  const roundingWastePct = totalBilledMinutes > 0
    ? ((totalBilledMinutes - actualMinutes) / totalBilledMinutes) * 100 : 0;

  return {
    jobs,
    actualSeconds,
    actualMinutes,
    billedMinutes: totalBilledMinutes,
    roundingWastePct,
    githubCost,
    linuxGithubCost: linux.githubCost,
    solvelangCost: linux.solvelangCost,
    savings: linux.savings,
    savingsPct: linux.savingsPct,
    linux,
    nonLinux,
    excluded,
  };
}

const fmt = (n, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const money = (n) => `$${fmt(n)}`;

export function formatReport(report, { markdown = false } = {}) {
  const s = report.summary;
  const l = s.linux;
  const nl = s.nonLinux;
  const excludedTotal = Object.values(s.excluded).reduce((a, b) => a + b, 0);
  const excludedLine = excludedTotal
    ? `Excluded (not estimated): ${Object.entries(s.excluded).map(([k, v]) => `${v} ${k}`).join(", ")}`
    : "Excluded (not estimated): none";
  const nonLinuxNote = nl.jobs > 0
    ? `Non-Linux GitHub jobs (Windows/macOS — SolveLang is Linux-only today): ${nl.jobs} jobs, ${fmt(nl.billedMinutes, 0)} billed min, ${money(nl.githubCost)} GitHub list cost (not priced on SolveLang).`
    : null;
  const trunc = report.truncated
    ? ` Note: capped at ${MAX_RUNS} runs — older runs in the window were not counted.`
    : "";
  const free = "SolveLang includes 300 free Standard minutes on first GitHub connect: https://www.solve-lang.com/pricing/";
  const linuxSavingsCell = l.jobs > 0
    ? `${money(l.savings)} (${fmt(l.savingsPct, 1)}%)`
    : "n/a (no Linux jobs in sample)";
  if (markdown) {
    return [
      `## CI cost check — ${report.repo} (last ${report.days} days)`,
      "",
      "| Metric | Value |",
      "| --- | ---: |",
      `| Workflow runs scanned | ${report.runsScanned} |`,
      `| Completed Linux jobs estimated | ${l.jobs} |`,
      `| Linux actual run time | ${fmt(l.actualMinutes)} min |`,
      `| Linux GitHub billed time (per-job minute rounding) | ${fmt(l.billedMinutes, 0)} min |`,
      `| Linux rounding waste (share of billed minutes never run) | ${fmt(l.roundingWastePct, 1)}% |`,
      `| GitHub Linux cost ($0.006/min list rate) | ${money(l.githubCost)} |`,
      `| SolveLang Standard cost ($0.004/min, per-second, 10s min/job) | ${money(l.solvelangCost)} |`,
      `| Linux savings | ${linuxSavingsCell} |`,
      "",
      ...(nonLinuxNote ? [nonLinuxNote, ""] : []),
      `${excludedLine}.${trunc}`,
      "",
      free,
      ...(report.version ? [`Generated by solvelang-ci-check ${report.version} \u2014 read-only; only calls api.github.com.`, ""] : []),
      "",
    ].join("\n");
  }
  return [
    `CI cost check — ${report.repo} (last ${report.days} days)`,
    `  Workflow runs scanned:        ${report.runsScanned}${report.truncated ? ` (capped at ${MAX_RUNS}; older runs in window not counted)` : ""}`,
    `  Completed Linux jobs:         ${l.jobs}`,
    `  Linux actual run time:        ${fmt(l.actualMinutes)} min`,
    `  Linux GitHub billed time:     ${fmt(l.billedMinutes, 0)} min  (each job rounded up to a whole minute)`,
    `  Linux rounding waste:         ${fmt(l.roundingWastePct, 1)}% of billed minutes never ran`,
    `  GitHub Linux cost:            ${money(l.githubCost)}  (standard 2-core Linux list rate: $0.006/min)`,
    `  SolveLang Standard cost:      ${money(l.solvelangCost)}  (per-second at $0.004/min, 10s minimum per job)`,
    `  Linux savings:                ${linuxSavingsCell}`,
    ...(nonLinuxNote ? [`  ${nonLinuxNote}`] : []),
    `  ${excludedLine}`,
    `  ${free}`,
    ...(report.version ? [`  Generated by solvelang-ci-check ${report.version} \u2014 read-only; only calls api.github.com.`] : []),
    "",
  ].join("\n");
}

// ---------- GitHub API (read-only GETs, api.github.com only) ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RETRYABLE_STATUS = new Set([502, 503, 504]);

function findToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  try {
    const t = execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return t || null;
  } catch { return null; }
}

export async function ghGet(path, token, attempts = 3, fetchImpl = fetch) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const res = await fetchImpl(`${API}${path}`, {
      signal: AbortSignal.timeout(15_000),
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "solvelang-ci-check",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (res.status === 404)
      throw new Error("Repository not found, or it is private and your token has no access to it.");
    if (res.status === 403 || res.status === 429) {
      const remaining = res.headers.get("x-ratelimit-remaining");
      const reset = res.headers.get("x-ratelimit-reset");
      const retryAfter = res.headers.get("retry-after");
      if (retryAfter) {
        throw new Error(`GitHub API secondary rate limit reached. Retry after ${retryAfter}s.`);
      }
      if (remaining === "0" || res.status === 429) {
        const when = reset ? new Date(Number(reset) * 1000).toLocaleString() : "unknown";
        throw new Error(`GitHub API rate limit reached. Resets at ${when}. Set GITHUB_TOKEN (or run \`gh auth login\`) for a higher limit.`);
      }
      throw new Error("GitHub API returned 403 (forbidden). Your token may lack access to this repository.");
    }
    if (RETRYABLE_STATUS.has(res.status) && attempt < attempts) {
      await sleep(attempt * 400);
      continue;
    }
    if (!res.ok) throw new Error(`GitHub API error: HTTP ${res.status} on ${path.split("?")[0]}`);
    return res.json();
  }
}

async function fetchRuns(repo, days, token) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const runs = [];
  let truncated = false;
  for (let page = 1; ; page++) {
    const data = await ghGet(
      `/repos/${repo}/actions/runs?per_page=100&page=${page}&created=${encodeURIComponent(`>=${since}`)}`, token);
    const batch = data.workflow_runs || [];
    runs.push(...batch);
    if (runs.length >= MAX_RUNS) { truncated = (data.total_count || 0) > MAX_RUNS; runs.length = MAX_RUNS; break; }
    if (batch.length < 100) break;
  }
  return { runs, truncated };
}

async function fetchJobs(repo, runId, token) {
  const jobs = [];
  for (let page = 1; ; page++) {
    const data = await ghGet(`/repos/${repo}/actions/runs/${runId}/jobs?per_page=100&page=${page}`, token);
    const batch = data.jobs || [];
    jobs.push(...batch);
    if (batch.length < 100) break;
  }
  return jobs;
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx]); }
  }));
  return out;
}

// ---------- CLI ----------

export function isValidRepoSlug(repo) {
  if (typeof repo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return false;
  const [owner, name] = repo.split("/");
  return owner !== "." && owner !== ".." && name !== "." && name !== "..";
}

export function parseArgs(argv) {
  const opts = { repo: null, days: 30, markdown: false, json: false, help: false, version: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--version" || a === "-v") opts.version = true;
    else if (a === "--markdown") opts.markdown = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--repo") opts.repo = argv[++i];
    else if (a.startsWith("--repo=")) opts.repo = a.slice(7);
    else if (a === "--days") opts.days = Number(argv[++i]);
    else if (a.startsWith("--days=")) opts.days = Number(a.slice(7));
    else if (!a.startsWith("-") && !opts.repo) opts.repo = a;
    else throw new Error(`Unknown argument: ${a} (try --help)`);
  }
  return opts;
}

const HELP = `Usage: solvelang-ci-check <owner/repo> [--days 30] [--markdown] [--json]
       (or \`npx solvelang-ci-check <owner/repo>\`)

Read-only: compares what your GitHub Actions Linux jobs cost under GitHub's
per-job minute rounding ($0.006/min) vs SolveLang Standard per-second billing
($0.004/min, 10s minimum per job). Windows/macOS jobs are reported at GitHub
rates without a SolveLang comparison (SolveLang is Linux-only today).
Runs locally; only calls api.github.com.

Options:
  --repo <owner/repo>  Repository (or pass it as the first argument)
  --days <n>           Look back this many days (default 30, max ${MAX_DAYS})
  --markdown           Print a Markdown table (paste into a PR or README)
  --json               Print JSON
  --version            Print CLI version
  --help               This help

Auth: uses GITHUB_TOKEN / GH_TOKEN, else \`gh auth token\`. Public repos
work without a token (lower GitHub rate limit). The token is never printed
and nothing is sent to SolveLang servers.
300 free Standard minutes on first GitHub connect: https://www.solve-lang.com/pricing/
`;

export async function main(argv = process.argv.slice(2)) {
  let opts;
  try { opts = parseArgs(argv); } catch (e) { console.error(e.message); return 2; }
  if (opts.version) { console.log(CLI_VERSION); return 0; }
  if (opts.help || !opts.repo) { console.log(HELP); return opts.help ? 0 : 2; }
  if (!isValidRepoSlug(opts.repo)) {
    console.error(`Expected owner/repo, got: ${opts.repo}`); return 2;
  }
  if (!Number.isFinite(opts.days) || opts.days <= 0 || opts.days > MAX_DAYS) {
    console.error(`--days must be between 1 and ${MAX_DAYS}`); return 2;
  }
  const token = findToken();
  if (!token)
    console.error("Note: no GitHub token found (GITHUB_TOKEN / gh auth). Continuing unauthenticated — public repos only, lower rate limit.");
  try {
    const { runs, truncated } = await fetchRuns(opts.repo, opts.days, token);
    const jobLists = await mapLimit(runs, 6, (r) => fetchJobs(opts.repo, r.id, token));
    const entries = [];
    for (const job of jobLists.flat()) {
      if (job && job.status === "completed" && job.conclusion === "skipped") {
        entries.push({ seconds: 0, excluded: "skipped" });
        continue;
      }
      const seconds = jobSeconds(job);
      if (seconds === null) {
        if (job && job.status === "completed") entries.push({ seconds: 0, excluded: "zero-duration" });
        continue;
      }
      entries.push({ seconds, ...classifyJob(job.labels, job.runner_name) });
    }
    const report = {
      version: CLI_VERSION,
      repo: opts.repo, days: opts.days, runsScanned: runs.length, truncated,
      summary: summarize(entries),
      rates: { githubUsdPerMin: GITHUB_RATES_USD_PER_MIN, solvelangUsdPerMin: SOLVELANG_USD_PER_MIN, solvelangMinSeconds: SOLVELANG_MIN_SECONDS },
      generatedAt: new Date().toISOString(),
    };
    console.log(opts.json ? JSON.stringify(report, null, 2) : formatReport(report, { markdown: opts.markdown }));
    return 0;
  } catch (e) {
    console.error(`Error: ${e.message}`);
    return 1;
  }
}

// Entry guard: npx / npm bin shims invoke this file through a symlink, so
// process.argv[1] is the symlink path while import.meta.url is the real
// file. Comparing them directly silently exits 0 with no output. Resolve
// the symlink before comparing.
export function isMainModule(argv1 = process.argv[1], moduleUrl = import.meta.url) {
  if (!argv1) return false;
  try {
    return moduleUrl === pathToFileURL(realpathSync(argv1)).href;
  } catch {
    return moduleUrl === pathToFileURL(argv1).href;
  }
}

if (isMainModule()) {
  process.exitCode = await main();
}
