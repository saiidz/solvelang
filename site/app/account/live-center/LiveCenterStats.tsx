"use client";

// Statistics for the approved Merge Governance console: the
// Overview carries the period cards and the 14-day entered-vs-merged
// chart immediately, while the Statistics tab carries the approved
// form — range control, KPI row, Queue health / Throughput /
// Performance groups, and the day-by-day table. Until history
// accumulates, the panels say so — recording started with queue
// history, and nothing is back-filled or estimated.

import { createContext, useContext, useState } from "react";

import type {
  LiveCenterBoardView,
  LiveCenterHistoryDay,
  LiveCenterHistoryEntry,
} from "@/app/account/core/live-center";
import { formatDurationMs } from "@/app/account/core/live-center";
import type {
  LiveCenterStatsDrill,
  LiveCenterStatsRangeId,
  LiveCenterStatsReferenceLine,
  LiveCenterStatsSummary,
} from "@/app/account/core/live-center-stats";
import {
  LIVE_CENTER_STATS_DEFAULT_RANGE,
  LIVE_CENTER_STATS_RANGES,
  buildStatsCsv,
  drillForDay,
  drillForDays,
  statsCsvFilename,
  statsRangeLabel,
  statsReferenceLines,
  summarizeStats,
} from "@/app/account/core/live-center-stats";
import { LC_PANEL } from "@/app/account/live-center/LiveCenterPrRows";
// The entered-vs-merged chart and the day-by-day table keep their
// established call shape (daily + days). The Statistics tab supplies
// capacity reference lines and drill handlers through this context;
// the Overview renders both without it and gets the plain chart.
const StatsChartContext = createContext<{
  referenceLines: LiveCenterStatsReferenceLine[];
  selectedDay: string;
  onSelectDay: (day: string) => void;
} | null>(null);

function Sparkline({
  values,
  label,
  hasHistory,
}: {
  values: (number | null)[];
  label: string;
  hasHistory: boolean;
}) {
  const nums = values.filter((value): value is number => value !== null);
  if (nums.length < 2) {
    // A card with a real value (or recorded days behind it) never claims
    // "no history yet" beside that value — its own note explains it. The
    // empty-history note is only for cards with nothing recorded at all.
    if (hasHistory) return <div aria-hidden="true" className="mt-2 h-7" />;
    return (
      <p className="mt-2 text-xs text-muted">
        No history yet — recording starts with the queue-history addition; the first points
        appear as pull requests enter, merge, and leave the queue.
      </p>
    );
  }
  const width = 120;
  const height = 28;
  const max = Math.max(...nums, 1);
  const min = Math.min(...nums, 0);
  const span = max - min || 1;
  const stepX = width / (values.length - 1);
  const points: string[] = [];
  values.forEach((value, index) => {
    if (value === null) return;
    const x = (index * stepX).toFixed(1);
    const y = (height - 3 - ((value - min) / span) * (height - 6)).toFixed(1);
    points.push(`${x},${y}`);
  });
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mt-2 h-7 w-full text-accent"
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <polyline points={points.join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

type StatCard = {
  title: string;
  value: string;
  series: (number | null)[];
  seriesLabel: string;
  note: string;
  // True when recorded days (or a live value) stand behind the card, so a
  // short series must not print the empty-history note beside the value.
  hasHistory: boolean;
};

function StatGroup({
  title,
  cards,
  gridClassName = "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4",
}: {
  title: string;
  cards: StatCard[];
  gridClassName?: string;
}) {
  return (
    <div>
      {title ? (
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{title}</h3>
      ) : null}
      <div className={gridClassName}>
        {cards.map((card) => (
          <div key={card.title} className={LC_PANEL}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{card.title}</p>
            <p className="mt-1 text-2xl font-semibold text-ink">{card.value}</p>
            <Sparkline values={card.series} label={`${card.title}, last 14 days`} hasHistory={card.hasHistory} />
            <p className="mt-2 text-xs leading-relaxed text-muted">{card.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const pct = (value: number | null) => (value === null ? "—" : `${value}%`);

// Merges can outnumber entries inside a window when pull requests that
// entered before it land inside it (queue carry-over) — the rate then
// honestly exceeds 100% and says why, instead of being capped.
const OVER_100_NOTE =
  " Above 100% when pull requests that entered before the window merge inside it.";
const num = (value: number | null) => (value === null ? "—" : String(value));


function EnteredVsMergedChart({
  daily,
  days,
  referenceLines: referenceLinesProp,
  selectedDay: selectedDayProp,
  onSelectDay: onSelectDayProp,
}: {
  daily: LiveCenterHistoryDay[];
  days: number;
  referenceLines?: LiveCenterStatsReferenceLine[];
  selectedDay?: string;
  onSelectDay?: (day: string) => void;
}) {
  const chartContext = useContext(StatsChartContext);
  const referenceLines = referenceLinesProp ?? chartContext?.referenceLines ?? [];
  const selectedDay = selectedDayProp ?? chartContext?.selectedDay ?? "";
  const onSelectDay = onSelectDayProp ?? chartContext?.onSelectDay;
  const entered = daily.reduce((sum, day) => sum + day.entered, 0);
  const merged = daily.reduce((sum, day) => sum + day.merged, 0);
  const lineMax = Math.max(0, ...referenceLines.map((line) => Math.ceil(line.value)));
  const max = Math.max(1, lineMax, ...daily.flatMap((day) => [day.entered, day.merged]));
  return (
    <div className={LC_PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-ink">Entered vs merged</h3>
          <p className="mt-1 text-sm text-muted">
            Daily queue entries and merges over {days} recorded {days === 1 ? "day" : "days"}.
            {onSelectDay ? " Tap a day's bars to drill into that day's pull requests." : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-medium text-body">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-accent" /> Entered
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-success" /> Merged
          </span>
          {referenceLines.map((line) => (
            <span key={line.kind} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`w-5 border-t-2 border-dashed ${
                  line.kind === "batch-capacity" ? "border-accent" : "border-muted"
                }`}
              />
              {line.label}
            </span>
          ))}
        </div>
      </div>
      {daily.length === 0 ? (
        <div
          role="img"
          aria-label={`Entered versus merged: no recorded days yet, entered 0, merged 0`}
          className="mt-4 flex h-36 items-end border-b border-line"
        >
          <p className="pb-3 text-sm text-muted">
            No recorded days yet — entered 0 · merged 0. The chart fills in as pull requests
            enter and merge; nothing is back-filled.
          </p>
        </div>
      ) : (
        <>
          <div className="relative mt-4">
            <div
              role="img"
              aria-label={`Entered versus merged over ${days} recorded days: ${entered} entered, ${merged} merged${referenceLines.map((line) => `; ${line.label}`).join("")}`}
              className="flex h-36 items-end gap-1 border-b border-line"
            >
              {daily.map((day, index) => {
                const bars = (
                  <>
                    <span
                      aria-hidden="true"
                      className={`w-1/2 max-w-3 rounded-t ${day.entered > 0 ? "bg-accent" : "bg-line"}`}
                      style={{ height: `${Math.max(1, (day.entered / max) * 100)}%` }}
                    />
                    <span
                      aria-hidden="true"
                      className={`w-1/2 max-w-3 rounded-t ${day.merged > 0 ? "bg-success" : "bg-line"}`}
                      style={{ height: `${Math.max(1, (day.merged / max) * 100)}%` }}
                    />
                  </>
                );
                const className = `flex h-full min-w-0 flex-1 items-end justify-center gap-[2px] rounded-t ${
                  selectedDay && day.day === selectedDay
                    ? "bg-accent-soft outline outline-1 outline-accent"
                    : ""
                }`;
                const title = `${day.day || `Day ${index + 1}`}: ${day.entered} entered, ${day.merged} merged`;
                return onSelectDay && day.day ? (
                  <button
                    key={`${day.day}-${index}`}
                    type="button"
                    title={title}
                    aria-label={`Drill into ${day.day}: ${day.entered} entered, ${day.merged} merged`}
                    aria-pressed={selectedDay === day.day}
                    onClick={() => onSelectDay(day.day)}
                    className={`${className} min-h-11 cursor-pointer`}
                  >
                    {bars}
                  </button>
                ) : (
                  <div key={`${day.day || "day"}-${index}`} title={title} className={className}>
                    {bars}
                  </div>
                );
              })}
            </div>
            {referenceLines.map((line) => (
              <div
                key={line.kind}
                aria-hidden="true"
                className={`pointer-events-none absolute right-0 left-0 border-t-2 border-dashed ${
                  line.kind === "batch-capacity" ? "border-accent" : "border-muted"
                }`}
                style={{ bottom: `${Math.min(100, (line.value / max) * 100)}%` }}
              >
                <span className="absolute right-0 top-1 max-w-full truncate rounded-full bg-panel px-2 py-0.5 text-[11px] font-medium text-muted">
                  {line.kind === "batch-capacity"
                    ? `Capacity ${line.value}`
                    : `Avg ${line.value}/day`}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between gap-3 text-xs text-muted">
            <span>{daily[0]?.day || "First recorded day"}</span>
            <span>{daily[daily.length - 1]?.day || "Latest recorded day"}</span>
          </div>
          {referenceLines.length > 0 ? (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Dashed lines are reference lines from real values only: one full batch at the
              configured batch size, and the observed average merges per recorded day. A
              merges-per-day capacity figure is not reported by the board, so none is drawn
              as one.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}


export function OverviewStatistics({ board }: { board: LiveCenterBoardView }) {
  const daily = board.history.daily;
  const period = board.history.period;
  const days = period.days || 14;
  const mergeRate =
    period.entered > 0 ? Math.round((period.merged / period.entered) * 1000) / 10 : null;
  const latestMedian =
    [...daily].reverse().find((day) => day.queueTimeMedianMs !== null)?.queueTimeMedianMs ?? null;
  const hasHistory = daily.length > 0;
  const cards: StatCard[] = [
    {
      title: "Entered",
      value: String(period.entered),
      series: daily.map((day) => day.entered),
      seriesLabel: "Pull requests entering the queue per day",
      note: `Entered the queue in the last ${days} days.`,
      hasHistory,
    },
    {
      title: "Merged",
      value: String(period.merged),
      series: daily.map((day) => day.merged),
      seriesLabel: "Pull requests merged per day",
      note: `Merged in the last ${days} days.`,
      hasHistory,
    },
    {
      title: "Removed",
      value: String(period.removed),
      series: daily.map((day) => day.removed),
      seriesLabel: "Pull requests removed from the queue per day",
      note: `Left without merging in the last ${days} days.`,
      hasHistory,
    },
    {
      title: "Merge rate",
      value: pct(mergeRate),
      series: daily.map((day) => day.mergedRatePct),
      seriesLabel: "Share of entered pull requests that merged, per day",
      note:
        mergeRate === null
          ? "No pull requests entered in this period yet, so there is no rate to report."
          : `Merged as a share of entered over the last ${days} days.${
              mergeRate > 100 ? OVER_100_NOTE : ""
            }`,
      hasHistory,
    },
    {
      title: "Median queue time",
      value: latestMedian !== null ? formatDurationMs(latestMedian) : "—",
      series: daily.map((day) => day.queueTimeMedianMs),
      seriesLabel: "Median time from entering the queue to merging, per day",
      note:
        latestMedian === null
          ? "No merged pull request has a recorded queue time yet."
          : "Latest recorded daily median, from entering the queue to merging.",
      hasHistory,
    },
  ];

  return (
    <section aria-label="Statistics overview" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Statistics</p>
          <h2 className="mt-1 text-lg font-bold text-ink">Last {days} days</h2>
        </div>
        <p className="text-sm text-muted">Full day-by-day detail stays in the Statistics tab.</p>
      </div>
      <StatGroup
        title=""
        cards={cards}
        gridClassName="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5"
      />
      <EnteredVsMergedChart daily={daily} days={days} />
    </section>
  );
}

function DayByDayTable({ daily }: { daily: LiveCenterHistoryDay[] }) {
  const chartContext = useContext(StatsChartContext);
  const hasRecordedDay = daily.some(
    (day) =>
      day.entered > 0 ||
      day.merged > 0 ||
      day.removed > 0 ||
      day.openPrs !== null ||
      day.checksPassed !== null ||
      day.checksFailed !== null ||
      day.checksPending !== null,
  );
  const duration = (value: number | null) =>
    value === null ? "—" : formatDurationMs(value);
  const columns = [
    "Day",
    "Entered",
    "Merged",
    "Removed",
    "Merge rate",
    "Median queue time",
    "Open PRs",
    "Failing PRs",
    "Checks passed",
    "Checks failed",
    "Checks pending",
    "Median check runtime",
    ...(chartContext ? ["PRs"] : []),
  ];

  return (
    <div className={LC_PANEL}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-semibold text-ink">Day by day</h3>
          <p className="mt-1 text-sm text-muted">
            Queue events and the latest board snapshot recorded for each day.
          </p>
        </div>
        <p className="text-xs text-muted">— means not recorded for that day.</p>
      </div>
      {daily.length === 0 || !hasRecordedDay ? (
        <p className="mt-4 text-sm text-muted">
          No recorded days yet. This table fills in as pull requests enter, merge, and leave
          the queue; nothing is back-filled or estimated.
        </p>
      ) : null}
      {daily.some((day) => (day.mergedRatePct ?? 0) > 100) ? (
        <p className="mt-3 text-xs leading-relaxed text-muted">
          A daily merge rate can exceed 100%.{OVER_100_NOTE}
        </p>
      ) : null}
      {daily.length > 0 ? (
        <div className="mt-4 max-w-full overflow-x-auto rounded-2xl border border-line">
          <table className="min-w-[980px] w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Merge Governance statistics by day: entered, merged, removed, merge rate, median
              queue time, open and failing pull requests, check totals, and median check runtime.
            </caption>
            <thead className="bg-panel-inset text-xs uppercase tracking-wide text-muted">
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col" className="whitespace-nowrap px-2 py-2 font-semibold">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {daily.map((day, index) => (
                <tr key={`${day.day || "day"}-${index}`} className="border-t border-line text-body">
                  <th scope="row" className="whitespace-nowrap px-2 py-2 font-mono font-semibold text-ink">
                    {day.day || `Day ${index + 1}`}
                  </th>
                  <td className="px-2 py-2">{day.entered}</td>
                  <td className="px-2 py-2">{day.merged}</td>
                  <td className="px-2 py-2">{day.removed}</td>
                  <td className="px-2 py-2">{pct(day.mergedRatePct)}</td>
                  <td className="whitespace-nowrap px-2 py-2">{duration(day.queueTimeMedianMs)}</td>
                  <td className="px-2 py-2">{num(day.openPrs)}</td>
                  <td className="px-2 py-2">{num(day.failingPrs)}</td>
                  <td className="px-2 py-2">{num(day.checksPassed)}</td>
                  <td className="px-2 py-2">{num(day.checksFailed)}</td>
                  <td className="px-2 py-2">{num(day.checksPending)}</td>
                  <td className="whitespace-nowrap px-2 py-2">{duration(day.runtimeMedianMs)}</td>
                  {chartContext ? (
                    <td className="px-2 py-2">
                      <button
                        type="button"
                        disabled={!day.day}
                        aria-label={day.day ? `Drill into ${day.day} pull requests` : "Day not recorded"}
                        aria-pressed={chartContext.selectedDay === day.day}
                        onClick={() => day.day && chartContext.onSelectDay(day.day)}
                        className="min-h-11 rounded-xl border border-line bg-panel px-3 text-sm font-medium text-body transition hover:bg-panel-alt disabled:opacity-50"
                      >
                        PRs
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}



// --- Approved Statistics form (Dec 23, 2026) ----------------------
// Range control drives every panel below: KPI row, entered-vs-merged
// chart, PR flow, check results, where queue time goes, wasted runs,
// and the Queue health / Throughput / Performance groups. Every
// number comes from summarizeStats over real board history; a panel
// whose fields the payload does not report yet renders an honest
// empty state naming the missing data.

function RangeControl({
  range,
  onRange,
  recordedDays,
  repoLabel,
}: {
  range: LiveCenterStatsRangeId;
  onRange: (range: LiveCenterStatsRangeId) => void;
  recordedDays: number;
  repoLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Statistics range"
        className="inline-flex flex-wrap gap-1 rounded-full border border-line bg-panel p-1"
      >
        {LIVE_CENTER_STATS_RANGES.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={range === entry.id}
            onClick={() => onRange(entry.id)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${
              range === entry.id
                ? "bg-accent-solid text-on-accent"
                : "text-body hover:bg-panel-alt"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <span className="rounded-full border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted">
        Repo scope: {repoLabel}
      </span>
      <span className="text-xs text-muted">
        {recordedDays} recorded {recordedDays === 1 ? "day" : "days"} in range
      </span>
    </div>
  );
}

function KpiRow({ summary }: { summary: LiveCenterStatsSummary }) {
  const rangeText = statsRangeLabel(summary.range);
  const cards = [
    {
      title: "Entered",
      value: String(summary.entered),
      note: `Entered the queue, ${rangeText}.`,
    },
    {
      title: "Merged",
      value: String(summary.merged),
      note:
        summary.mergeRatePct === null
          ? `Merged, ${rangeText}. No pull requests entered, so there is no rate yet.`
          : `Rate ${summary.mergeRatePct}% of entered.${summary.mergeRatePct > 100 ? OVER_100_NOTE : ""}`,
    },
    {
      title: "Max queue",
      value: num(summary.maxQueue),
      note:
        summary.maxQueue === null
          ? "No open-pull-request snapshot recorded in range yet."
          : "Largest open-pull-request snapshot recorded on a day in range.",
    },
    {
      title: "Queue time",
      value:
        summary.queueTime.medianMs !== null
          ? formatDurationMs(summary.queueTime.medianMs)
          : "—",
      note:
        summary.queueTime.source === "entries"
          ? `Median of ${summary.queueTime.samples} merged pull requests in range.`
          : summary.queueTime.source === "daily-medians"
            ? "Median of the recorded daily medians; per-pull-request times not recorded yet."
            : "No merged pull request has a recorded queue time yet.",
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {cards.map((card) => (
        <div key={card.title} className={LC_PANEL}>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            {card.title}
          </p>
          <p className="mt-1 text-3xl font-bold text-ink">{card.value}</p>
          <p className="mt-2 text-xs leading-relaxed text-muted">{card.note}</p>
        </div>
      ))}
    </div>
  );
}

function PrFlow({ summary }: { summary: LiveCenterStatsSummary }) {
  const stages = [
    { label: "Entered", value: summary.entered, dot: "bg-accent" },
    { label: "Merged", value: summary.merged, dot: "bg-success" },
    { label: "Dequeued", value: summary.removed, dot: "bg-danger" },
  ];
  return (
    <div className={LC_PANEL}>
      <h3 className="font-semibold text-ink">
        {summary.range === "7d"
          ? "PR flow · last 7 days"
          : `PR flow · ${statsRangeLabel(summary.range)}`}
      </h3>
      <div className="mt-4 grid grid-cols-1 items-stretch gap-3 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-center">
        {stages.map((stage, index) => (
          <div key={stage.label} className="contents">
            {index > 0 ? (
              <span aria-hidden="true" className="hidden text-muted sm:block">
                →
              </span>
            ) : null}
            <div className="rounded-full border border-line bg-panel-inset px-4 py-4 text-center">
              <span
                aria-hidden="true"
                className={`mx-auto block h-2.5 w-2.5 rounded-full ${stage.dot}`}
              />
              <p className="mt-1 text-2xl font-bold text-ink">{stage.value}</p>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                {stage.label}
              </p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        {summary.throughput.mergedPerDay !== null
          ? `Throughput ${summary.throughput.mergedPerDay} merges per recorded day. `
          : ""}
        {summary.mergeRatePct !== null
          ? `Merge rate ${summary.mergeRatePct}%.${summary.mergeRatePct > 100 ? OVER_100_NOTE : ""} `
          : ""}
        {summary.health.ciFailureRatePct !== null
          ? `CI failure rate ${summary.health.ciFailureRatePct}%.`
          : "CI failure rate is not reported for these days yet."}
      </p>
    </div>
  );
}

function CheckResults({ summary }: { summary: LiveCenterStatsSummary }) {
  const { checksPassed, checksFailed, checksPending, ciFailureRatePct } = summary.health;
  const total = summary.throughput.checksReported;
  const decided =
    checksPassed !== null && checksFailed !== null ? checksPassed + checksFailed : null;
  const passedShare =
    decided !== null && decided > 0 && checksPassed !== null
      ? checksPassed / decided
      : null;
  const circumference = 2 * Math.PI * 42;
  return (
    <div className={LC_PANEL}>
      <h3 className="font-semibold text-ink">
        {summary.range === "7d"
          ? "Check results · last 7 days"
          : `Check results · ${statsRangeLabel(summary.range)}`}
      </h3>
      {total === null ? (
        <p className="mt-3 text-sm text-muted">
          No data yet — the board history does not report checks passed, failed, or pending
          for these days. Nothing is estimated or back-filled.
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 100 100" className="h-28 w-28 -rotate-90" role="img"
              aria-label={`Check results: ${total} checks reported, ${checksPassed ?? "not reported"} succeeded, ${checksFailed ?? "not reported"} failed, ${checksPending ?? "not reported"} pending`}>
              <circle cx="50" cy="50" r="42" fill="none" strokeWidth="11" className="stroke-line" />
              {passedShare !== null ? (
                <circle
                  cx="50" cy="50" r="42" fill="none" strokeWidth="11"
                  className="stroke-success"
                  strokeDasharray={`${passedShare * circumference} ${circumference}`}
                />
              ) : null}
              {passedShare !== null && checksFailed !== null && decided !== null && decided > 0 ? (
                <circle
                  cx="50" cy="50" r="42" fill="none" strokeWidth="11"
                  className="stroke-danger"
                  strokeDasharray={`${(checksFailed / decided) * circumference} ${circumference}`}
                  strokeDashoffset={-passedShare * circumference}
                />
              ) : null}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-ink">{total}</span>
              <span className="w-16 text-center text-[11px] leading-tight text-muted">checks reported</span>
            </div>
          </div>
          <ul className="min-w-0 space-y-1.5 text-sm text-body">
            <li>
              <span aria-hidden="true" className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-success" />
              Succeeded · {checksPassed === null ? "not reported" : checksPassed}
            </li>
            <li>
              <span aria-hidden="true" className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-danger" />
              Failed · {checksFailed === null ? "not reported" : checksFailed}
              {ciFailureRatePct !== null ? ` (${ciFailureRatePct}% of decided)` : ""}
            </li>
            <li>
              <span aria-hidden="true" className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-muted" />
              Pending · {checksPending === null ? "not reported" : checksPending}
            </li>
            <li className="text-xs text-muted">{statsRangeLabel(summary.range)}</li>
          </ul>
        </div>
      )}
    </div>
  );
}

function WhereQueueTimeGoes({ summary }: { summary: LiveCenterStatsSummary }) {
  const queueMs = summary.performance.queueMedianMs;
  const runtimeMs = summary.performance.runtimeMedianMs;
  const waitMs =
    queueMs !== null && runtimeMs !== null ? Math.max(0, queueMs - runtimeMs) : null;
  const totalMs = queueMs !== null && runtimeMs !== null ? Math.max(queueMs, runtimeMs) : null;
  return (
    <div className={LC_PANEL}>
      <h3 className="font-semibold text-ink">
        {summary.range === "7d"
          ? "Where queue time goes · last 7 days"
          : `Where queue time goes · ${statsRangeLabel(summary.range)}`}
      </h3>
      {queueMs === null && runtimeMs === null ? (
        <p className="mt-3 text-sm text-muted">
          No data yet — no queue-time or check-runtime median recorded in range, so there is
          no honest split to show.
        </p>
      ) : (
        <>
          {totalMs !== null && waitMs !== null && runtimeMs !== null && totalMs > 0 ? (
            <div
              role="img"
              aria-label={`Queue time split: waiting ${formatDurationMs(waitMs)}, check runtime ${formatDurationMs(runtimeMs)}`}
              className="mt-4 flex h-4 overflow-hidden rounded-full bg-panel-alt"
            >
              <span className="block h-full bg-accent" style={{ width: `${(waitMs / totalMs) * 100}%` }} />
              <span className="block h-full bg-success" style={{ width: `${(runtimeMs / totalMs) * 100}%` }} />
            </div>
          ) : null}
          <ul className="mt-3 space-y-1.5 text-sm text-body">
            <li>
              <span aria-hidden="true" className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-accent" />
              Waiting before and between checks ·{" "}
              {waitMs !== null ? formatDurationMs(waitMs) : "not reported"}
            </li>
            <li>
              <span aria-hidden="true" className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-success" />
              Check runtime (median) ·{" "}
              {runtimeMs !== null ? formatDurationMs(runtimeMs) : "not reported"}
            </li>
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Median queue time {queueMs !== null ? formatDurationMs(queueMs) : "not reported"}.
            Waiting is queue time minus median check runtime — a derived split, labelled as
            such. A finer stage-by-stage breakdown (capacity, schedule, freeze, CI) is not
            reported by the board yet; see Performance below.
          </p>
        </>
      )}
    </div>
  );
}

function WastedRuns({ summary }: { summary: LiveCenterStatsSummary }) {
  return (
    <div className={LC_PANEL}>
      <h3 className="font-semibold text-ink">
        {summary.range === "7d"
          ? <>Wasted runs &amp; throughput · last 7 days</>
          : `Wasted runs & throughput · ${statsRangeLabel(summary.range)}`}
      </h3>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <p className="text-2xl font-bold text-ink">—</p>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Wasted runs
          </p>
        </div>
        <div>
          <p className="text-2xl font-bold text-ink">
            {summary.throughput.mergedPerDay !== null
              ? `${summary.throughput.mergedPerDay}/day`
              : "—"}
          </p>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Throughput
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Wasted runs — re-runs and split-batch repeats — are not reported in board history
        yet, so no wasted-run number or share is shown until the payload carries one.
        Throughput beside it is real merges per recorded day.
      </p>
    </div>
  );
}

function GroupMetric({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  return (
    <div className="min-w-0">
      <p className="break-words text-xl font-bold text-ink">{value}</p>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
    </div>
  );
}

function StatsGroups({ summary }: { summary: LiveCenterStatsSummary }) {
  const { health, throughput, performance } = summary;
  const exits = health.exitMerged + health.exitRemoved;
  const mergedShare = exits > 0 ? (health.exitMerged / exits) * 100 : null;
  const maxMergedDay = Math.max(1, ...summary.days.map((day) => day.merged));
  const duration = (value: number | null) =>
    value === null ? "—" : formatDurationMs(value);
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      <div className={LC_PANEL}>
        <h3 className="font-semibold text-ink">Queue health</h3>
        {mergedShare !== null ? (
          <div
            role="img"
            aria-label={`Queue exits: ${health.exitMerged} merged, ${health.exitRemoved} dequeued`}
            className="mt-3 flex h-3 overflow-hidden rounded-full bg-panel-alt"
          >
            <span className="block h-full bg-success" style={{ width: `${mergedShare}%` }} />
            <span className="block h-full bg-danger" style={{ width: `${100 - mergedShare}%` }} />
          </div>
        ) : null}
        <p className="mt-2 text-xs text-muted">
          Merged · {health.exitMerged} &nbsp; Dequeued · {health.exitRemoved}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <GroupMetric value={pct(health.ciFailureRatePct)} label="CI failure rate" />
          <GroupMetric value="—" label="Check retries" />
          <GroupMetric value="—" label="Bisections" />
        </div>
        {health.removedReasons.length > 0 ? (
          <ul className="mt-3 space-y-1 text-sm text-body">
            {health.removedReasons.map((entry) => (
              <li key={entry.reason} className="flex flex-wrap justify-between gap-2">
                <span className="min-w-0 break-words">Exit: {entry.reason}</span>
                <span className="font-mono font-semibold text-ink">{entry.count}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Exit reasons are the recorded dequeue reasons in range (individual entries retained in history; the daily dequeued total can be higher). Check retries and batch
          bisections are not recorded by the backend yet — honest empty until they are.
        </p>
      </div>

      <div className={LC_PANEL}>
        <h3 className="font-semibold text-ink">Throughput</h3>
        {summary.days.length > 0 ? (
          <div
            role="img"
            aria-label={`Merged per day, ${statsRangeLabel(summary.range)}: ${summary.days.map((day) => day.merged).join(", ")}`}
            className="mt-3 flex h-12 items-end gap-1"
          >
            {summary.days.map((day, index) => (
              <span
                key={`${day.day || "day"}-${index}`}
                title={`${day.day || `Day ${index + 1}`}: ${day.merged} merged`}
                className={`min-w-0 flex-1 rounded-t ${day.merged > 0 ? "bg-success" : "bg-line"}`}
                style={{ height: `${Math.max(4, (day.merged / maxMergedDay) * 100)}%` }}
              />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">No recorded days in range yet.</p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <GroupMetric
            value={throughput.mergedPerDay !== null ? `${throughput.mergedPerDay}/day` : "—"}
            label="Merges"
          />
          <GroupMetric
            value={throughput.enteredPerDay !== null ? `${throughput.enteredPerDay}/day` : "—"}
            label="Entered"
          />
          <GroupMetric value={num(throughput.batchSize)} label="Batch size (configured)" />
          <GroupMetric value={num(throughput.maxQueue)} label="Max queue" />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Entered vs merged per recorded day. Checks reported in range:{" "}
          {throughput.checksReported === null ? "not reported" : throughput.checksReported};
          wasted share is not reported yet. Batch size is the configured value — observed
          average batch is not recorded yet.
        </p>
      </div>

      <div className={LC_PANEL}>
        <h3 className="font-semibold text-ink">Performance</h3>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <GroupMetric value={duration(performance.queueMedianMs)} label="Median" />
          <GroupMetric value={duration(performance.queueAvgMs)} label="Average" />
          <GroupMetric value={duration(performance.queueP95Ms)} label="p95" />
        </div>
        <div className="mt-4">
          <GroupMetric value={duration(performance.runtimeMedianMs)} label="CI runtime (median)" />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Queue time from entering to merging, {statsRangeLabel(summary.range)}
          {summary.queueTime.source === "entries"
            ? `, from ${summary.queueTime.samples} merged pull requests.`
            : summary.queueTime.source === "daily-medians"
              ? "; average and p95 need per-pull-request times, not recorded yet."
              : "; nothing recorded yet."}{" "}
          The stage-by-stage time breakdown (capacity, schedule, freeze, CI) is not reported
          by the board yet — honest empty until the backend records it.
        </p>
      </div>
    </div>
  );
}


// Drill-down panel: the exact recorded pull requests behind the
// selected day (or the whole range). Merged and dequeued entries are
// listed by number and title; entered pull requests cannot be listed
// because the payload carries daily entered counts, not an entered
// list — the panel says so instead of implying completeness.
function DrillPanel({
  drill,
  rangeLabel,
  onClear,
}: {
  drill: LiveCenterStatsDrill | null;
  rangeLabel: string;
  onClear: () => void;
}) {
  if (!drill) {
    return (
      <div className={LC_PANEL}>
        <h3 className="font-semibold text-ink">Drill-down</h3>
        <p className="mt-1 text-sm text-muted">
          Tap a day&apos;s bars in the chart — or a PRs button in the day-by-day table — to
          list the exact pull requests recorded as merged and dequeued that day.
        </p>
      </div>
    );
  }
  const entryRow = (entry: LiveCenterHistoryEntry, kind: "merged" | "removed") => (
    <li
      key={`${kind}-${entry.number ?? "x"}-${entry.at}`}
      className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line py-2 text-sm first:border-t-0"
    >
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
          kind === "merged"
            ? "bg-success-soft text-success"
            : "bg-danger-soft text-danger"
        }`}
      >
        {kind === "merged" ? "Merged" : "Dequeued"}
      </span>
      <span className="font-mono font-semibold text-ink">
        {entry.number !== null ? `#${entry.number}` : "No number recorded"}
      </span>
      <span className="min-w-0 flex-1 basis-48 break-words text-body">
        {entry.title || "Untitled in the recorded history"}
      </span>
      <span className="text-xs text-muted">
        {entry.at ? entry.at.slice(0, 10) : "date not recorded"}
        {kind === "merged" && entry.queueTimeMs !== null
          ? ` · queue time ${formatDurationMs(entry.queueTimeMs)}`
          : ""}
        {kind === "removed" && entry.reason ? ` · ${entry.reason}` : ""}
      </span>
    </li>
  );
  const total = drill.merged.length + drill.removed.length;
  return (
    <div className={LC_PANEL} aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold text-ink">
          Drill-down — {drill.day || rangeLabel}
        </h3>
        <button
          type="button"
          onClick={onClear}
          className="min-h-11 rounded-xl border border-line bg-panel px-3 text-sm font-medium text-body transition hover:bg-panel-alt"
        >
          Clear drill-down
        </button>
      </div>
      {total === 0 ? (
        <p className="mt-2 text-sm text-muted">
          No merged or dequeued pull requests are recorded for{" "}
          {drill.day || "this range"} in the board history. Daily counts above can still be
          non-zero when individual entries were not retained — nothing is reconstructed.
        </p>
      ) : (
        <ul className="mt-2">
          {drill.merged.map((entry) => entryRow(entry, "merged"))}
          {drill.removed.map((entry) => entryRow(entry, "removed"))}
        </ul>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Entered pull requests are counted per day above but not listed here — the board
        history carries entered counts, not an entered list.
      </p>
    </div>
  );
}

export function LiveCenterStats({ board }: { board: LiveCenterBoardView }) {
  const [range, setRange] = useState<LiveCenterStatsRangeId>(
    LIVE_CENTER_STATS_DEFAULT_RANGE,
  );
  const [drillDay, setDrillDay] = useState<string | null>(null);
  const [drillRange, setDrillRange] = useState(false);
  const batchSize = board.rules?.batchSize ?? board.batch.batchSize ?? null;
  const summary = summarizeStats(board.history, range, batchSize);
  const daily = summary.days;
  const period = { days: summary.recordedDays };
  return (
    <section aria-label="Statistics" className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-accent">
          Merge Governance console
        </p>
        <h2 className="mt-1 text-lg font-bold text-ink">Statistics</h2>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <RangeControl
          range={range}
          onRange={(next) => {
            setRange(next);
            setDrillDay(null);
            setDrillRange(false);
          }}
          recordedDays={summary.recordedDays}
          repoLabel={board.repoLabel}
        />
        <button
          type="button"
          onClick={() => {
            const csv = buildStatsCsv(summary, board.repoLabel, formatDurationMs);
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = statsCsvFilename(board.repoLabel, range);
            link.click();
            URL.revokeObjectURL(url);
          }}
          className="min-h-11 rounded-xl border border-line bg-panel px-4 text-sm font-semibold text-body transition hover:bg-panel-alt"
        >
          Export CSV
        </button>
      </div>
      <p className="text-sm text-muted">
        Range drives every panel below — flow, checks, time, wasted, health, throughput,
        performance. Export CSV downloads exactly the range shown. Every number is real recorded history; where the board does not report
        a field yet, the panel says so instead of estimating.
      </p>
      <KpiRow summary={summary} />
      <StatsChartContext.Provider
        value={{
          referenceLines: statsReferenceLines(summary),
          selectedDay: drillDay ?? "",
          onSelectDay: (day) => {
            setDrillDay(day);
            setDrillRange(false);
          },
        }}
      >
        <div className="space-y-4">
          <EnteredVsMergedChart daily={daily} days={period.days || 14} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={drillRange}
            onClick={() => {
              setDrillRange(true);
              setDrillDay(null);
            }}
            className="min-h-11 rounded-xl border border-line bg-panel px-3 text-sm font-medium text-body transition hover:bg-panel-alt"
          >
            Show all PRs in range
          </button>
        </div>
        <div>
          <DrillPanel
            drill={
              drillDay
                ? drillForDay(board.history, drillDay)
                : drillRange
                  ? drillForDays(board.history, daily)
                  : null
            }
            rangeLabel={statsRangeLabel(range)}
            onClear={() => {
              setDrillDay(null);
              setDrillRange(false);
            }}
          />
        </div>
        <PrFlow summary={summary} />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <CheckResults summary={summary} />
          <WhereQueueTimeGoes summary={summary} />
          <WastedRuns summary={summary} />
        </div>
        <StatsGroups summary={summary} />
        <DayByDayTable daily={daily} />
        </div>
      </StatsChartContext.Provider>
    </section>
  );
}
