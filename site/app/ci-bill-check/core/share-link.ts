// Shareable result links and the embed snippet for the CI Bill Check.
// Pure helpers: the tool page, the embed page and the tests all use
// these, so the URL shapes live in exactly one place.
//
// Two shareable shapes, one per mode:
//   ?repo=owner/name   re-runs the live repository check on open; the
//                      sample refreshes, so it is a re-check, not a
//                      frozen report.
//   ?l=&w=&m=          the typed-minutes estimate, frozen in the link:
//                      whoever opens it sees the identical figures.
// Unknown parameters (UTMs and the like) survive in both shapes, so a
// shared link keeps the attribution it arrived with. The other mode's
// parameters do not survive: a link shares one check, not both.

import { formatUsd, priceTypedMinutes, type CiBillCheck } from "./bill-check";

export interface RepoSlug {
  owner: string;
  repo: string;
}

export const CI_BILL_CHECK_URL = "https://www.solve-lang.com/ci-bill-check/";
export const CI_BILL_CHECK_EMBED_URL = "https://www.solve-lang.com/embed/ci-bill-check/";

export function parseRepoSlug(input: string): RepoSlug | null {
  const parts = input
    .trim()
    .replace(/^https?:\/\/github\.com\//, "")
    .replace(/\/$/, "")
    .split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return { owner: parts[0], repo: parts[1].replace(/\.git$/, "") };
}

export function parseRepoParam(search: string): RepoSlug | null {
  const value = new URLSearchParams(search).get("repo");
  return value ? parseRepoSlug(value) : null;
}

// Parameters this page does not own ride along untouched, in their
// original order, after the parameters that carry the check itself.
function preservedParams(search: string, owned: ReadonlySet<string>): [string, string][] {
  const kept: [string, string][] = [];
  for (const [key, value] of new URLSearchParams(search)) {
    if (!owned.has(key)) kept.push([key, value]);
  }
  return kept;
}

const ESTIMATE_KEYS: ReadonlySet<string> = new Set(["l", "w", "m", "repo"]);
const REPO_KEYS: ReadonlySet<string> = new Set(["repo", "l", "w", "m"]);

export function buildResultUrl(repo: string, currentSearch = ""): string {
  const params = new URLSearchParams([["repo", repo], ...preservedParams(currentSearch, REPO_KEYS)]);
  return `${CI_BILL_CHECK_URL}?${params.toString()}`;
}

export function buildEmbedSnippet(repo?: string): string {
  const src = repo
    ? `${CI_BILL_CHECK_EMBED_URL}?repo=${encodeURIComponent(repo)}`
    : CI_BILL_CHECK_EMBED_URL;
  return `<iframe src="${src}" width="100%" height="640" style="border:1px solid #e5e7eb;border-radius:16px" loading="lazy" title="SolveLang CI Bill Check"></iframe>`;
}

// ---------------------------------------------------------------------------
// Typed-minutes estimate sharing (?l=&w=&m=).
//
// Integers only, 0 to 10,000,000 minutes per operating system. A
// parameter that is missing, malformed, fractional, negative or over
// the cap falls back to that field's default - never NaN, never an
// error wall. The defaults are the page's long-standing starting
// figures, so a bare link and a broken link show the same estimate.

export interface EstimateMinutes {
  linux: number;
  windows: number;
  macos: number;
}

export const ESTIMATE_MINUTES_MAX = 10_000_000;
export const ESTIMATE_MINUTES_DEFAULTS: EstimateMinutes = {
  linux: 40_000,
  windows: 4_000,
  macos: 3_000,
};

function parseEstimateValue(raw: string | null, fallback: number): number {
  if (raw === null || !/^\d+$/.test(raw)) return fallback;
  const value = Number(raw);
  return value <= ESTIMATE_MINUTES_MAX ? value : fallback;
}

export function parseEstimateParams(search: string): EstimateMinutes {
  const params = new URLSearchParams(search);
  return {
    linux: parseEstimateValue(params.get("l"), ESTIMATE_MINUTES_DEFAULTS.linux),
    windows: parseEstimateValue(params.get("w"), ESTIMATE_MINUTES_DEFAULTS.windows),
    macos: parseEstimateValue(params.get("m"), ESTIMATE_MINUTES_DEFAULTS.macos),
  };
}

// Typed input is messier than a shared link: empty fields, decimals,
// stray negatives and over-cap figures all price and share as the
// nearest whole minute count inside the validated range, so the
// figures on screen are always the figures the link reproduces.
export function cleanEstimateMinutes(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.trunc(value), ESTIMATE_MINUTES_MAX);
}

export function sanitizeEstimateMinutes(minutes: EstimateMinutes): EstimateMinutes {
  return {
    linux: cleanEstimateMinutes(minutes.linux),
    windows: cleanEstimateMinutes(minutes.windows),
    macos: cleanEstimateMinutes(minutes.macos),
  };
}

export function buildEstimateUrl(minutes: EstimateMinutes, currentSearch = ""): string {
  const clean = sanitizeEstimateMinutes(minutes);
  const params = new URLSearchParams([
    ["l", String(clean.linux)],
    ["w", String(clean.windows)],
    ["m", String(clean.macos)],
    ...preservedParams(currentSearch, ESTIMATE_KEYS),
  ]);
  return `${CI_BILL_CHECK_URL}?${params.toString()}`;
}

// ---------------------------------------------------------------------------
// Copy-summary text: the plain-text block a visitor pastes into an
// email or chat thread. The headline figures travel with the link,
// which is the receipt. The hosted side is named by its billing
// model, and the rate card is dated, so the pasted block stays
// honest out of context.

function formatMinutes(value: number): string {
  return value.toLocaleString("en-US");
}

export function buildEstimateSummary(minutes: EstimateMinutes, url: string): string {
  const clean = sanitizeEstimateMinutes(minutes);
  const estimate = priceTypedMinutes({
    linuxMinutes: clean.linux,
    windowsMinutes: clean.windows,
    macosMinutes: clean.macos,
  });
  return [
    "CI Bill Check - estimate from billed minutes",
    `Linux: ${formatMinutes(clean.linux)} minutes`,
    `Windows: ${formatMinutes(clean.windows)} minutes`,
    `macOS: ${formatMinutes(clean.macos)} minutes`,
    `Hosted CI - per minute, rounded up: ${formatUsd(estimate.github.totalUsd)} total (Linux ${formatUsd(estimate.github.linuxUsd)} + Windows ${formatUsd(estimate.github.windowsUsd)} + macOS ${formatUsd(estimate.github.macosUsd)})`,
    `SolveLang Standard - Linux minutes metered per second: ${formatUsd(estimate.solvelangStandardUsd)}`,
    `Difference on Linux minutes: ${formatUsd(estimate.differenceUsd)} - before any rounding is counted`,
    "Rate card: January 2026, read November 28, 2026. SolveLang Standard: $0.004/min metered per second, 10-second minimum.",
    "Estimate from invoice numbers; typed minutes are already whole, so this measures no rounding.",
    `Open this check: ${url}`,
  ].join("\n");
}

export function buildRepoCheckSummary(check: CiBillCheck, url: string): string {
  const lines = [`CI Bill Check - ${check.repo}`];
  if (check.availability === "ok" && check.totals && check.sample) {
    const { sample, totals } = check;
    lines.push(
      `Sample: the ${sample.runs} most recent completed workflow runs, ${sample.jobs} jobs read, ${totals.measuredJobs} measured hosted jobs. Read at ${check.readAt}.`,
      `Hosted CI - per minute, rounded up (Linux): ${formatUsd(totals.githubModel.linuxUsd)}`,
      `SolveLang Standard - per second (Linux): ${formatUsd(totals.solvelangModel.linuxUsd)}`,
      `Difference on Linux in this sample: ${formatUsd(totals.linuxDifferenceUsd)}`,
    );
    if (totals.byOs.windows.jobs + totals.byOs.macos.jobs > 0) {
      lines.push(
        `Windows and macOS jobs in the sample, hosted model only: ${formatUsd(totals.githubModel.otherOsUsd)}`,
      );
    }
  } else {
    lines.push("No figures were produced for this repository in the latest read.");
  }
  lines.push(
    "Opening this link re-runs the check - the sample refreshes on open, so the figures can change.",
    `Open this check: ${url}`,
  );
  return lines.join("\n");
}
