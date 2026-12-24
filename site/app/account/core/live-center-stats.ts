// Statistics derivations for the Merge Governance console (approved
// form, Dec 23, 2026): a KPI row plus Queue health / Throughput /
// Performance groups, all computed from the board history the payload
// already carries. A field the payload does not report stays null
// here so the console renders an honest empty state naming the
// missing data — never a mock number, never an estimate dressed as a
// measurement.

import type {
  LiveCenterHistory,
  LiveCenterHistoryDay,
  LiveCenterHistoryEntry,
} from "./live-center";

export type LiveCenterStatsRangeId = "24h" | "7d" | "14d" | "30d" | "all";

export const LIVE_CENTER_STATS_RANGES: readonly {
  id: LiveCenterStatsRangeId;
  label: string;
  days: number | null;
}[] = [
  { id: "24h", label: "24h", days: 1 },
  { id: "7d", label: "7d", days: 7 },
  { id: "14d", label: "14d", days: 14 },
  { id: "30d", label: "30d", days: 30 },
  { id: "all", label: "All", days: null },
];

export const LIVE_CENTER_STATS_DEFAULT_RANGE: LiveCenterStatsRangeId = "7d";

export function statsRangeDays(range: LiveCenterStatsRangeId): number | null {
  return LIVE_CENTER_STATS_RANGES.find((entry) => entry.id === range)?.days ?? null;
}

export function statsRangeLabel(range: LiveCenterStatsRangeId): string {
  if (range === "24h") return "last 24 hours";
  if (range === "all") return "all recorded days";
  return `last ${statsRangeDays(range)} days`;
}

// The recorded days inside a range: the latest N daily rows the
// payload carries. Fewer recorded days than the range asks for is
// reported as-is by the caller ("3 recorded days"), never padded.
export function sliceStatsDays(
  daily: LiveCenterHistoryDay[],
  range: LiveCenterStatsRangeId,
): LiveCenterHistoryDay[] {
  const days = statsRangeDays(range);
  if (days === null) return [...daily];
  return daily.slice(-days);
}

// The calendar day an entry belongs to, from its ISO timestamp.
// Returns "" when the timestamp cannot be placed on a day.
export function historyEntryDay(entry: LiveCenterHistoryEntry): string {
  const at = entry.at.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(at)) return at.slice(0, 10);
  const parsed = Date.parse(at);
  if (!Number.isFinite(parsed)) return "";
  return new Date(parsed).toISOString().slice(0, 10);
}

// Entries that fall inside the sliced days. When the daily rows carry
// no day stamps there is nothing honest to filter by, so every entry
// is returned and the caller labels the sample as unplaced.
export function entriesInDays(
  entries: LiveCenterHistoryEntry[],
  days: LiveCenterHistoryDay[],
): LiveCenterHistoryEntry[] {
  const stamps = new Set(days.map((day) => day.day).filter(Boolean));
  if (stamps.size === 0) return [...entries];
  return entries.filter((entry) => stamps.has(historyEntryDay(entry)));
}

function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function percentile95Of(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil(0.95 * sorted.length));
  return sorted[rank - 1];
}

function sumNullable(
  days: LiveCenterHistoryDay[],
  pick: (day: LiveCenterHistoryDay) => number | null,
): number | null {
  const values = days.map(pick).filter((value): value is number => value !== null);
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0);
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const round2 = (value: number) => Math.round(value * 100) / 100;

export type LiveCenterStatsSummary = {
  range: LiveCenterStatsRangeId;
  days: LiveCenterHistoryDay[];
  recordedDays: number;
  entered: number;
  merged: number;
  removed: number;
  // Merged as a share of entered. Can honestly exceed 100% when pull
  // requests that entered before the range merge inside it.
  mergeRatePct: number | null;
  // Largest open-pull-request snapshot recorded on a day in range.
  // Null when no day reported one — never dressed as a live count.
  maxQueue: number | null;
  queueTime: {
    medianMs: number | null;
    avgMs: number | null;
    p95Ms: number | null;
    samples: number;
    // "entries": real per-pull-request queue times in range.
    // "daily-medians": median of the recorded daily medians, when no
    // entry carried a queue time. Null: nothing recorded.
    source: "entries" | "daily-medians" | null;
  };
  health: {
    exitMerged: number;
    exitRemoved: number;
    removedReasons: { reason: string; count: number }[];
    checksPassed: number | null;
    checksFailed: number | null;
    checksPending: number | null;
    ciFailureRatePct: number | null;
    // Not reported by the board payload yet — honest nulls until the
    // backend records them.
    checkRetries: number | null;
    bisections: number | null;
  };
  throughput: {
    enteredPerDay: number | null;
    mergedPerDay: number | null;
    checksReported: number | null;
    wastedSharePct: number | null;
    maxQueue: number | null;
    // Configured batch size from the rules in force, labelled as
    // configuration — observed average batch is not reported yet.
    batchSize: number | null;
  };
  performance: {
    queueMedianMs: number | null;
    queueAvgMs: number | null;
    queueP95Ms: number | null;
    runtimeMedianMs: number | null;
    // Stage-by-stage time breakdown (capacity / schedule / freeze /
    // CI) is not reported by the board payload yet.
    timeBreakdown: null;
  };
};

export function summarizeStats(
  history: LiveCenterHistory,
  range: LiveCenterStatsRangeId,
  batchSize: number | null = null,
): LiveCenterStatsSummary {
  const days = sliceStatsDays(history.daily, range);
  const recordedDays = days.length;
  const entered = days.reduce((sum, day) => sum + day.entered, 0);
  const merged = days.reduce((sum, day) => sum + day.merged, 0);
  const removed = days.reduce((sum, day) => sum + day.removed, 0);

  const openSnapshots = days
    .map((day) => day.openPrs)
    .filter((value): value is number => value !== null);
  const maxQueue = openSnapshots.length === 0 ? null : Math.max(...openSnapshots);

  const mergedEntries = entriesInDays(history.merged, days);
  const removedEntries = entriesInDays(history.removed, days);
  const queueTimes = mergedEntries
    .map((entry) => entry.queueTimeMs)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const dailyMedians = days
    .map((day) => day.queueTimeMedianMs)
    .filter((value): value is number => value !== null);
  const queueTime =
    queueTimes.length > 0
      ? {
          medianMs: medianOf(queueTimes),
          avgMs: Math.round(queueTimes.reduce((sum, value) => sum + value, 0) / queueTimes.length),
          p95Ms: percentile95Of(queueTimes),
          samples: queueTimes.length,
          source: "entries" as const,
        }
      : dailyMedians.length > 0
        ? {
            medianMs: medianOf(dailyMedians),
            avgMs: null,
            p95Ms: null,
            samples: dailyMedians.length,
            source: "daily-medians" as const,
          }
        : { medianMs: null, avgMs: null, p95Ms: null, samples: 0, source: null };

  const checksPassed = sumNullable(days, (day) => day.checksPassed);
  const checksFailed = sumNullable(days, (day) => day.checksFailed);
  const checksPending = sumNullable(days, (day) => day.checksPending);
  const decided =
    checksPassed !== null && checksFailed !== null ? checksPassed + checksFailed : null;
  const checksReported =
    checksPassed === null && checksFailed === null && checksPending === null
      ? null
      : (checksPassed ?? 0) + (checksFailed ?? 0) + (checksPending ?? 0);

  const reasonCounts = new Map<string, number>();
  for (const entry of removedEntries) {
    const reason = entry.reason.trim() || "No reason recorded";
    reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
  }
  const removedReasons = [...reasonCounts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));

  const runtimeMedians = days
    .map((day) => day.runtimeMedianMs)
    .filter((value): value is number => value !== null);

  return {
    range,
    days,
    recordedDays,
    entered,
    merged,
    removed,
    mergeRatePct: entered > 0 ? round1((merged / entered) * 100) : null,
    maxQueue,
    queueTime,
    health: {
      exitMerged: merged,
      exitRemoved: removed,
      removedReasons,
      checksPassed,
      checksFailed,
      checksPending,
      ciFailureRatePct:
        decided !== null && decided > 0 && checksFailed !== null
          ? round1((checksFailed / decided) * 100)
          : null,
      checkRetries: null,
      bisections: null,
    },
    throughput: {
      enteredPerDay: recordedDays > 0 ? round2(entered / recordedDays) : null,
      mergedPerDay: recordedDays > 0 ? round2(merged / recordedDays) : null,
      checksReported,
      wastedSharePct: null,
      maxQueue,
      batchSize:
        typeof batchSize === "number" && Number.isFinite(batchSize) && batchSize > 0
          ? Math.floor(batchSize)
          : null,
    },
    performance: {
      queueMedianMs: queueTime.medianMs,
      queueAvgMs: queueTime.avgMs,
      queueP95Ms: queueTime.p95Ms,
      runtimeMedianMs: medianOf(runtimeMedians),
      timeBreakdown: null,
    },
  };
}

// --- Capacity reference lines + range drill-to-PRs ----------------
// Reference lines are drawn only from real values: the configured
// batch size (one full batch of merges) and the observed average
// merges per recorded day in range. A merges-per-day capacity figure
// is not reported by the board, so none is invented or labelled as
// one.

export type LiveCenterStatsReferenceLine = {
  kind: "batch-capacity" | "average-merges";
  label: string;
  value: number;
};

export function statsReferenceLines(
  summary: LiveCenterStatsSummary,
): LiveCenterStatsReferenceLine[] {
  const lines: LiveCenterStatsReferenceLine[] = [];
  if (summary.throughput.batchSize !== null) {
    lines.push({
      kind: "batch-capacity",
      label: `Capacity reference — one full batch (${summary.throughput.batchSize} merges)`,
      value: summary.throughput.batchSize,
    });
  }
  if (summary.throughput.mergedPerDay !== null && summary.recordedDays > 0) {
    lines.push({
      kind: "average-merges",
      label: `Average merges per recorded day (${summary.throughput.mergedPerDay})`,
      value: summary.throughput.mergedPerDay,
    });
  }
  return lines;
}

export type LiveCenterStatsDrill = {
  // The day drilled into, or "" for the whole selected range.
  day: string;
  merged: LiveCenterHistoryEntry[];
  removed: LiveCenterHistoryEntry[];
};

const byTime = (a: LiveCenterHistoryEntry, b: LiveCenterHistoryEntry) =>
  a.at.localeCompare(b.at);

// The exact recorded pull requests behind one day's bars: merged and
// dequeued entries stamped that day. Entered pull requests are not
// listed — the payload carries daily entered counts, not an entered
// list — and the panel says so.
export function drillForDay(
  history: LiveCenterHistory,
  day: string,
): LiveCenterStatsDrill {
  const onDay = (entries: LiveCenterHistoryEntry[]) =>
    entries.filter((entry) => historyEntryDay(entry) === day).sort(byTime);
  return { day, merged: onDay(history.merged), removed: onDay(history.removed) };
}

export function drillForDays(
  history: LiveCenterHistory,
  days: LiveCenterHistoryDay[],
): LiveCenterStatsDrill {
  return {
    day: "",
    merged: entriesInDays(history.merged, days).sort(byTime),
    removed: entriesInDays(history.removed, days).sort(byTime),
  };
}

// --- CSV export of the shown data ---------------------------------
// The export carries exactly what the Statistics tab shows for the
// selected range: KPI row, the three groups, and the day-by-day
// rows. A field the board does not report exports as "not reported"
// — the same honest label the panels show, never a blank that could
// be read as zero and never an invented number.

function csvCell(value: string | number | null): string {
  const text = value === null ? "not reported" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvRow(cells: (string | number | null)[]): string {
  return cells.map(csvCell).join(",");
}

export function statsCsvFilename(repoLabel: string, range: LiveCenterStatsRangeId): string {
  const repo = repoLabel.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "repository";
  return `live-center-statistics-${repo}-${range}.csv`;
}

export function buildStatsCsv(
  summary: LiveCenterStatsSummary,
  repoLabel: string,
  formatDuration: (ms: number) => string,
): string {
  const duration = (ms: number | null) => (ms === null ? null : formatDuration(ms));
  const lines: string[] = [
    csvRow(["Live Center statistics"]),
    csvRow(["Repository", repoLabel]),
    csvRow(["Range", statsRangeLabel(summary.range)]),
    csvRow(["Recorded days in range", summary.recordedDays]),
    "",
    csvRow(["Entered", summary.entered]),
    csvRow(["Merged", summary.merged]),
    csvRow(["Dequeued", summary.removed]),
    csvRow(["Merge rate %", summary.mergeRatePct]),
    csvRow(["Max queue (largest recorded open snapshot)", summary.maxQueue]),
    csvRow(["Median queue time", duration(summary.queueTime.medianMs)]),
    csvRow(["Queue time samples", summary.queueTime.samples]),
    "",
    csvRow(["Queue health"]),
    csvRow(["CI failure rate %", summary.health.ciFailureRatePct]),
    csvRow(["Checks passed", summary.health.checksPassed]),
    csvRow(["Checks failed", summary.health.checksFailed]),
    csvRow(["Checks pending", summary.health.checksPending]),
    csvRow(["Check retries", summary.health.checkRetries]),
    csvRow(["Bisections", summary.health.bisections]),
    ...summary.health.removedReasons.map((entry) =>
      csvRow([`Exit reason: ${entry.reason}`, entry.count]),
    ),
    "",
    csvRow(["Throughput"]),
    csvRow(["Merges per recorded day", summary.throughput.mergedPerDay]),
    csvRow(["Entered per recorded day", summary.throughput.enteredPerDay]),
    csvRow(["Checks reported", summary.throughput.checksReported]),
    csvRow(["Wasted share %", summary.throughput.wastedSharePct]),
    csvRow(["Batch size (configured)", summary.throughput.batchSize]),
    ...statsReferenceLines(summary).map((line) => csvRow([line.label, line.value])),
    "",
    csvRow(["Performance"]),
    csvRow(["Queue time median", duration(summary.performance.queueMedianMs)]),
    csvRow(["Queue time average", duration(summary.performance.queueAvgMs)]),
    csvRow(["Queue time p95", duration(summary.performance.queueP95Ms)]),
    csvRow(["CI runtime median", duration(summary.performance.runtimeMedianMs)]),
    csvRow(["Stage time breakdown (capacity/schedule/freeze/CI)", null]),
    "",
    csvRow([
      "Day", "Entered", "Merged", "Dequeued", "Merge rate %",
      "Median queue time", "Open PRs", "Failing PRs",
      "Checks passed", "Checks failed", "Checks pending",
      "Median check runtime",
    ]),
    ...summary.days.map((day) =>
      csvRow([
        day.day, day.entered, day.merged, day.removed, day.mergedRatePct,
        duration(day.queueTimeMedianMs), day.openPrs, day.failingPrs,
        day.checksPassed, day.checksFailed, day.checksPending,
        duration(day.runtimeMedianMs),
      ]),
    ),
  ];
  return `${lines.join("\n")}\n`;
}
