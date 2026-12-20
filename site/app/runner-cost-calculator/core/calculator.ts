// SolveLang Runner Cost Calculator - pure pricing math for the page.
//
// The visitor states one month of Linux GitHub Actions work as four
// numbers: the month's actual job minutes (the sum of real job
// durations, before any billing rule), the average job length, the
// share of jobs that are short, and the short jobs' average length.
// The long jobs' average length is derived so the weighted average of
// the two buckets equals the stated average - the full method is
// published on the page itself.
//
// The two meters, exactly as published on /minutes-cost/:
// - GitHub rounds every job up to a whole minute and charges the
//   January 2026 rate card (Linux 2-core $0.006/min, Linux 4-core
//   $0.012/min).
// - SolveLang Standard meters per second at $0.004/min with a
//   10-second minimum per job.
//
// The figures price usage at the card, before any plan-included
// compute dollars, discounts, or taxes. They compare billing models
// over the same job seconds - not runner performance. SolveLang
// runners are Linux-only today, so the calculator is Linux-only.

export const GITHUB_LINUX_PER_MINUTE_USD = {
  "linux-2-core": 0.006,
  "linux-4-core": 0.012,
} as const;

export type RunnerSize = keyof typeof GITHUB_LINUX_PER_MINUTE_USD;

export const SOLVELANG_STANDARD_PER_MINUTE_USD = 0.004;
export const SOLVELANG_MINIMUM_SECONDS = 10;

export const RUNNER_RATES_PROVENANCE =
  "GitHub's published per-minute rates for standard GitHub-hosted runners - January 2026 rate card; read November 28, 2026. SolveLang Standard: $0.004/min metered per second, 10-second minimum per job.";

export type RunnerCostInput = {
  monthlyActualMinutes: number;
  averageJobSeconds: number;
  shortJobSharePercent: number;
  shortJobAverageSeconds: number;
  runner: RunnerSize;
};

export type RunnerCostEstimate = {
  jobsPerMonth: number;
  longJobAverageSeconds: number;
  actualMinutes: number;
  githubRatePerMinuteUsd: number;
  githubBilledMinutes: number;
  githubUsd: number;
  roundingWasteMinutes: number;
  roundingWasteUsd: number;
  roundingWasteSharePercent: number;
  solvelangBilledMinutes: number;
  solvelangUsd: number;
  minimumAddedMinutes: number;
  differenceUsd: number;
  differencePercent: number;
};

function clean(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function githubBilledSeconds(jobSeconds: number): number {
  return Math.ceil(jobSeconds / 60) * 60;
}

function solvelangBilledSeconds(jobSeconds: number): number {
  return Math.max(jobSeconds, SOLVELANG_MINIMUM_SECONDS);
}

// Returns null when the stated distribution cannot describe a real
// month: the short bucket must average under a minute, and when both
// buckets exist the long bucket's derived average must exceed the
// short bucket's average (otherwise the stated average is impossible
// for the stated share).
export function priceRunnerCosts(input: RunnerCostInput): RunnerCostEstimate | null {
  const actualMinutes = clean(input.monthlyActualMinutes);
  const averageJobSeconds = clean(input.averageJobSeconds);
  const shortJobAverageSeconds = clean(input.shortJobAverageSeconds);
  const share = Number.isFinite(input.shortJobSharePercent)
    ? Math.min(100, Math.max(0, input.shortJobSharePercent)) / 100
    : 0;
  if (averageJobSeconds === 0 || shortJobAverageSeconds === 0 || shortJobAverageSeconds >= 60) {
    return null;
  }
  let longJobAverageSeconds: number;
  if (share === 0) {
    longJobAverageSeconds = averageJobSeconds;
  } else if (share === 1) {
    if (Math.abs(averageJobSeconds - shortJobAverageSeconds) > 1e-9) return null;
    longJobAverageSeconds = shortJobAverageSeconds;
  } else {
    longJobAverageSeconds = (averageJobSeconds - share * shortJobAverageSeconds) / (1 - share);
    if (!(longJobAverageSeconds > shortJobAverageSeconds)) return null;
  }

  const jobsPerMonth = actualMinutes === 0 ? 0 : (actualMinutes * 60) / averageJobSeconds;
  const githubSecondsPerJob =
    share * githubBilledSeconds(shortJobAverageSeconds) +
    (1 - share) * githubBilledSeconds(longJobAverageSeconds);
  const solvelangSecondsPerJob =
    share * solvelangBilledSeconds(shortJobAverageSeconds) +
    (1 - share) * solvelangBilledSeconds(longJobAverageSeconds);

  const githubRate = GITHUB_LINUX_PER_MINUTE_USD[input.runner];
  const githubBilledMinutes = (jobsPerMonth * githubSecondsPerJob) / 60;
  const solvelangBilledMinutes = (jobsPerMonth * solvelangSecondsPerJob) / 60;
  const githubUsd = githubBilledMinutes * githubRate;
  const solvelangUsd = solvelangBilledMinutes * SOLVELANG_STANDARD_PER_MINUTE_USD;
  const roundingWasteMinutes = githubBilledMinutes - actualMinutes;
  const roundingWasteUsd = roundingWasteMinutes * githubRate;

  return {
    jobsPerMonth,
    longJobAverageSeconds,
    actualMinutes,
    githubRatePerMinuteUsd: githubRate,
    githubBilledMinutes,
    githubUsd,
    roundingWasteMinutes,
    roundingWasteUsd,
    roundingWasteSharePercent: githubUsd > 0 ? (roundingWasteUsd / githubUsd) * 100 : 0,
    solvelangBilledMinutes,
    solvelangUsd,
    minimumAddedMinutes: Math.max(0, solvelangBilledMinutes - actualMinutes),
    differenceUsd: githubUsd - solvelangUsd,
    differencePercent: githubUsd > 0 ? ((githubUsd - solvelangUsd) / githubUsd) * 100 : 0,
  };
}

// ---------------------------------------------------------------------------
// Shareable URLs: the four inputs ride in the query string, so a link
// IS the calculation. Keys: m = monthly actual minutes, avg = average
// job seconds, s = short-job share percent, sa = short-job average
// seconds, r = runner cores (2 or 4).

export const RUNNER_COST_CALCULATOR_URL = "https://www.solve-lang.com/runner-cost-calculator/";

export type RunnerCostParams = Partial<{
  monthlyActualMinutes: string;
  averageJobSeconds: string;
  shortJobSharePercent: string;
  shortJobAverageSeconds: string;
  runner: RunnerSize;
}>;

export function parseCalculatorParams(search: string): RunnerCostParams {
  const params = new URLSearchParams(search);
  const out: RunnerCostParams = {};
  const m = params.get("m");
  const avg = params.get("avg");
  const s = params.get("s");
  const sa = params.get("sa");
  const r = params.get("r");
  if (m) out.monthlyActualMinutes = m;
  if (avg) out.averageJobSeconds = avg;
  if (s) out.shortJobSharePercent = s;
  if (sa) out.shortJobAverageSeconds = sa;
  if (r === "2") out.runner = "linux-2-core";
  if (r === "4") out.runner = "linux-4-core";
  return out;
}

export function buildCalculatorUrl(input: {
  monthlyActualMinutes: string;
  averageJobSeconds: string;
  shortJobSharePercent: string;
  shortJobAverageSeconds: string;
  runner: RunnerSize;
}): string {
  const params = new URLSearchParams({
    m: input.monthlyActualMinutes,
    avg: input.averageJobSeconds,
    s: input.shortJobSharePercent,
    sa: input.shortJobAverageSeconds,
    r: input.runner === "linux-4-core" ? "4" : "2",
  });
  return `${RUNNER_COST_CALCULATOR_URL}?${params.toString()}`;
}
