#!/usr/bin/env node
// @solvelang/ci-check — read-only GitHub Actions cost check.
//
// Runs entirely on your machine. The only network calls are GET requests to
// api.github.com. Nothing is sent to SolveLang servers. Your token (if any)
// is read from GITHUB_TOKEN / GH_TOKEN or `gh auth token` and is never printed.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// GitHub-hosted standard runner rates, USD per billed minute (2026 rates,
// checked 2026-12-24 against GitHub's Actions billing docs). GitHub rounds
// every job UP to the next whole minute.
export const GITHUB_RATES_USD_PER_MIN = { linux: 0.006, windows: 0.01, macos: 0.062 };
// SolveLang: per-second billing, 10-second minimum per job.
export const SOLVELANG_USD_PER_MIN = 0.004;
export const SOLVELANG_MIN_SECONDS = 10;
export const MAX_RUNS = 1000;
const API = "https://api.github.com";

// ---------- pure math (exported for tests) ----------

/** Classify a job's runner from its labels / runner name.
 *  Returns { os: 'linux'|'windows'|'macos' } or { excluded: '<reason>' }. */
export function classifyJob(labels = [], runnerName = "") {
  const ls = labels.map((l) => String(l).toLowerCase());
  const name = String(runnerName || "").toLowerCase();
  if (ls.includes("self-hosted")) return { excluded: "self-hosted" };
  // Larger / ARM / GPU runners bill at different rates — don't guess.
  if (ls.some((l) => /-\d+-cores|xlarge|-arm|gpu/.test(l)))
    return { excluded: "larger-or-arm-runner (rate not estimated)" };
  const hay = [...ls, name].join(" ");
  if (/macos|mac-/.test(hay)) return { os: "macos" };
  if (/windows|win-/.test(hay)) return { os: "windows" };
  if (/ubuntu|linux/.test(hay)) return { os: "linux" };
  return { excluded: "unknown-runner" };
}

/** Actual run seconds for a completed job, or null if not measurable. */
export function jobSeconds(job) {
  if (!job || job.status !== "completed" || !job.started_at || !job.completed_at) return null;
  const sec = (Date.parse(job.completed_at) - Date.parse(job.started_at)) / 1000;
  return Number.isFinite(sec) && sec >= 0 ? sec : null;
}

/** GitHub billed minutes for one job: rounded up to the next whole minute. */
export function billedMinutes(seconds) {
  return Math.ceil(seconds / 60);
}

/** SolveLang cost for one job: per-second, 10s minimum. */
export function solvelangCost(seconds) {
  return (Math.max(seconds, SOLVELANG_MIN_SECONDS) / 60) * SOLVELANG_USD_PER_MIN;
}

/** Summarize normalized entries: [{ seconds, os|null, excluded? }] */
export function summarize(entries) {
  const r = {
    jobs: 0, actualSeconds: 0, billedMinutes: 0,
    githubCost: 0, solvelangCost: 0, excluded: {},
  };
  for (const e of entries) {
    if (!e.os) {
      const k = e.excluded || "unknown-runner";
      r.excluded[k] = (r.excluded[k] || 0) + 1;
      continue;
    }
    r.jobs += 1;
    r.actualSeconds += e.seconds;
    const bm = billedMinutes(e.seconds);
    r.billedMinutes += bm;
    r.githubCost += bm * GITHUB_RATES_USD_PER_MIN[e.os];
    r.solvelangCost += solvelangCost(e.seconds);
  }
  r.actualMinutes = r.actualSeconds / 60;
  // Share of billed minutes that rounding added (billed but never run).
  r.roundingWastePct = r.billedMinutes > 0
    ? ((r.billedMinutes - r.actualMinutes) / r.billedMinutes) * 100 : 0;
  r.savings = r.githubCost - r.solvelangCost;
  r.savingsPct = r.githubCost > 0 ? (r.savings / r.githubCost) * 100 : 0;
  return r;
}

const fmt = (n, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const money = (n) => `$${fmt(n)}`;

export function formatReport(report, { markdown = false } = {}) {
  const s = report.summary;
  const excludedTotal = Object.values(s.excluded).reduce((a, b) => a + b, 0);
  const excludedLine = excludedTotal
    ? `Excluded (not estimated): ${Object.entries(s.excluded).map(([k, v]) => `${v} ${k}`).join(", ")}`
    : "Excluded (not estimated): none";
  const trunc = report.truncated
    ? ` Note: capped at ${MAX_RUNS} runs — older runs in the window were not counted.`
    : "";
  const free = "SolveLang includes 300 free minutes to start: https://solve-lang.com";
  if (markdown) {
    return [
      `## CI cost check — ${report.repo} (last ${report.days} days)`,
      "",
      "| Metric | Value |",
      "| --- | ---: |",
      `| Workflow runs scanned | ${report.runsScanned} |`,
      `| Completed jobs estimated | ${s.jobs} |`,
      `| Actual run time | ${fmt(s.actualMinutes)} min |`,
      `| GitHub billed time (per-job minute rounding) | ${fmt(s.billedMinutes, 0)} min |`,
      `| Rounding waste (share of billed minutes never run) | ${fmt(s.roundingWastePct, 1)}% |`,
      `| GitHub cost (standard runners) | ${money(s.githubCost)} |`,
      `| SolveLang cost (per-second, 10s min/job) | ${money(s.solvelangCost)} |`,
      `| Savings | ${money(s.savings)} (${fmt(s.savingsPct, 1)}%) |`,
      "",
      `${excludedLine}.${trunc}`,
      "",
      free,
      "",
    ].join("\n");
  }
  return [
    `CI cost check — ${report.repo} (last ${report.days} days)`,
    `  Workflow runs scanned:        ${report.runsScanned}${report.truncated ? ` (capped at ${MAX_RUNS}; older runs in window not counted)` : ""}`,
    `  Completed jobs estimated:     ${s.jobs}`,
    `  Actual run time:              ${fmt(s.actualMinutes)} min`,
    `  GitHub billed time:           ${fmt(s.billedMinutes, 0)} min  (each job rounded up to a whole minute)`,
    `  Rounding waste:               ${fmt(s.roundingWastePct, 1)}% of billed minutes never ran`,
    `  GitHub cost:                  ${money(s.githubCost)}  (standard runners: Linux $0.006, Windows $0.010, macOS $0.062 /min)`,
    `  SolveLang cost:               ${money(s.solvelangCost)}  (per-second at $0.004/min, 10s minimum per job)`,
    `  Savings:                      ${money(s.savings)} (${fmt(s.savingsPct, 1)}%)`,
    `  ${excludedLine}`,
    `  ${free}`,
    "",
  ].join("\n");
}

// ---------- GitHub API (read-only GETs, api.github.com only) ----------

function findToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  try {
    const t = execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return t || null;
  } catch { return null; }
}

async function ghGet(path, token) {
  const res = await fetch(`${API}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "@solvelang/ci-check",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (res.status === 404)
    throw new Error("Repository not found, or it is private and your token has no access to it.");
  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get("x-ratelimit-remaining");
    const reset = res.headers.get("x-ratelimit-reset");
    if (remaining === "0" || res.status === 429) {
      const when = reset ? new Date(Number(reset) * 1000).toLocaleString() : "unknown";
      throw new Error(`GitHub API rate limit reached. Resets at ${when}. Set GITHUB_TOKEN (or run \`gh auth login\`) for a higher limit.`);
    }
    throw new Error("GitHub API returned 403 (forbidden). Your token may lack access to this repository.");
  }
  if (!res.ok) throw new Error(`GitHub API error: HTTP ${res.status} on ${path.split("?")[0]}`);
  return res.json();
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

export function parseArgs(argv) {
  const opts = { repo: null, days: 30, markdown: false, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") opts.help = true;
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

const HELP = `Usage: npx @solvelang/ci-check <owner/repo> [--days 30] [--markdown] [--json]

Read-only: compares what your GitHub Actions jobs cost under GitHub's
per-job minute rounding vs SolveLang per-second billing ($0.004/min,
10s minimum per job). Runs locally; only calls api.github.com.

Options:
  --repo <owner/repo>  Repository (or pass it as the first argument)
  --days <n>           Look back this many days (default 30)
  --markdown           Print a Markdown table (paste into a PR or README)
  --json               Print JSON
  --help               This help

Auth: uses GITHUB_TOKEN / GH_TOKEN, else \`gh auth token\`. Public repos
work without a token (lower GitHub rate limit). The token is never printed
and nothing is sent to SolveLang servers.
300 free minutes to start: https://solve-lang.com
`;

export async function main(argv = process.argv.slice(2)) {
  let opts;
  try { opts = parseArgs(argv); } catch (e) { console.error(e.message); return 2; }
  if (opts.help || !opts.repo) { console.log(HELP); return opts.help ? 0 : 2; }
  if (!/^[\w.-]+\/[\w.-]+$/.test(opts.repo)) {
    console.error(`Expected owner/repo, got: ${opts.repo}`); return 2;
  }
  if (!Number.isFinite(opts.days) || opts.days <= 0) {
    console.error("--days must be a positive number"); return 2;
  }
  const token = findToken();
  if (!token)
    console.error("Note: no GitHub token found (GITHUB_TOKEN / gh auth). Continuing unauthenticated — public repos only, lower rate limit.");
  try {
    const { runs, truncated } = await fetchRuns(opts.repo, opts.days, token);
    const jobLists = await mapLimit(runs, 16, (r) => fetchJobs(opts.repo, r.id, token));
    const entries = [];
    for (const job of jobLists.flat()) {
      const seconds = jobSeconds(job);
      if (seconds === null) continue;
      entries.push({ seconds, ...classifyJob(job.labels, job.runner_name) });
    }
    const report = {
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
