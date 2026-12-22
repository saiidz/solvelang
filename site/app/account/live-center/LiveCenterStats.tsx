"use client";

// Statistics for the approved Merge Governance console: the
// Overview carries the period cards and the 14-day entered-vs-merged
// chart immediately, while the Statistics tab keeps the full
// day-by-day queue and check detail. Until history accumulates, the
// cards say so — recording started with queue history, and nothing
// is back-filled or estimated.

import type { LiveCenterBoardView, LiveCenterHistoryDay } from "@/app/account/core/live-center";
import { formatDurationMs, sevenDaySummary } from "@/app/account/core/live-center";
import { LC_PANEL } from "@/app/account/live-center/LiveCenterPrRows";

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


function EnteredVsMergedChart({ daily, days }: { daily: LiveCenterHistoryDay[]; days: number }) {
  const entered = daily.reduce((sum, day) => sum + day.entered, 0);
  const merged = daily.reduce((sum, day) => sum + day.merged, 0);
  const max = Math.max(1, ...daily.flatMap((day) => [day.entered, day.merged]));
  return (
    <div className={LC_PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-ink">Entered vs merged</h3>
          <p className="mt-1 text-sm text-muted">
            Daily queue entries and merges over the last {days} days.
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-medium text-body">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-accent" /> Entered
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-success" /> Merged
          </span>
        </div>
      </div>
      {daily.length === 0 ? (
        <div
          role="img"
          aria-label={`Entered versus merged, last ${days} days: no recorded days yet, entered 0, merged 0`}
          className="mt-4 flex h-36 items-end border-b border-line"
        >
          <p className="pb-3 text-sm text-muted">
            No recorded days yet — entered 0 · merged 0. The chart fills in as pull requests
            enter and merge; nothing is back-filled.
          </p>
        </div>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Entered versus merged, last ${days} days: ${entered} entered, ${merged} merged`}
            className="mt-4 flex h-36 items-end gap-1 border-b border-line"
          >
            {daily.map((day, index) => (
              <div
                key={`${day.day || "day"}-${index}`}
                title={`${day.day || `Day ${index + 1}`}: ${day.entered} entered, ${day.merged} merged`}
                className="flex h-full min-w-0 flex-1 items-end justify-center gap-[2px]"
              >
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
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between gap-3 text-xs text-muted">
            <span>{daily[0]?.day || "First recorded day"}</span>
            <span>{daily[daily.length - 1]?.day || "Latest recorded day"}</span>
          </div>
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
          <table className="min-w-[920px] w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Merge Governance statistics by day: entered, merged, removed, merge rate, median
              queue time, open and failing pull requests, check totals, and median check runtime.
            </caption>
            <thead className="bg-panel-inset text-xs uppercase tracking-wide text-muted">
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {daily.map((day, index) => (
                <tr key={`${day.day || "day"}-${index}`} className="border-t border-line text-body">
                  <th scope="row" className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-ink">
                    {day.day || `Day ${index + 1}`}
                  </th>
                  <td className="px-3 py-2">{day.entered}</td>
                  <td className="px-3 py-2">{day.merged}</td>
                  <td className="px-3 py-2">{day.removed}</td>
                  <td className="px-3 py-2">{pct(day.mergedRatePct)}</td>
                  <td className="whitespace-nowrap px-3 py-2">{duration(day.queueTimeMedianMs)}</td>
                  <td className="px-3 py-2">{num(day.openPrs)}</td>
                  <td className="px-3 py-2">{num(day.failingPrs)}</td>
                  <td className="px-3 py-2">{num(day.checksPassed)}</td>
                  <td className="px-3 py-2">{num(day.checksFailed)}</td>
                  <td className="px-3 py-2">{num(day.checksPending)}</td>
                  <td className="whitespace-nowrap px-3 py-2">{duration(day.runtimeMedianMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}


// Approved Statistics graphics (Dec 16 checklist): four 7-day panels
// from real history fields only. A panel whose fields the payload
// never reported renders an honest empty state naming the missing
// data — never mock numbers.
function BarRows({
  rows,
}: {
  rows: { label: string; value: number | null; display: string; className: string }[];
}) {
  const max = Math.max(1, ...rows.map((row) => row.value ?? 0));
  return (
    <ul className="mt-3 space-y-2">
      {rows.map((row) => (
        <li key={row.label} className="flex items-center gap-3 text-sm">
          <span title={row.label} className="w-40 min-w-0 shrink-0 break-words text-body sm:w-52">{row.label}</span>
          <span aria-hidden="true" className="h-2.5 flex-1 overflow-hidden rounded-full bg-panel-alt">
            {row.value !== null ? (
              <span className={`block h-full ${row.className}`} style={{ width: `${(row.value / max) * 100}%` }} />
            ) : null}
          </span>
          <span className="shrink-0 font-mono font-semibold text-ink">{row.display}</span>
        </li>
      ))}
    </ul>
  );
}

function GraphicsPanels({ board }: { board: LiveCenterBoardView }) {
  const week = sevenDaySummary(board.history);
  const days = week.days;
  const noDays = days.length === 0;
  const emptyNote = (missing: string) => (
    <p className="mt-3 text-sm text-muted">
      No data yet — {missing} Nothing is estimated or back-filled.
    </p>
  );
  const panel = "rounded-3xl border border-line bg-panel p-4 sm:p-5";
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <div className={panel}>
        <h3 className="font-semibold text-ink">PR flow · last 7 days</h3>
        {noDays ? emptyNote("no recorded days of entered/merged/dequeued history yet.") : (
          <BarRows rows={[
            { label: "Entered", value: week.entered, display: String(week.entered), className: "bg-accent" },
            { label: "Merged", value: week.merged, display: String(week.merged), className: "bg-success" },
            { label: "Dequeued", value: week.removed, display: String(week.removed), className: "bg-muted" },
          ]} />
        )}
      </div>
      <div className={panel}>
        <h3 className="font-semibold text-ink">Check results · last 7 days</h3>
        {week.checksPassed === null && week.checksFailed === null && week.checksPending === null
          ? emptyNote("the board history does not report checksPassed / checksFailed / checksPending for these days yet.")
          : (
            <BarRows rows={[
              { label: "Passed", value: week.checksPassed, display: week.checksPassed === null ? "not reported" : String(week.checksPassed), className: "bg-success" },
              { label: "Failed", value: week.checksFailed, display: week.checksFailed === null ? "not reported" : String(week.checksFailed), className: "bg-danger" },
              { label: "Pending", value: week.checksPending, display: week.checksPending === null ? "not reported" : String(week.checksPending), className: "bg-warning" },
            ]} />
          )}
      </div>
      <div className={panel}>
        <h3 className="font-semibold text-ink">Where queue time goes · last 7 days</h3>
        {week.queueTimeMedianMs === null && week.runtimeMedianMs === null
          ? emptyNote("no queueTimeMedianMs or runtimeMedianMs recorded yet, so there is no honest split to show.")
          : (
            <>
              <BarRows rows={[
                { label: "Queue time (median)", value: week.queueTimeMedianMs, display: week.queueTimeMedianMs === null ? "not reported" : formatDurationMs(week.queueTimeMedianMs), className: "bg-accent" },
                { label: "Check runtime (median)", value: week.runtimeMedianMs, display: week.runtimeMedianMs === null ? "not reported" : formatDurationMs(week.runtimeMedianMs), className: "bg-success" },
              ]} />
              <p className="mt-2 text-xs text-muted">
                Medians of the recorded daily medians. A finer stage-by-stage breakdown (waiting
                for review vs checks vs batch) is not reported by the board yet.
              </p>
            </>
          )}
      </div>
      <div className={panel}>
        <h3 className="font-semibold text-ink">Wasted runs &amp; throughput · last 7 days</h3>
        {noDays ? emptyNote("no recorded days yet, so throughput has nothing real behind it.") : (
          <>
            <BarRows rows={days.map((day, index) => ({
              label: day.day || `Day ${index + 1}`,
              value: day.merged,
              display: `${day.merged} merged`,
              className: "bg-success",
            }))} />
            <p className="mt-2 text-xs text-muted">
              Throughput above is real merged-per-day. Wasted runs (re-runs and split-batch
              repeats) are not reported in board history yet — no wasted-run number is shown until
              the payload carries one.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export function LiveCenterStats({ board }: { board: LiveCenterBoardView }) {
  const daily: LiveCenterHistoryDay[] = board.history.daily;
  const latest = daily.length > 0 ? daily[daily.length - 1] : null;
  const period = board.history.period;
  const failureRate = (day: LiveCenterHistoryDay | null) => {
    if (!day || day.checksPassed === null || day.checksFailed === null) return null;
    const total = day.checksPassed + day.checksFailed;
    return total > 0 ? Math.round((day.checksFailed / total) * 1000) / 10 : null;
  };

  const hasHistory = daily.length > 0;
  const queueCards: StatCard[] = [
    {
      title: "Entered the queue",
      value: num(latest?.entered ?? null),
      series: daily.map((day) => day.entered),
      seriesLabel: "Pull requests entering the queue per day",
      note: `Pull requests that entered the queue today. ${period.entered} entered in the last ${period.days || 14} days.`,
      hasHistory,
    },
    {
      title: "Merged",
      value: num(latest?.merged ?? null),
      series: daily.map((day) => day.merged),
      seriesLabel: "Pull requests merged per day",
      note: `Pull requests that landed today. ${period.merged} merged in the last ${period.days || 14} days.`,
      hasHistory,
    },
    {
      title: "Merged rate",
      value: pct(latest?.mergedRatePct ?? null),
      series: daily.map((day) => day.mergedRatePct),
      seriesLabel: "Share of entered pull requests that merged, per day",
      note: `Of the pull requests that entered the queue today, the share that merged today. Young queues swing wildly — read it over the whole period, not one day.${
        (latest?.mergedRatePct ?? 0) > 100 ? OVER_100_NOTE : ""
      }`,
      hasHistory,
    },
    {
      title: "Queue time",
      value: latest?.queueTimeMedianMs != null ? formatDurationMs(latest.queueTimeMedianMs) : "—",
      series: daily.map((day) => day.queueTimeMedianMs),
      seriesLabel: "Median time from entering the queue to merging, per day",
      note: "The middle value of how long today's merged pull requests spent in the queue, from entering to landing.",
      hasHistory,
    },
  ];

  const checkCards: StatCard[] = [
    {
      title: "Test failure rate",
      value: pct(failureRate(latest)),
      series: daily.map(failureRate),
      seriesLabel: "Share of finished checks that failed, per day",
      note: "Of the checks that finished on the latest recorded day, the share that failed. One failing pull request can fail many checks — the Pull requests tab shows which.",
      hasHistory,
    },
    {
      title: "Test runtime",
      value: latest?.runtimeMedianMs != null ? formatDurationMs(latest.runtimeMedianMs) : "—",
      series: daily.map((day) => day.runtimeMedianMs),
      seriesLabel: "Median check runtime per day",
      note: "The middle value of how long a finished check took on the latest recorded day.",
      hasHistory,
    },
    {
      title: "Waiting for a runner",
      value: String(board.runners.waitingCount),
      series: daily.map(() => null),
      seriesLabel: "Jobs waiting for a runner",
      note: "Live right now, not history: jobs GitHub has queued that no runner has picked up yet. The Runners tab lists them by name.",
      hasHistory: true,
    },
    {
      title: "Batch splits",
      value: "—",
      series: daily.map(() => null),
      seriesLabel: "Batch splits per day",
      note: "When a batch's combined check fails, the batch splits to find the pull request that broke it. Splits are recorded once batches merge automatically — the queue currently only proposes batches, so there is nothing to record yet.",
      hasHistory: false,
    },
  ];

  return (
    <section aria-label="Statistics" className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-accent">
          Merge Governance console
        </p>
        <h2 className="mt-1 text-lg font-bold text-ink">Statistics</h2>
      </div>
      <p className="max-w-3xl text-sm text-muted">
        How the queue and its checks have been doing over the last {period.days || 14} days. Every
        card shows its latest recorded value and the shape of the days behind it — where a card
        says there is no history yet, that is the truth: recording began when queue history
        switched on, and nothing is back-filled or estimated.
      </p>
      <GraphicsPanels board={board} />
      <StatGroup title="Merge queue" cards={queueCards} />
      <EnteredVsMergedChart daily={daily} days={period.days || 14} />
      <DayByDayTable daily={daily} />
      <StatGroup title="Checks" cards={checkCards} />
    </section>
  );
}
