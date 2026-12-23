import assert from "node:assert/strict";
import test from "node:test";

import type { LiveCenterHistory, LiveCenterHistoryDay } from "./live-center";
import {
  LIVE_CENTER_STATS_DEFAULT_RANGE,
  buildStatsCsv,
  statsCsvFilename,
  entriesInDays,
  historyEntryDay,
  drillForDay,
  drillForDays,
  sliceStatsDays,
  statsRangeLabel,
  statsReferenceLines,
  summarizeStats,
} from "./live-center-stats";

const day = (n: number, over: Partial<LiveCenterHistoryDay> = {}): LiveCenterHistoryDay => ({
  day: `2026-12-${String(n).padStart(2, "0")}`,
  entered: 2,
  merged: 3,
  removed: 1,
  mergedRatePct: 150,
  queueTimeMedianMs: n * 60_000,
  openPrs: n,
  failingPrs: 0,
  checksPassed: 10,
  checksFailed: 2,
  checksPending: 1,
  runtimeMedianMs: 39 * 60_000,
  ...over,
});

const history = (over: Partial<LiveCenterHistory> = {}): LiveCenterHistory => ({
  merged: [
    { number: 11, title: "a", at: "2026-12-22T10:00:00Z", queueTimeMs: 3_600_000, reason: "" },
    { number: 12, title: "b", at: "2026-12-22T12:00:00Z", queueTimeMs: 7_200_000, reason: "" },
    { number: 13, title: "c", at: "2026-12-21T09:00:00Z", queueTimeMs: 1_800_000, reason: "" },
    { number: 14, title: "old", at: "2026-11-01T09:00:00Z", queueTimeMs: 99_000_000, reason: "" },
  ],
  removed: [
    { number: 21, title: "x", at: "2026-12-22T08:00:00Z", queueTimeMs: null, reason: "checks failed" },
    { number: 22, title: "y", at: "2026-12-22T09:00:00Z", queueTimeMs: null, reason: "checks failed" },
    { number: 23, title: "z", at: "2026-12-22T11:00:00Z", queueTimeMs: null, reason: "" },
  ],
  daily: [16, 17, 18, 19, 20, 21, 22].map((n) => day(n)),
  period: { days: 14, entered: 14, merged: 21, removed: 7 },
  ...over,
});

test("default range is 7d and ranges slice recorded days without padding", () => {
  assert.equal(LIVE_CENTER_STATS_DEFAULT_RANGE, "7d");
  const daily = history().daily;
  assert.equal(sliceStatsDays(daily, "24h").length, 1);
  assert.equal(sliceStatsDays(daily, "24h")[0].day, "2026-12-22");
  assert.equal(sliceStatsDays(daily, "30d").length, 7, "fewer recorded days than range, no padding");
  assert.equal(sliceStatsDays(daily, "all").length, 7);
  assert.equal(statsRangeLabel("7d"), "last 7 days");
  assert.equal(statsRangeLabel("24h"), "last 24 hours");
});

test("summarizeStats KPI row and groups come from real history only", () => {
  const summary = summarizeStats(history(), "7d", 4);
  assert.equal(summary.entered, 14);
  assert.equal(summary.merged, 21);
  assert.equal(summary.removed, 7);
  assert.equal(summary.mergeRatePct, 150, "over-100% rate stays honest, never capped");
  assert.equal(summary.maxQueue, 22);
  // Queue time from the three in-range merged entries, not the old one.
  assert.equal(summary.queueTime.source, "entries");
  assert.equal(summary.queueTime.samples, 3);
  assert.equal(summary.queueTime.medianMs, 3_600_000);
  assert.equal(summary.queueTime.avgMs, 4_200_000);
  assert.equal(summary.queueTime.p95Ms, 7_200_000);
  assert.equal(summary.health.ciFailureRatePct, 16.7);
  assert.deepEqual(summary.health.removedReasons, [
    { reason: "checks failed", count: 2 },
    { reason: "No reason recorded", count: 1 },
  ]);
  assert.equal(summary.throughput.mergedPerDay, 3);
  assert.equal(summary.throughput.enteredPerDay, 2);
  assert.equal(summary.throughput.checksReported, 91);
  assert.equal(summary.throughput.batchSize, 4);
  assert.equal(summary.performance.runtimeMedianMs, 39 * 60_000);
});

test("unreported fields stay honest nulls, never zero or mock", () => {
  const bare = history({
    merged: [],
    removed: [],
    daily: [day(22, {
      openPrs: null, checksPassed: null, checksFailed: null,
      checksPending: null, runtimeMedianMs: null, queueTimeMedianMs: null,
    })],
  });
  const summary = summarizeStats(bare, "7d");
  assert.equal(summary.maxQueue, null);
  assert.equal(summary.queueTime.medianMs, null);
  assert.equal(summary.queueTime.source, null);
  assert.equal(summary.health.ciFailureRatePct, null);
  assert.equal(summary.health.checkRetries, null);
  assert.equal(summary.health.bisections, null);
  assert.equal(summary.throughput.checksReported, null);
  assert.equal(summary.throughput.wastedSharePct, null);
  assert.equal(summary.throughput.batchSize, null);
  assert.equal(summary.performance.timeBreakdown, null);
  assert.equal(summary.performance.runtimeMedianMs, null);
});

test("queue time falls back to labelled daily medians when entries carry none", () => {
  const summary = summarizeStats(history({ merged: [], removed: [] }), "7d");
  assert.equal(summary.queueTime.source, "daily-medians");
  assert.equal(summary.queueTime.medianMs, 19 * 60_000);
  assert.equal(summary.queueTime.avgMs, null, "no average invented from medians");
  assert.equal(summary.queueTime.p95Ms, null);
});

test("empty history summarizes to zeros and nulls, not invented history", () => {
  const summary = summarizeStats(
    { merged: [], removed: [], daily: [], period: { days: 0, entered: 0, merged: 0, removed: 0 } },
    "7d",
  );
  assert.equal(summary.recordedDays, 0);
  assert.equal(summary.mergeRatePct, null);
  assert.equal(summary.throughput.mergedPerDay, null);
});

test("historyEntryDay and entriesInDays place entries on their day", () => {
  assert.equal(historyEntryDay({ number: 1, title: "", at: "2026-12-22T10:00:00Z", queueTimeMs: null, reason: "" }), "2026-12-22");
  assert.equal(historyEntryDay({ number: 1, title: "", at: "not-a-date", queueTimeMs: null, reason: "" }), "");
  const inRange = entriesInDays(history().merged, sliceStatsDays(history().daily, "24h"));
  assert.deepEqual(inRange.map((entry) => entry.number), [11, 12]);
});

test("reference lines come only from configured batch size and observed average", () => {
  const lines = statsReferenceLines(summarizeStats(history(), "7d", 4));
  assert.deepEqual(lines.map((line) => [line.kind, line.value]), [
    ["batch-capacity", 4],
    ["average-merges", 3],
  ]);
  const bare = statsReferenceLines(summarizeStats(
    { merged: [], removed: [], daily: [], period: { days: 0, entered: 0, merged: 0, removed: 0 } },
    "7d",
  ));
  assert.deepEqual(bare, [], "no batch size and no recorded days means no invented line");
});

test("drill lists exact recorded PRs for a day and for the range", () => {
  const dayDrill = drillForDay(history(), "2026-12-22");
  assert.deepEqual(dayDrill.merged.map((entry) => entry.number), [11, 12]);
  assert.deepEqual(dayDrill.removed.map((entry) => entry.number), [21, 22, 23]);
  const rangeDrill = drillForDays(history(), sliceStatsDays(history().daily, "7d"));
  assert.deepEqual(rangeDrill.merged.map((entry) => entry.number), [13, 11, 12]);
  assert.equal(rangeDrill.day, "");
  const empty = drillForDay(history(), "2026-12-25");
  assert.deepEqual([empty.merged.length, empty.removed.length], [0, 0]);
});

test("CSV export carries exactly the shown range, honest labels included", () => {
  const csv = buildStatsCsv(summarizeStats(history(), "7d", 4), "owner/repo", (ms) => `${ms}ms`);
  assert.match(csv, /Repository,owner\/repo/);
  assert.match(csv, /Range,last 7 days/);
  assert.match(csv, /Entered,14/);
  assert.match(csv, /Merge rate %,150/);
  assert.match(csv, /Check retries,not reported/);
  assert.match(csv, /Bisections,not reported/);
  assert.match(csv, /Wasted share %,not reported/);
  assert.match(csv, /Exit reason: checks failed,2/);
  assert.match(csv, /Capacity reference — one full batch \(4 merges\),4/);
  assert.match(csv, /2026-12-22,2,3,1,150,1320000ms,22,0,10,2,1,2340000ms/);
  assert.equal(statsCsvFilename("owner/repo", "7d"), "live-center-statistics-owner-repo-7d.csv");
  assert.equal(statsCsvFilename("", "all"), "live-center-statistics-repository-all.csv");
});

test("CSV cells with commas and quotes are quoted, never broken", () => {
  const csv = buildStatsCsv(
    summarizeStats(history({
      removed: [{ number: 1, title: "x", at: "2026-12-22T00:00:00Z", queueTimeMs: null, reason: 'failed, "gate"' }],
    }), "7d"),
    "owner/repo",
    (ms) => `${ms}ms`,
  );
  assert.match(csv, /"Exit reason: failed, ""gate""",1/);
});
