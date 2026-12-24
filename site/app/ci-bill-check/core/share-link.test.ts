import assert from "node:assert/strict";
import test from "node:test";

import type { CiBillCheck } from "./bill-check";
import {
  buildEmbedSnippet,
  buildEstimateSummary,
  buildEstimateUrl,
  buildRepoCheckSummary,
  buildResultUrl,
  CI_BILL_CHECK_EMBED_URL,
  CI_BILL_CHECK_URL,
  cleanEstimateMinutes,
  ESTIMATE_MINUTES_DEFAULTS,
  parseEstimateParams,
  parseRepoParam,
  parseRepoSlug,
} from "./share-link";

test("parseRepoSlug accepts owner/repo and full GitHub URLs", () => {
  assert.deepEqual(parseRepoSlug("acme/widgets"), { owner: "acme", repo: "widgets" });
  assert.deepEqual(parseRepoSlug("https://github.com/acme/widgets"), { owner: "acme", repo: "widgets" });
  assert.deepEqual(parseRepoSlug("acme/widgets.git"), { owner: "acme", repo: "widgets" });
  assert.deepEqual(parseRepoSlug(" acme/widgets/ "), { owner: "acme", repo: "widgets" });
});

test("parseRepoSlug refuses anything that is not exactly owner/repo", () => {
  assert.equal(parseRepoSlug(""), null);
  assert.equal(parseRepoSlug("acme"), null);
  assert.equal(parseRepoSlug("acme/widgets/extra"), null);
  assert.equal(parseRepoSlug("/widgets"), null);
});

test("parseRepoParam reads the repo query parameter", () => {
  assert.deepEqual(parseRepoParam("?repo=acme/widgets"), { owner: "acme", repo: "widgets" });
  assert.deepEqual(parseRepoParam("?utm=x&repo=acme%2Fwidgets"), { owner: "acme", repo: "widgets" });
  assert.equal(parseRepoParam(""), null);
  assert.equal(parseRepoParam("?repo=not-a-slug"), null);
});

test("buildResultUrl points at the tool page with the repo attached", () => {
  assert.equal(buildResultUrl("acme/widgets"), `${CI_BILL_CHECK_URL}?repo=acme%2Fwidgets`);
});

test("buildEmbedSnippet iframes the embed route, with the repo when given", () => {
  const bare = buildEmbedSnippet();
  assert.ok(bare.includes(`src="${CI_BILL_CHECK_EMBED_URL}"`));
  assert.ok(bare.startsWith("<iframe"));
  const withRepo = buildEmbedSnippet("acme/widgets");
  assert.ok(withRepo.includes(`src="${CI_BILL_CHECK_EMBED_URL}?repo=acme%2Fwidgets"`));
});

test("parseEstimateParams reads a shared estimate exactly", () => {
  assert.deepEqual(parseEstimateParams("?l=12345&w=678&m=90"), { linux: 12345, windows: 678, macos: 90 });
  assert.deepEqual(parseEstimateParams("?l=0&w=0&m=0"), { linux: 0, windows: 0, macos: 0 });
  assert.deepEqual(parseEstimateParams("?l=10000000&w=10000000&m=10000000"), {
    linux: 10_000_000,
    windows: 10_000_000,
    macos: 10_000_000,
  });
});

test("parseEstimateParams falls back per field, never NaN", () => {
  assert.deepEqual(parseEstimateParams(""), ESTIMATE_MINUTES_DEFAULTS);
  assert.deepEqual(parseEstimateParams("?l=100"), { linux: 100, windows: 4000, macos: 3000 });
  for (const bad of ["abc", "", "-1", "1.5", "1e3", "10000001", "99999999999999999999", " 5", "+5", "NaN", "Infinity"]) {
    const parsed = parseEstimateParams(`?l=${encodeURIComponent(bad)}&w=10&m=10`);
    assert.equal(parsed.linux, ESTIMATE_MINUTES_DEFAULTS.linux, `l=${bad}`);
    assert.ok(Number.isFinite(parsed.linux));
  }
});

test("cleanEstimateMinutes clamps typed input into the validated range", () => {
  assert.equal(cleanEstimateMinutes(12345), 12345);
  assert.equal(cleanEstimateMinutes(12345.9), 12345);
  assert.equal(cleanEstimateMinutes(0), 0);
  assert.equal(cleanEstimateMinutes(-50), 0);
  assert.equal(cleanEstimateMinutes(Number.NaN), 0);
  assert.equal(cleanEstimateMinutes(Number.POSITIVE_INFINITY), 0);
  assert.equal(cleanEstimateMinutes(50_000_000), 10_000_000);
});

test("buildEstimateUrl freezes the estimate and preserves unknown params", () => {
  assert.equal(
    buildEstimateUrl({ linux: 40000, windows: 4000, macos: 3000 }),
    `${CI_BILL_CHECK_URL}?l=40000&w=4000&m=3000`,
  );
  assert.equal(
    buildEstimateUrl({ linux: 1, windows: 2, macos: 3 }, "?utm_source=newsletter&utm_campaign=dec&repo=acme%2Fwidgets&l=999"),
    `${CI_BILL_CHECK_URL}?l=1&w=2&m=3&utm_source=newsletter&utm_campaign=dec`,
  );
  // Over-cap typed figures share as the clamped figures on screen.
  assert.equal(
    buildEstimateUrl({ linux: 50_000_000, windows: -1, macos: 2.9 }),
    `${CI_BILL_CHECK_URL}?l=10000000&w=0&m=2`,
  );
  // Round trip: the link reproduces the identical estimate.
  assert.deepEqual(parseEstimateParams(new URL(buildEstimateUrl({ linux: 7, windows: 8, macos: 9 })).search), {
    linux: 7,
    windows: 8,
    macos: 9,
  });
});

test("buildResultUrl preserves unknown params and drops estimate params", () => {
  assert.equal(
    buildResultUrl("acme/widgets", "?utm_source=newsletter&l=1&w=2&m=3"),
    `${CI_BILL_CHECK_URL}?repo=acme%2Fwidgets&utm_source=newsletter`,
  );
});

test("buildEstimateSummary carries inputs, both figures, the difference and the link", () => {
  const url = buildEstimateUrl({ linux: 40000, windows: 4000, macos: 3000 });
  const text = buildEstimateSummary({ linux: 40000, windows: 4000, macos: 3000 }, url);
  assert.match(text, /Linux: 40,000 minutes/);
  assert.match(text, /Windows: 4,000 minutes/);
  assert.match(text, /macOS: 3,000 minutes/);
  assert.match(text, /Hosted CI - per minute, rounded up: \$466\.00 total \(Linux \$240\.00 \+ Windows \$40\.00 \+ macOS \$186\.00\)/);
  assert.match(text, /SolveLang Standard - Linux minutes metered per second: \$160\.00/);
  assert.match(text, /Difference on Linux minutes: \$80\.00/);
  assert.match(text, /Rate card: January 2026, read November 28, 2026/);
  assert.ok(text.endsWith(`Open this check: ${url}`));
  assert.doesNotMatch(text, /github/i);
});

const CHECK: CiBillCheck = {
  schema: "solvelang.ci-bill-check.v1",
  repo: "acme/widgets",
  url: "https://example.invalid/acme/widgets",
  readAt: "2026-12-24T10:00:00.000Z",
  cached: false,
  availability: "ok",
  statement: "Totals computed over the sample below.",
  modelStatement: "Model comparison over the measured sample.",
  rates: {
    githubPerMinuteUsd: { linux: 0.006, windows: 0.01, macos: 0.062 },
    standardPerMinuteUsd: 0.004,
    standardMinimumSeconds: 10,
    provenance: "Rates as published.",
  },
  sample: {
    runs: 10,
    jobs: 25,
    measuredJobs: 20,
    selfHostedJobs: 0,
    unknownOsJobs: 0,
    unmeasuredJobs: 0,
    jobsListsFailed: 0,
    jobsListsTruncated: 0,
    windowFrom: null,
    windowTo: null,
  },
  totals: {
    measuredJobs: 20,
    byOs: {
      linux: { jobs: 18, seconds: 5400, githubMinutes: 120, githubUsd: 0.72 },
      windows: { jobs: 2, seconds: 300, githubMinutes: 8, githubUsd: 0.08 },
      macos: { jobs: 0, seconds: 0, githubMinutes: 0, githubUsd: 0 },
    },
    githubModel: { totalUsd: 0.8, linuxUsd: 0.72, otherOsUsd: 0.08 },
    solvelangModel: { linuxSecondsBilled: 5400, linuxUsd: 0.6 },
    linuxDifferenceUsd: 0.12,
  },
  routes: [{ route: "GET runs", status: "ok" }],
};

test("buildRepoCheckSummary carries the sample figures and the refresh honesty line", () => {
  const url = buildResultUrl("acme/widgets");
  const text = buildRepoCheckSummary(CHECK, url);
  assert.match(text, /CI Bill Check - acme\/widgets/);
  assert.match(text, /10 most recent completed workflow runs, 25 jobs read, 20 measured hosted jobs/);
  assert.match(text, /Hosted CI - per minute, rounded up \(Linux\): \$0\.72/);
  assert.match(text, /SolveLang Standard - per second \(Linux\): \$0\.60/);
  assert.match(text, /Difference on Linux in this sample: \$0\.12/);
  assert.match(text, /sample refreshes on open/);
  assert.ok(text.endsWith(`Open this check: ${url}`));
  assert.doesNotMatch(text, /github/i);
});

test("buildRepoCheckSummary produces no figures when the read produced none", () => {
  const text = buildRepoCheckSummary(
    { ...CHECK, availability: "unavailable", totals: null, sample: null },
    buildResultUrl("acme/widgets"),
  );
  assert.match(text, /No figures were produced/);
  assert.doesNotMatch(text, /\$\d/);
});
