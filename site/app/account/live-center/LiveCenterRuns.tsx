"use client";

// The Checks/Runs tab and the Runners tab.
//
// Runs shows the repository's recent workflow runs — the checks in
// motion. Runners shows what the run data itself proves: a job in
// progress WITH a runner name is a busy runner; a queued job is
// waiting for one. The full fleet list (every machine, idle or not)
// needs one more GitHub permission than the app holds today, so that
// panel sits behind its permission seam with an honest label —
// nothing about the fleet is guessed.

import { useMemo, useState } from "react";
import {
  type LiveCenterBoardView,
  type LiveCenterRun,
  formatRelativeTime,
  shortSha,
} from "@/app/account/core/live-center";
import {
  LC_PANEL,
  LcEmpty,
  githubPrUrl,
  githubRunUrl,
} from "@/app/account/live-center/LiveCenterPrRows";

type RunFilter = "all" | "queued" | "running" | "passed" | "failed";

function runCategory(run: LiveCenterRun): RunFilter | "other" {
  if (run.rawStatus === "queued" || run.rawStatus === "requested" || run.rawStatus === "waiting" || run.rawStatus === "pending") {
    return "queued";
  }
  if (run.rawStatus === "in_progress") return "running";
  if (run.rawStatus === "completed") {
    if (run.conclusion === "success") return "passed";
    if (["failure", "timed_out", "action_required", "startup_failure"].includes(run.conclusion)) return "failed";
  }
  return "other";
}

function RunIcon({ run }: { run: LiveCenterRun }) {
  const category = runCategory(run);
  if (category === "passed") return <span aria-hidden="true" className="text-success">✓</span>;
  if (category === "failed") return <span aria-hidden="true" className="text-danger">✕</span>;
  if (category === "running") return <span aria-hidden="true" className="lc-spin inline-block text-warning">◐</span>;
  if (category === "queued") return <span aria-hidden="true" className="text-muted">○</span>;
  return <span aria-hidden="true" className="text-muted">–</span>;
}

export function LiveCenterRuns({ board }: { board: LiveCenterBoardView }) {
  const [filter, setFilter] = useState<RunFilter>("all");
  const titleByNumber = useMemo(() => {
    const map = new Map<number, { title: string; author: string }>();
    for (const pr of board.pullRequests) {
      if (pr.number !== null) map.set(pr.number, { title: pr.title, author: pr.author });
    }
    return map;
  }, [board.pullRequests]);
  const counts = useMemo(() => {
    const result: Record<RunFilter, number> = { all: board.runs.length, queued: 0, running: 0, passed: 0, failed: 0 };
    for (const run of board.runs) {
      const category = runCategory(run);
      if (category !== "other") result[category] += 1;
    }
    return result;
  }, [board.runs]);
  const visible = filter === "all" ? board.runs : board.runs.filter((run) => runCategory(run) === filter);

  const chip = (id: RunFilter, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => setFilter(id)}
      aria-pressed={filter === id}
      className={`inline-block rounded-full border px-3 py-1 text-sm transition ${
        filter === id
          ? "border-accent bg-accent-soft font-semibold text-accent"
          : "border-line bg-panel text-body hover:bg-panel-alt"
      }`}
    >
      {label} <span className="text-xs text-muted">{counts[id]}</span>
    </button>
  );

  return (
    <section aria-label="Checks and workflow runs" className="space-y-4">
      <p className="max-w-3xl text-sm text-muted">
        Every workflow run GitHub reports for this repository — the checks in motion. A run is one
        workflow firing on one commit; its jobs are the individual pieces of work, and the Runners
        tab shows which machines they landed on.
      </p>
      <div className={LC_PANEL}>
        <div className="flex flex-wrap gap-2">
          {chip("all", "All")}
          {chip("queued", "Queued")}
          {chip("running", "Running")}
          {chip("passed", "Passed")}
          {chip("failed", "Failed")}
        </div>
        {visible.length === 0 ? (
          <div className="mt-4">
            <LcEmpty title="No runs to show">
              <p>
                {board.runs.length === 0
                  ? "GitHub reports no recent workflow runs for this repository. Runs appear here as soon as a workflow starts — opening or pushing to a pull request is what usually starts one."
                  : "No runs match this filter right now. Pick another filter above to see the rest."}
              </p>
            </LcEmpty>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {visible.map((run) => {
              const prNumber = run.pullRequestNumbers[0] ?? null;
              const linked = prNumber !== null ? titleByNumber.get(prNumber) : undefined;
              const title = linked?.title || run.workflowName;
              return (
                <li key={run.runId ?? `${run.workflowName}-${run.updatedAt}`} className="flex items-start gap-3 py-3">
                  <span className="pt-0.5">
                    <RunIcon run={run} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <a
                      href={githubRunUrl(board.repoLabel, run.runId)}
                      target="_blank"
                      rel="noreferrer"
                      className="break-words font-semibold text-ink underline-offset-2 hover:underline"
                    >
                      {title}
                    </a>
                    <p className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span>
                        {run.workflowName}
                        {run.runId !== null ? ` #${run.runId}` : ""}
                      </span>
                      {prNumber !== null ? (
                        <span>
                          ·{" "}
                          <a href={githubPrUrl(board.repoLabel, prNumber)} target="_blank" rel="noreferrer" className="hover:underline">
                            Pull request #{prNumber}
                          </a>
                          {linked?.author ? ` opened by ${linked.author}` : ""}
                        </span>
                      ) : null}
                      <span>
                        · {run.jobs.length} job{run.jobs.length === 1 ? "" : "s"}
                      </span>
                      {run.headSha ? (
                        <span className="font-mono text-[11px] text-muted">{shortSha(run.headSha)}</span>
                      ) : null}
                      {run.headBranch ? (
                        <span className="font-mono text-[11px] text-muted">{run.headBranch}</span>
                      ) : null}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs text-muted">{formatRelativeTime(run.updatedAt)}</p>
                    <p className="text-xs font-medium text-body">{run.status}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

// Elapsed time on a job, in the board's plain style: "under a
// minute", "42 min", "1 h 05 min". An unparseable start yields "".
function formatElapsed(startedAt: string): string {
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start)) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - start) / 60000));
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, "0")} min`;
}

const RUNNERS_PER_PAGE = 60;
// Owner-ruled Dec 5, 2026: the waiting section shows at most 30
// shards; anything beyond that is counted in one line under it.
const WAITING_SHARDS_SHOWN = 30;

function usePager(total: number) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(total / RUNNERS_PER_PAGE));
  const current = Math.min(page, pages);
  return {
    current,
    pages,
    start: (current - 1) * RUNNERS_PER_PAGE,
    setPage,
  };
}

function LcPager({
  pager,
  total,
  unit,
}: {
  pager: ReturnType<typeof usePager>;
  total: number;
  unit: string;
}) {
  if (pager.pages <= 1) return null;
  const from = pager.start + 1;
  const to = Math.min(total, pager.start + RUNNERS_PER_PAGE);
  const button =
    "inline-block rounded-full border border-line bg-panel px-3 py-1 text-sm text-body transition hover:bg-panel-alt disabled:opacity-40";
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" className={button} disabled={pager.current <= 1} onClick={() => pager.setPage(pager.current - 1)}>
        ← Previous
      </button>
      <span className="text-sm text-muted">
        Page {pager.current} of {pager.pages} · showing {from}–{to} of {total} {unit}
      </span>
      <button type="button" className={button} disabled={pager.current >= pager.pages} onClick={() => pager.setPage(pager.current + 1)}>
        Next →
      </button>
    </div>
  );
}

export function LiveCenterRunners({ board }: { board: LiveCenterBoardView }) {
  const { runners } = board;
  const allRows: {
    name: string;
    status: "online" | "offline";
    working: boolean;
    jobName: string;
    workflowName: string;
    startedAt: string;
  }[] = board.fleet.available
    ? board.fleet.runners
    : runners.busy.map((entry) => ({
        name: entry.name,
        status: "online" as const,
        working: true,
        jobName: entry.jobName,
        workflowName: entry.workflowName,
        startedAt: entry.startedAt,
      }));
  const tablePager = usePager(allRows.length);

  return (
    <section aria-label="Runners" className="space-y-4">
      <p className="max-w-3xl text-sm text-muted">
        <strong className="text-body">
          {runners.busyCount} busy · {runners.waitingCount} jobs waiting
        </strong>{" "}
        — this is what GitHub reports on the current jobs themselves: a job in progress names the
        runner doing it, and a queued job is waiting for a runner to pick it up.
      </p>

      <div className={LC_PANEL}>
        <h3 className="font-semibold text-ink">All runners</h3>
        {board.fleet.available ? (
          <p className="mt-1 max-w-3xl text-sm text-muted">
            <strong className="text-body">
              {board.fleet.total} registered · {board.fleet.online} online · {board.fleet.busy} working now
            </strong>{" "}
            — every machine GitHub holds for this repository, in one table: what each working
            runner is doing and how long it has been on it, which machines are free, and which
            are offline. Working is proven by the jobs themselves, never by GitHub&rsquo;s busy
            flag.
          </p>
        ) : (
          <p className="mt-1 max-w-3xl text-sm text-muted">
            The runners the current jobs prove are working. When a check starts, the runner
            doing the work appears here with the job it is on.
          </p>
        )}
        {allRows.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            No job is running at this moment, so no runner is reporting as busy.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {allRows.slice(tablePager.start, tablePager.start + RUNNERS_PER_PAGE).map((entry) => (
              <li key={entry.name} className="lc-enter flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 shrink-0 rounded-full ${entry.working ? "lc-pulse-dot bg-success" : entry.status === "online" ? "bg-accent" : "bg-muted"}`}
                />
                <span className="font-mono text-sm font-semibold text-ink">{entry.name}</span>
                <span className="text-sm text-muted">
                  {entry.working
                    ? `working now — ${entry.jobName} (${entry.workflowName})${formatElapsed(entry.startedAt) ? ` · ${formatElapsed(entry.startedAt)}` : ""}`
                    : entry.status === "online"
                      ? "online — free"
                      : "offline"}
                </span>
              </li>
            ))}
          </ul>
        )}
        <LcPager pager={tablePager} total={allRows.length} unit="runners" />
        {!board.fleet.available ? (
          <p className="mt-3 max-w-3xl text-sm text-muted">
            Seeing every machine in your fleet — including the ones sitting idle right now — needs
            one more GitHub permission: <strong className="text-body">Repository Administration, read-only</strong>.
            Until it is granted, this page can only show the runners GitHub reports on current jobs.
            No runner is being hidden from you by SolveLang; GitHub simply does not report idle
            machines without that permission.
          </p>
        ) : null}

        <h3 className="mt-5 font-semibold text-ink">Waiting for a runner</h3>
        {runners.queuedJobs.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            Nothing is queued. Every job GitHub knows about has either started or finished.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {runners.queuedJobs.slice(0, WAITING_SHARDS_SHOWN).map((job, index) => (
              <li key={`${job.name}-${index}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span aria-hidden="true" className="text-muted">○</span>
                <span className="min-w-0 break-words text-sm font-medium text-body">{job.name}</span>
                <span className="inline-block rounded-full border border-line bg-panel px-2 py-0.5 text-[11px] text-body">
                  Queued — waiting for a runner
                </span>
                <span className="text-xs text-muted">{job.workflowName}</span>
              </li>
            ))}
          </ul>
        )}
        {runners.queuedJobs.length > WAITING_SHARDS_SHOWN ? (
          <p className="mt-2 text-sm text-muted">
            …and {runners.queuedJobs.length - WAITING_SHARDS_SHOWN} more shards waiting.
          </p>
        ) : null}
      </div>
    </section>
  );
}
