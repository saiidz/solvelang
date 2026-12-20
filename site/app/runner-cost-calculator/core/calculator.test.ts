import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCalculatorUrl,
  GITHUB_LINUX_PER_MINUTE_USD,
  parseCalculatorParams,
  priceRunnerCosts,
  SOLVELANG_MINIMUM_SECONDS,
  SOLVELANG_STANDARD_PER_MINUTE_USD,
} from "./calculator";

test("the published worked month: 6,000 jobs averaging 30 seconds, all short", () => {
  // /minutes-cost/ worked example: 6,000 jobs x 30s = 3,000 actual
  // minutes; GitHub bills 6,000 minutes = $36; SolveLang bills the
  // same 3,000 minutes per second = $12.
  const estimate = priceRunnerCosts({
    monthlyActualMinutes: 3000,
    averageJobSeconds: 30,
    shortJobSharePercent: 100,
    shortJobAverageSeconds: 30,
    runner: "linux-2-core",
  });
  assert.ok(estimate);
  assert.equal(Math.round(estimate.jobsPerMonth), 6000);
  assert.equal(estimate.githubBilledMinutes, 6000);
  assert.ok(Math.abs(estimate.githubUsd - 36) < 1e-9);
  assert.equal(estimate.solvelangBilledMinutes, 3000);
  assert.ok(Math.abs(estimate.solvelangUsd - 12) < 1e-9);
  assert.equal(estimate.roundingWasteMinutes, 3000);
  assert.ok(Math.abs(estimate.roundingWasteUsd - 18) < 1e-9);
  assert.ok(Math.abs(estimate.differenceUsd - 24) < 1e-9);
});

test("a two-bucket month derives the long bucket from the stated average", () => {
  // Average 45s with 40% of jobs averaging 20s: the long bucket must
  // average (45 - 0.4*20) / 0.6 = 61.666...s, which GitHub bills as
  // 2 minutes and SolveLang bills at its real seconds.
  const estimate = priceRunnerCosts({
    monthlyActualMinutes: 4500,
    averageJobSeconds: 45,
    shortJobSharePercent: 40,
    shortJobAverageSeconds: 20,
    runner: "linux-2-core",
  });
  assert.ok(estimate);
  assert.ok(Math.abs(estimate.longJobAverageSeconds - 61.6667) < 0.001);
  assert.equal(Math.round(estimate.jobsPerMonth), 6000);
  // GitHub: 6000 * (0.4*60 + 0.6*120) / 60 = 9,600 billed minutes.
  assert.equal(Math.round(estimate.githubBilledMinutes), 9600);
  assert.ok(Math.abs(estimate.githubUsd - 57.6) < 1e-9);
  // SolveLang bills the actual 4,500 minutes (both buckets over 10s).
  assert.equal(Math.round(estimate.solvelangBilledMinutes), 4500);
  assert.ok(Math.abs(estimate.solvelangUsd - 18) < 1e-9);
});

test("the 10-second minimum prices very short jobs honestly", () => {
  const estimate = priceRunnerCosts({
    monthlyActualMinutes: 100,
    averageJobSeconds: 6,
    shortJobSharePercent: 100,
    shortJobAverageSeconds: 6,
    runner: "linux-2-core",
  });
  assert.ok(estimate);
  // 1,000 jobs: GitHub bills 1,000 whole minutes; SolveLang bills
  // 1,000 x 10 seconds = 166.67 minutes, not the 100 actual minutes.
  assert.equal(Math.round(estimate.jobsPerMonth), 1000);
  assert.equal(Math.round(estimate.githubBilledMinutes), 1000);
  assert.ok(Math.abs(estimate.solvelangBilledMinutes - 1000 * (10 / 60)) < 1e-9);
  assert.ok(estimate.minimumAddedMinutes > 66 && estimate.minimumAddedMinutes < 67);
});

test("the 4-core rate is the published larger-runner rate", () => {
  assert.equal(GITHUB_LINUX_PER_MINUTE_USD["linux-2-core"], 0.006);
  assert.equal(GITHUB_LINUX_PER_MINUTE_USD["linux-4-core"], 0.012);
  assert.equal(SOLVELANG_STANDARD_PER_MINUTE_USD, 0.004);
  assert.equal(SOLVELANG_MINIMUM_SECONDS, 10);
  const estimate = priceRunnerCosts({
    monthlyActualMinutes: 3000,
    averageJobSeconds: 30,
    shortJobSharePercent: 100,
    shortJobAverageSeconds: 30,
    runner: "linux-4-core",
  });
  assert.ok(estimate);
  assert.ok(Math.abs(estimate.githubUsd - 72) < 1e-9);
});

test("impossible distributions produce no figures", () => {
  // Short bucket at or over a minute is not a short bucket.
  assert.equal(
    priceRunnerCosts({ monthlyActualMinutes: 3000, averageJobSeconds: 90, shortJobSharePercent: 50, shortJobAverageSeconds: 60, runner: "linux-2-core" }),
    null,
  );
  // A 20s average cannot have half its jobs averaging 30s and the
  // rest averaging more than that.
  assert.equal(
    priceRunnerCosts({ monthlyActualMinutes: 3000, averageJobSeconds: 20, shortJobSharePercent: 50, shortJobAverageSeconds: 30, runner: "linux-2-core" }),
    null,
  );
  // Non-positive averages are not a month.
  assert.equal(
    priceRunnerCosts({ monthlyActualMinutes: 3000, averageJobSeconds: 0, shortJobSharePercent: 50, shortJobAverageSeconds: 20, runner: "linux-2-core" }),
    null,
  );
});

test("share links round-trip the four inputs and the runner", () => {
  const url = buildCalculatorUrl({
    monthlyActualMinutes: "4500",
    averageJobSeconds: "45",
    shortJobSharePercent: "40",
    shortJobAverageSeconds: "20",
    runner: "linux-4-core",
  });
  assert.ok(url.startsWith("https://www.solve-lang.com/runner-cost-calculator/?"));
  const parsed = parseCalculatorParams(new URL(url).search);
  assert.deepEqual(parsed, {
    monthlyActualMinutes: "4500",
    averageJobSeconds: "45",
    shortJobSharePercent: "40",
    shortJobAverageSeconds: "20",
    runner: "linux-4-core",
  });
  assert.deepEqual(parseCalculatorParams(""), {});
  assert.deepEqual(parseCalculatorParams("?r=8"), {});
});
