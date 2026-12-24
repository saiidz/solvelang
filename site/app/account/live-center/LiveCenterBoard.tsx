"use client";

// The Live Center board: the approved console (owner order Dec 22,
// 2026) — ONE sidebar only (the account rail, untouched); the
// console navigation is a TOP MENU directly below the activated
// repository bar. QUEUE: Queue dashboard, Statistics, Queue
// settings (1-click), Priorities & scopes; GOVERNANCE: Protections
// & freezes, Activity log, Conflict resolution; ACCOUNT: Pull
// requests, Checks, Runners, Inbox, Seats & billing, Minutes. Merge
// Governance lives here (owner order Dec 21, 2026): connect GitHub,
// pick a repository, Enable, work the queue, and manage seats, all
// in this one home. The board is the tenant-scoped Merge Governance
// board for the selected repository (GET
// /customer/merge-governance/board?owner&repo) through the
// session-gated api-access proxy; the tenant is this session's
// account, never anything the browser sends. The session is proven
// first (GET /customer/account); nothing is requested without it,
// and there is no guest view.
//
// Header controls, in plain words: Pause stops the automatic
// refresh while you read; Freeze pins the page to the snapshot on
// screen so the numbers cannot move while you compare them;
// Refresh fetches the newest board right now. All three act on
// this page only — the queue itself is governed by the
// repository's own merge rules.

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CustomerApiError,
  type CustomerDashboard,
  customerApi,
  normalizeApiBase,
} from "@/app/account/core/customer-api";
import {
  type LiveCenterBoardView,
  type LiveCenterMinutesView,
  type LiveCenterBoardFilter,
  type LiveCenterTabId,
  filterLiveCenterPullRequests,
  formatDataAsOf,
  formatRelativeTime,
  formatRelativeTimeWords,
  liveCenterTabFromHash,
  normalizeLiveCenterBoard,
  normalizeLiveCenterMinutes,
  paginateList,
} from "@/app/account/core/live-center";
import {
  normalizeGitHubBindings,
  NOT_CONNECTED_BINDINGS,
  type GitHubBindingsRepository,
  type GitHubBindingsView,
} from "@/app/account/core/github-auto-run";
import {
  buildAcceptRequest,
  buildEnableRequest,
  buildInviteRequest,
  buildModeRequest,
  initialRepository,
  mgovBoardPath,
  mgovDecisionsPath,
  normalizeDecisions,
  seatSummaryView,
  selectedRepo,
  type MgovDecisionRow,
  type MgovSeatMode,
  type MgovSeatsView,
  type MgovSelectedRepo,
} from "@/app/account/core/merge-governance-account";
import {
  QueueControls,
  RepositoryPanel,
  SeatsPanel,
} from "@/app/account/live-center/LiveCenterGovernance";
import {
  ActivityLog,
  ConflictResolution,
  LC_NAVY_STYLE,
  PrioritiesScopes,
  ProtectionsFreezes,
  QueueDashboard,
  QueueSettings,
} from "@/app/account/live-center/LiveCenterConsole";
import {
  LC_BTN,
  LC_PANEL,
  LcPager,
  PrRow,
  githubRepoUrl,
  githubRunUrl,
} from "@/app/account/live-center/LiveCenterPrRows";
import { LiveCenterMobileBar } from "@/app/account/live-center/LiveCenterMobileBar";
// The secondary tab views load on demand. Overview statistics ship
// with the first paint because the approved Merge Governance console
// puts the dashboard, statistics graphics, and one-click queue
// controls on Overview immediately; the full Statistics tab keeps
// the day-by-day detail.
const LiveCenterRuns = dynamic(() => import("@/app/account/live-center/LiveCenterRuns").then((m) => m.LiveCenterRuns));
const LiveCenterRunners = dynamic(() => import("@/app/account/live-center/LiveCenterRuns").then((m) => m.LiveCenterRunners));
const LiveCenterStats = dynamic(() => import("@/app/account/live-center/LiveCenterStats").then((m) => m.LiveCenterStats));
const LiveCenterConfig = dynamic(() => import("@/app/account/live-center/LiveCenterConfig").then((m) => m.LiveCenterConfig));
const LiveCenterInbox = dynamic(() => import("@/app/account/live-center/LiveCenterInbox").then((m) => m.LiveCenterInbox));
const LiveCenterMinutes = dynamic(() => import("@/app/account/live-center/LiveCenterMinutes").then((m) => m.LiveCenterMinutes));

const API_BASE = normalizeApiBase(process.env.NEXT_PUBLIC_API_ACCESS_BASE_URL);
const REFRESH_MS = 60_000;

type Phase = "loading" | "ready" | "signed-out" | "error";
type TabId = LiveCenterTabId;

const TOP_MENU: { section: string; tabs: { id: TabId; label: string }[] }[] = [
  {
    section: "Queue",
    tabs: [
      { id: "overview", label: "Queue dashboard" },
      { id: "stats", label: "Statistics" },
      { id: "config", label: "Queue settings (1-click)" },
      { id: "priorities", label: "Priorities & scopes" },
    ],
  },
  {
    section: "Governance",
    tabs: [
      { id: "protections", label: "Protections & freezes" },
      { id: "activity", label: "Activity log" },
      { id: "conflicts", label: "Conflict resolution" },
    ],
  },
  {
    section: "Account",
    tabs: [
      { id: "prs", label: "Pull requests" },
      { id: "runs", label: "Checks" },
      { id: "runners", label: "Runners" },
      { id: "inbox", label: "Inbox" },
      { id: "seats", label: "Seats & billing" },
      { id: "minutes", label: "Minutes" },
    ],
  },
];
const TABS = TOP_MENU.flatMap((group) => group.tabs);

const PR_FILTERS: { id: LiveCenterBoardFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "failing", label: "Failing" },
  { id: "checking", label: "Checking" },
  { id: "ready", label: "Ready" },
  { id: "drafts", label: "Drafts" },
  { id: "waiting", label: "Waiting on me" },
];

function runGlyph(status: string): { glyph: string; className: string } {
  if (status === "Passed") return { glyph: "✓", className: "text-success" };
  if (status === "Failed") return { glyph: "✕", className: "text-danger" };
  if (status === "Running") return { glyph: "◐", className: "lc-spin text-warning" };
  if (status === "Queued" || status === "Waiting") return { glyph: "○", className: "text-muted" };
  return { glyph: "–", className: "text-muted" };
}

function OverviewExtra({
  board,
  onShowFailing,
  onOpenQueue,
  onOpenInbox,
}: {
  board: LiveCenterBoardView;
  onShowFailing: () => void;
  onOpenQueue: () => void;
  onOpenInbox: () => void;
}) {
  const stats = board.stats;
  const head = board.pullRequests[0] ?? null;
  const conflicts = board.pullRequests.filter((pr) => pr.mergeableState === "dirty").length;
  const totalChecks = board.pullRequests.reduce((sum, pr) => sum + pr.total, 0);
  const passedChecks = board.pullRequests.reduce((sum, pr) => sum + pr.passed, 0);
  const passedPct = totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) : null;

  const attention: { key: string; title: string; text: string; action: string; go: () => void }[] = [];
  if (head) {
    attention.push({
      key: "head",
      title: `Queue head — #${head.number ?? "?"} ${head.title}`,
      text:
        head.stage === "ready"
          ? "The head of the queue is ready to land: its required gate is green, every check is finished, and it targets the default branch."
          : head.stage === "failing"
            ? "The head of the queue has failing checks. Nothing behind it can merge until it is fixed or removed — the queue is strictly in order."
            : head.stage === "checking"
              ? "The head of the queue is still being checked. The queue moves as soon as its checks finish."
              : "The head of the queue is waiting for its queue conditions — its row on the queue dashboard says exactly which.",
      action: "See it in the queue",
      go: onOpenQueue,
    });
  }
  if (stats.failingPrs > 0) {
    attention.push({
      key: "failing",
      title: `${stats.failingPrs} pull request${stats.failingPrs === 1 ? "" : "s"} with failing checks`,
      text: "Each one names its failing checks. The author pushes a fix and the checks run again on the new commit.",
      action: "See the failing pull requests",
      go: onShowFailing,
    });
  }
  if (stats.drafts > 0) {
    attention.push({
      key: "drafts",
      title: `${stats.drafts} draft${stats.drafts === 1 ? "" : "s"} waiting on their authors`,
      text: "A draft cannot merge and stays out of the queue. Only its author can mark it ready for review.",
      action: "See them in the Inbox",
      go: onOpenInbox,
    });
  }
  if (conflicts > 0) {
    attention.push({
      key: "conflicts",
      title: `${conflicts} pull request${conflicts === 1 ? "" : "s"} with merge conflicts`,
      text: "The branch and the base branch changed the same lines. The author has to resolve the conflict before the pull request can move.",
      action: "See them in the Inbox",
      go: onOpenInbox,
    });
  }
  if (board.batch.blockedBy && board.batch.blockedBy.number !== null) {
    attention.push({
      key: "batch",
      title: "No batch is forming",
      text: `The batch planner stops at #${board.batch.blockedBy.number}${
        board.batch.blockedBy.title ? ` "${board.batch.blockedBy.title}"` : ""
      } — it cannot be batched yet, and nothing behind it can jump ahead of it.`,
      action: "Open the queue dashboard",
      go: onOpenQueue,
    });
  }

  const authors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const pr of board.pullRequests) {
      if (pr.author) counts.set(pr.author, (counts.get(pr.author) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([author, count]) => ({ author, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [board.pullRequests]);
  const topAuthorCount = authors.length > 0 ? authors[0].count : 1;

  const kpis: { label: string; help: string; value: string; share: number | null; sub: string }[] = [
    {
      label: "In the queue",
      help: "Pull requests waiting for their queue conditions: the required gate, finished checks, or their turn at the head.",
      value: String(stats.inQueuePrs),
      share: stats.openPrs > 0 ? stats.inQueuePrs / stats.openPrs : null,
      sub: "Waiting for their queue conditions — gate, checks, or their turn.",
    },
    {
      label: "Failing checks",
      help: "Pull requests with at least one failed check on their newest commit.",
      value: String(stats.failingPrs),
      share: stats.openPrs > 0 ? stats.failingPrs / stats.openPrs : null,
      sub: "Each one names the checks that failed, on its own row.",
    },
    {
      label: "Ready to land",
      help: "Ready only when the required gate reported green on the newest commit, every check is finished, the pull request targets the default branch, and it is not a draft.",
      value: String(stats.readyPrs),
      share: stats.openPrs > 0 ? stats.readyPrs / stats.openPrs : null,
      sub: `Gate green, checks finished, targeting ${board.defaultBranch || "the default branch"}.`,
    },
    {
      label: "Checks running",
      help: "Pull requests with at least one check still running or queued right now.",
      value: String(stats.checkingPrs),
      share: stats.openPrs > 0 ? stats.checkingPrs / stats.openPrs : null,
      sub: "At least one check still running or queued.",
    },
    {
      label: "Checks passed",
      help: "Across every open pull request, the share of reported checks that passed on the newest commits.",
      value: passedPct === null ? "—" : `${passedPct}%`,
      share: passedPct === null ? null : passedPct / 100,
      sub:
        totalChecks > 0
          ? `${passedChecks} of ${totalChecks} checks passed on the newest commits.`
          : "No checks have reported yet.",
    },
    {
      label: "Waiting on you",
      help: "Pull requests with something a person must do: a draft to mark ready, a conflict to resolve, a review to give, or a deployment to approve. The Inbox lists them all.",
      value: String(stats.waitingOnYou),
      share: stats.openPrs > 0 ? stats.waitingOnYou / stats.openPrs : null,
      sub: "The Inbox lists every one, with the reason.",
    },
  ];

  return (
    <div className="space-y-4">
      <div className={LC_PANEL}>
        <h2 className="font-semibold text-ink">
          {attention.length} thing{attention.length === 1 ? "" : "s"} need attention
        </h2>
        {attention.length === 0 ? (
          <p className="mt-1 text-sm text-muted">
            Nothing needs attention right now — no failing head, no conflicts, no drafts waiting.
            The queue is quiet.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {attention.map((row) => (
              <li key={row.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-72">
                  <p className="break-words font-medium text-ink">{row.title}</p>
                  <p className="mt-0.5 text-sm text-muted">{row.text}</p>
                </div>
                <button type="button" onClick={row.go} className={LC_BTN}>
                  {row.action}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={LC_PANEL}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="font-semibold text-ink">Automation</h2>
          {board.automation.state === "active" ? (
            <span className="inline-block rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium leading-tight text-success">
              Active
            </span>
          ) : board.automation.state === "paused" ? (
            <span className="inline-block rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-medium leading-tight text-warning">
              Paused
            </span>
          ) : (
            <span className="inline-block rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium leading-tight text-body">
              Not reported
            </span>
          )}
        </div>
        {board.automation.state === "paused" ? (
          <p className="mt-2 text-sm text-body">
            Planning is off for this repository — the automation will not plan or merge batches
            until it is resumed.
          </p>
        ) : board.automation.state === "active" ? (
          <p className="mt-2 text-sm text-body">
            The automation is watching this repository and planning batches under its merge
            rules.
          </p>
        ) : (
          <p className="mt-2 text-sm text-body">
            This board read does not say whether the automation is active — it was served by a
            version that does not report it yet.
          </p>
        )}
        <dl className="mt-2 space-y-2 text-sm">
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-muted">Rules in force</dt>
            <dd className="text-body">
              {board.automation.rulesVersion ? (
                <>Rules {board.automation.rulesVersion} in force</>
              ) : (
                "Not reported"
              )}
            </dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-muted">Last evaluation</dt>
            <dd className="text-body">
              {board.automation.lastEvaluatedAt ? (
                <span title={board.automation.lastEvaluatedAt}>
                  {formatRelativeTimeWords(board.automation.lastEvaluatedAt) || "just now"}
                </span>
              ) : (
                "No evaluations recorded yet"
              )}
            </dd>
          </div>
        </dl>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={LC_PANEL}>
          <h2 className="font-semibold text-ink">Summary</h2>
          <dl className="mt-2 space-y-2 text-sm">
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">Repository</dt>
              <dd>
                <a href={githubRepoUrl(board.repoLabel)} target="_blank" rel="noreferrer" className="font-medium text-ink underline-offset-2 hover:underline">
                  {board.repoLabel || "—"}
                </a>{" "}
                <span className="text-muted">— opens the repository on GitHub</span>
              </dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">Default branch</dt>
              <dd className="font-medium text-ink">{board.defaultBranch || "—"}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">Batch size</dt>
              <dd className="text-body">
                {board.batch.batchSize > 0
                  ? `Up to ${board.batch.batchSize} pull requests checked as one batch`
                  : "Not reported by the planner"}
              </dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">Open pull requests</dt>
              <dd className="font-medium text-ink">{stats.openPrs}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">Board data from</dt>
              <dd className="text-body">
                {board.generatedAt ? formatRelativeTime(board.generatedAt) || "just now" : "—"}
                <span className="text-muted">
                  {" "}
                  — data as of {board.generatedAt ? formatDataAsOf(board.generatedAt) : "—"}; the
                  board re-reads GitHub every minute
                  {board.dataStale ? " — this snapshot is stale, see the notice above" : ""}
                </span>
              </dd>
            </div>
          </dl>
        </div>
        <div className={LC_PANEL}>
          <h2 className="font-semibold text-ink">Top authors</h2>
          {authors.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No open pull requests to count yet.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {authors.map((entry) => (
                <li key={entry.author} className="flex items-center gap-3 text-sm">
                  <span className="w-32 min-w-0 truncate font-medium text-body">{entry.author}</span>
                  <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-panel-alt">
                    <span
                      className="block h-full bg-accent"
                      style={{ width: `${(entry.count / topAuthorCount) * 100}%` }}
                    />
                  </span>
                  <span className="text-muted">
                    {entry.count} PR{entry.count === 1 ? "" : "s"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((kpi) => (
          <div key={kpi.label} className={LC_PANEL}>
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted">
              {kpi.label}
              <span
                title={kpi.help}
                aria-label={kpi.help}
                className="inline-block cursor-help rounded-full border border-line px-1 text-[10px] leading-tight text-body"
              >
                ?
              </span>
            </p>
            <p className="mt-1 text-3xl font-semibold text-ink">{kpi.value}</p>
            {kpi.share !== null ? (
              <div aria-hidden="true" className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-panel-alt">
                <div className="h-full bg-accent" style={{ width: `${Math.round(kpi.share * 100)}%` }} />
              </div>
            ) : null}
            <p className="mt-2 text-xs leading-relaxed text-muted">{kpi.sub}</p>
          </div>
        ))}
      </div>

      <div className={LC_PANEL}>
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
          How your queue works
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              n: "01",
              title: "Put it in a batch",
              text: "The queue takes the first few ready pull requests and checks them together as one combined tree — the exact code that would exist if they all merged.",
            },
            {
              n: "02",
              title: "Check the batch as one tree",
              text: "One combined check costs a fraction of checking each pull request on its own, and it proves the combination works together, not just each part alone.",
            },
            {
              n: "03",
              title: "Split only on failure",
              text: "If the combined check fails, the batch splits in half and checks again, narrowing down to the one pull request that broke it — the rest keep moving.",
            },
          ].map((step) => (
            <div key={step.n}>
              <p className="text-sm font-bold text-accent">{step.n}</p>
              <p className="mt-1 font-semibold text-ink">{step.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{step.text}</p>
            </div>
          ))}
        </div>
      </div>

      <div className={LC_PANEL}>
        <h2 className="font-semibold text-ink">Latest activity</h2>
        {board.runs.length === 0 ? (
          <p className="mt-1 text-sm text-muted">
            GitHub reports no recent workflow runs. Runs appear here as soon as a workflow starts.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {board.runs.slice(0, 8).map((run) => {
              const glyph = runGlyph(run.status);
              return (
                <li key={run.runId ?? `${run.workflowName}-${run.updatedAt}`} className="flex items-start gap-3 py-2.5">
                  <span aria-hidden="true" className={`inline-block shrink-0 ${glyph.className}`}>
                    {glyph.glyph}
                  </span>
                  <div className="min-w-0 flex-1">
                    {run.runId !== null ? (
                      <a href={githubRunUrl(board.repoLabel, run.runId)} target="_blank" rel="noreferrer" className="break-words font-medium text-body underline-offset-2 hover:underline">
                        {run.workflowName}
                      </a>
                    ) : (
                      <p className="break-words font-medium text-body">{run.workflowName}</p>
                    )}
                    <p className="text-xs text-muted">
                      Commit {run.headSha ? run.headSha.slice(0, 7) : "—"} · {run.jobs.length} job
                      {run.jobs.length === 1 ? "" : "s"} · {run.status}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted">{formatRelativeTime(run.updatedAt)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function PullRequestsView({
  board,
  filter,
  onFilterChange,
}: {
  board: LiveCenterBoardView;
  filter: LiveCenterBoardFilter;
  onFilterChange: (filter: LiveCenterBoardFilter) => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
      if (event.key === "/" && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const counts = useMemo(() => {
    const result: Record<LiveCenterBoardFilter, number> = {
      all: board.pullRequests.length,
      failing: 0,
      checking: 0,
      ready: 0,
      drafts: 0,
      waiting: 0,
    };
    for (const pr of board.pullRequests) {
      if (pr.stage === "failing") result.failing += 1;
      if (pr.stage === "checking") result.checking += 1;
      if (pr.stage === "ready") result.ready += 1;
      if (pr.draft) result.drafts += 1;
      if (pr.needsOwner) result.waiting += 1;
    }
    return result;
  }, [board.pullRequests]);

  const filtered = useMemo(
    () => filterLiveCenterPullRequests(board.pullRequests, query, filter),
    [board.pullRequests, query, filter],
  );
  const pageData = paginateList(filtered, page);

  return (
    <section aria-label="Pull requests" className="space-y-4">
      <div className={LC_PANEL}>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Filter by number, title, or author — press / to jump here"
            aria-label="Filter pull requests by number, title, or author"
            className="min-w-0 flex-1 basis-56 rounded-lg border border-line bg-black/30 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          />
          {PR_FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                onFilterChange(entry.id);
                setPage(1);
              }}
              aria-pressed={filter === entry.id}
              className={`inline-block rounded-full border px-3 py-1.5 text-sm transition ${
                filter === entry.id
                  ? "border-accent bg-accent-soft font-semibold text-accent"
                  : "border-line bg-panel text-body hover:bg-panel-alt"
              }`}
            >
              {entry.label} <span className="text-xs text-muted">{counts[entry.id]}</span>
            </button>
          ))}
        </div>
        <details className="mt-3 rounded-xl border border-line bg-black/20 p-3">
          <summary className="cursor-pointer text-sm font-medium text-body">
            What the labels mean
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>
              <strong className="text-body">Ready</strong> — the required gate reported green
              on the newest commit, every check finished, and the pull request targets the default
              branch. Only then can it land.
            </li>
            <li>
              <strong className="text-body">Checking</strong> — at least one check is still
              running or queued.
            </li>
            <li>
              <strong className="text-body">Failing</strong> — at least one check failed. The
              row names them; expand the checks line to see every check.
            </li>
            <li>
              <strong className="text-body">In queue</strong> — waiting for its queue
              conditions: the gate, the checks, or its turn. A required gate that has not
              reported yet is a wait, never a pass.
            </li>
            <li>
              <strong className="text-body">Draft</strong> — cannot merge; only its author
              can mark it ready for review.
            </li>
            <li>
              <strong className="text-body">Stack child</strong> — builds on another pull
              request&rsquo;s branch instead of the default branch. It joins the queue properly
              once its parent lands.
            </li>
            <li>
              <strong className="text-body">Waiting on you</strong> — something on it needs a
              person. The Inbox tab lists exactly what.
            </li>
            <li>
              <strong className="text-body">Conflicts</strong> — the branch and the base
              branch changed the same lines; the author has to resolve it.
            </li>
          </ul>
        </details>

        {pageData.items.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            {board.pullRequests.length === 0
              ? "No open pull requests right now. When someone opens one, it appears here and the checks start on their own."
              : "No pull requests match this search and filter. Clear the search, or pick a different filter above."}
          </p>
        ) : (
          <>
            <div className="mt-2 divide-y divide-line">
              {pageData.items.map((pr) => (
                <PrRow key={pr.number ?? pr.title} pr={pr} repoLabel={board.repoLabel} />
              ))}
            </div>
            <LcPager
              page={pageData.page}
              pages={pageData.pages}
              total={pageData.total}
              noun="pull requests"
              onPage={setPage}
            />
          </>
        )}
      </div>
    </section>
  );
}

export function LiveCenterBoard() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [board, setBoard] = useState<LiveCenterBoardView | null>(null);
  const [minutes, setMinutes] = useState<LiveCenterMinutesView | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<TabId>("overview");
  const [prFilter, setPrFilter] = useState<LiveCenterBoardFilter>("all");
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNote, setRefreshNote] = useState("");
  const [dashboard, setDashboard] = useState<CustomerDashboard | null>(null);
  const [bindings, setBindings] = useState<GitHubBindingsView | null>(null);
  const [seats, setSeats] = useState<MgovSeatsView | null>(null);
  const [seatNotice, setSeatNotice] = useState("");
  const [selected, setSelected] = useState<MgovSelectedRepo | null>(null);
  const [boardError, setBoardError] = useState("");
  const [decisions, setDecisions] = useState<MgovDecisionRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<{ message: string; details: string[] } | null>(null);
  const [connectBusy, setConnectBusy] = useState(false);
  const [connectFailed, setConnectFailed] = useState(false);
  const selectedRef = useRef<MgovSelectedRepo | null>(null);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  const startedRef = useRef(false);
  const refreshingRef = useRef(false);
  const pausedRef = useRef(false);
  const frozenRef = useRef(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  // The interval callback reads the current pause/freeze state through
  // refs; they are synced in an effect, never during render.
  useEffect(() => {
    pausedRef.current = paused;
    frozenRef.current = frozen;
  }, [paused, frozen]);

  // The account rail's "Runner minutes" entry deep-links here as
  // /account/live-center/#minutes: resolve the active tab from the
  // URL hash on mount and whenever the hash changes (a hash-only
  // navigation while already on this page fires hashchange, not a
  // remount). An absent or unknown hash keeps the Overview default.
  useEffect(() => {
    const syncTabFromHash = () => setTab(liveCenterTabFromHash(window.location.hash));
    syncTabFromHash();
    window.addEventListener("hashchange", syncTabFromHash);
    return () => window.removeEventListener("hashchange", syncTabFromHash);
  }, []);

  function handleLoadError(caught: unknown) {
    if (caught instanceof CustomerApiError && caught.status === 401) {
      setPhase("signed-out");
      return;
    }
    setError(caught instanceof Error ? caught.message : "The Live Center could not be loaded.");
    setPhase("error");
  }

  async function loadMinutes() {
    try {
      const raw = await customerApi<unknown>(API_BASE, "/customer/live-center/minutes", { method: "GET" });
      setMinutes(normalizeLiveCenterMinutes(raw));
    } catch {
      // Minutes are best-effort: the tab renders its not-configured
      // state and the board is unaffected.
      setMinutes(normalizeLiveCenterMinutes(null));
    }
  }

  function errorBox(caught: unknown, fallback: string): { message: string; details: string[] } {
    if (caught instanceof CustomerApiError) {
      return { message: caught.message, details: caught.details ?? [] };
    }
    return { message: fallback, details: [] };
  }

  async function loadDecisions(repo: MgovSelectedRepo) {
    try {
      const raw = await customerApi<unknown>(API_BASE, mgovDecisionsPath(repo.fullName, 100), { method: "GET" });
      if (selectedRef.current?.fullName === repo.fullName) setDecisions(normalizeDecisions(raw));
    } catch {
      if (selectedRef.current?.fullName === repo.fullName) setDecisions([]);
    }
  }

  // Reads the tenant board for one repository and renders it as
  // reported. A failed read keeps the last good board only when the
  // caller asks (the minute refresh); a repository switch clears it
  // so one repository's queue is never shown under another's name.
  async function loadBoard(repo: MgovSelectedRepo, keepBoard = false): Promise<boolean> {
    if (!keepBoard) {
      setBoard(null);
      setDecisions([]);
    }
    setBoardError("");
    try {
      const raw = await customerApi<unknown>(API_BASE, mgovBoardPath(repo), { method: "GET" });
      if (selectedRef.current?.fullName !== repo.fullName) return false;
      setBoard(normalizeLiveCenterBoard(raw));
      void loadDecisions(repo);
      return true;
    } catch (caught) {
      if (selectedRef.current?.fullName !== repo.fullName) return false;
      if (caught instanceof CustomerApiError && caught.status === 401) {
        setPhase("signed-out");
        return false;
      }
      setBoardError(
        caught instanceof CustomerApiError && caught.status === 503
          ? "Merge Governance is being switched on — your queue will appear here once it is live."
          : "Your queue could not be loaded just now. Nothing is wrong with your connection settings.",
      );
      return false;
    }
  }

  async function loadSeats() {
    try {
      const raw = await customerApi<unknown>(API_BASE, "/customer/subscriptions/merge-governance/seats", { method: "GET" });
      setSeats(seatSummaryView(raw));
    } catch {
      setSeats(null);
    }
  }

  async function connectGitHub() {
    if (connectBusy) return;
    setConnectBusy(true);
    setConnectFailed(false);
    try {
      const result = await customerApi<{ installUrl?: string }>(API_BASE, "/customer/github/connect-link", { method: "GET" });
      if (result.installUrl) {
        window.location.assign(result.installUrl);
        return;
      }
      setConnectFailed(true);
    } catch {
      setConnectFailed(true);
    } finally {
      setConnectBusy(false);
    }
  }

  async function loadAccount(): Promise<CustomerDashboard> {
    return customerApi<CustomerDashboard>(API_BASE, "/customer/account", { method: "GET" });
  }

  async function loadBindings(
    fallback?: GitHubBindingsView,
  ): Promise<GitHubBindingsView> {
    try {
      const raw = await customerApi<unknown>(API_BASE, "/customer/github/bindings", { method: "GET" });
      const view = normalizeGitHubBindings(raw);
      setBindings(view);
      return view;
    } catch {
      const view = fallback ?? NOT_CONNECTED_BINDINGS;
      setBindings(view);
      return view;
    }
  }

  async function enableRepository(repository: GitHubBindingsRepository) {
    if (!dashboard || busy) return;
    const request = buildEnableRequest(repository);
    const target = selectedRepo(repository.fullName);
    if (!request || !target) {
      setActionError({ message: "This repository is not connected through an installation yet, so it cannot be enabled.", details: [] });
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await customerApi<Record<string, never>>(API_BASE, "/customer/merge-governance/enable", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify(request),
      });
      selectedRef.current = target;
      setSelected(target);
      // Re-read the reported governance state so the selector shows
      // Governed and drops the Enable button immediately. If that
      // read fails, the successful Enable itself is the proof used
      // for this one repository; every other row stays as reported.
      const fallback = bindings
        ? {
            ...bindings,
            repositories: bindings.repositories.map((entry) =>
              entry.fullName === repository.fullName
                ? { ...entry, governanceEnabled: true, paused: false }
                : entry,
            ),
          }
        : undefined;
      await loadBindings(fallback);
      await loadBoard(target);
    } catch (caught) {
      setActionError(errorBox(caught, "This repository could not be enabled just now."));
    } finally {
      setBusy(false);
    }
  }

  async function selectRepository(fullName: string) {
    const target = selectedRepo(fullName);
    if (!target) return;
    selectedRef.current = target;
    setSelected(target);
    await loadBoard(target);
  }

  async function writeRules(rules: Record<string, unknown>) {
    if (!dashboard || !selected || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await customerApi<Record<string, never>>(API_BASE, "/customer/merge-governance/rules", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify({ owner: selected.owner, repo: selected.repo, rules }),
      });
      await loadBoard(selected, true);
    } catch (caught) {
      setActionError(errorBox(caught, "Your setting could not be saved just now."));
    } finally {
      setBusy(false);
    }
  }

  async function setSeatMode(mode: MgovSeatMode) {
    if (!dashboard || busy) return;
    const request = buildModeRequest(mode);
    if (!request) return;
    setBusy(true);
    setActionError(null);
    setSeatNotice("");
    try {
      await customerApi<Record<string, never>>(API_BASE, "/customer/subscriptions/merge-governance/seats/mode", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify(request),
      });
      await loadSeats();
    } catch (caught) {
      setActionError(errorBox(caught, "Seat mode could not be changed just now."));
    } finally {
      setBusy(false);
    }
  }

  async function inviteSeat(inviteRaw: string): Promise<boolean> {
    if (!dashboard || busy) return false;
    const request = buildInviteRequest(inviteRaw);
    if (!request) {
      setActionError({ message: "Enter an email address or a GitHub username to invite.", details: [] });
      return false;
    }
    setBusy(true);
    setActionError(null);
    setSeatNotice("");
    try {
      const result = await customerApi<{ result?: string }>(API_BASE, "/customer/subscriptions/merge-governance/seats/invite", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify(request),
      });
      setSeatNotice(
        result.result === "already_active"
          ? "That developer already has an active seat."
          : result.result === "already_invited"
            ? "That developer is already invited."
            : "Invited. They activate when they accept, against a purchased seat.",
      );
      await loadSeats();
      return true;
    } catch (caught) {
      setActionError(errorBox(caught, "That invitation could not be sent just now."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function acceptInvite(acceptAccountRaw: string): Promise<boolean> {
    if (!dashboard || busy) return false;
    const request = buildAcceptRequest(acceptAccountRaw);
    if (!request) {
      setActionError({ message: "Enter the purchaser's account ID (acct_…) to accept against.", details: [] });
      return false;
    }
    setBusy(true);
    setActionError(null);
    setSeatNotice("");
    try {
      const result = await customerApi<{ result?: string }>(API_BASE, "/customer/subscriptions/merge-governance/seats/accept", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify(request),
      });
      setSeatNotice(
        result.result === "already_active"
          ? "Your seat is already active."
          : "Your seat is active — welcome aboard.",
      );
      await loadSeats();
      return true;
    } catch (caught) {
      setActionError(errorBox(caught, "That invitation could not be accepted just now."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let active = true;

    async function load() {
      try {
        // The session gate comes first, exactly like the other
        // account pages: this call fails with 401 invalid_session
        // unless the customer is signed in, and nothing else is
        // requested without a proven session. There is no guest view.
        const account = await loadAccount();
        if (!active) return;
        setDashboard(account);
        setPhase("ready");
        void loadMinutes();
        void loadSeats();
      } catch (caught) {
        if (!active) return;
        handleLoadError(caught);
        return;
      }
      // Connected repositories decide which board opens. A bindings
      // failure reads as not connected, exactly as the standalone
      // Merge Governance page treated it — never an error dump.
      const view = await loadBindings();
      if (!active) return;
      const initial = initialRepository(view.repositories);
      if (initial) {
        selectedRef.current = initial;
        setSelected(initial);
        await loadBoard(initial);
      }
    }

    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh(manual: boolean) {
    if (refreshingRef.current) return;
    if (frozenRef.current) {
      if (manual) setRefreshNote("This page is frozen on the snapshot below — unfreeze it to see fresh numbers.");
      return;
    }
    refreshingRef.current = true;
    setRefreshing(true);
    try {
      const repo = selectedRef.current;
      if (repo) {
        const ok = await loadBoard(repo, true);
        setRefreshNote(ok ? "" : "Couldn't refresh just now — showing the last good board.");
      }
      void loadMinutes();
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (phase !== "ready") return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (pausedRef.current || frozenRef.current) return;
      void refresh(false);
    }, REFRESH_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Animations pause while the board is scrolled off-screen, so a
  // long page left open does not burn cycles (the .lc-paused rules
  // live with the other lc- classes in globals.css).
  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          node.classList.toggle("lc-paused", !entry.isIntersecting);
        }
      },
      { threshold: 0.02 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [phase]);

  // Tab counts read the same totals the views themselves show: Pull
  // requests and Queue both page over every open pull request, Checks
  // counts the runs its list shows, Runners headlines its busy count,
  // and Inbox totals every item waiting in its groups. Overview,
  // Statistics, and Minutes carry no count — the approved design
  // keeps those tabs plain.
  const tabCounter = (id: TabId): string | null => {
    if (!board) return null;
    switch (id) {
      case "prs":
        return String(board.pullRequests.length);
      case "runs":
        return String(board.runs.length);
      case "runners":
        return String(board.runners.busyCount);
      case "inbox":
        return String(board.inboxItems);
      default:
        return null;
    }
  };

  if (phase === "loading") {
    return (
      <main className="w-full bg-loading-canvas text-loading-text">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <p className="text-sm">
          Loading your Live Center — first proving your session, then fetching the newest board
          from GitHub.
        </p>
        </div>
      </main>
    );
  }

  if (phase === "signed-out") {
    return (
      <main className="w-full bg-canvas text-body">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-ink">You are signed out</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Sign in to see your Live Center. There is no guest view — the board shows your
          repositories&rsquo; private merge queue, so it only ever renders behind your session.
        </p>
        <p className="mt-4">
          <Link href="/account/" className={LC_BTN}>
            Go to your account to sign in
          </Link>
        </p>
        </div>
      </main>
    );
  }


  if (phase === "error") {
    return (
      <main className="w-full bg-canvas text-body">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-ink">The Live Center could not be loaded</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          {error || "Something went wrong while loading the board."} Nothing about your
          repositories changed — this page simply could not read the board just now.
        </p>
        <p className="mt-4">
          <button type="button" onClick={() => window.location.reload()} className={LC_BTN}>
            Reload the page to try again
          </button>
        </p>
        </div>
      </main>
    );
  }

  const activeTabLabel = TABS.find((entry) => entry.id === tab)?.label ?? "Queue dashboard";
  const governorLine = board
    ? board.automation.state === "active"
      ? `Governor App: connected — automation active${board.automation.rulesVersion ? `, rules ${board.automation.rulesVersion}` : ""}${board.automation.lastEvaluatedAt ? `, last evaluated ${formatRelativeTimeWords(board.automation.lastEvaluatedAt) || "just now"}` : ""}.`
      : board.automation.state === "paused"
        ? "Governor App: connected — automation paused for this repository."
        : "Governor App: status not reported by this board read yet."
    : "Governor App: waiting for the first board read.";
  const invalidBatch = () =>
    setActionError({ message: "Batch size must be a whole number between 1 and 50.", details: [] });
  const invalidSetting = (message: string) => setActionError({ message, details: [] });
  const goTab = (id: TabId) => {
    setTab(id);
  };

  return (
    <main
      className="w-full bg-canvas text-body"
      style={{ fontFamily: "var(--font-manrope), Manrope, var(--font-geist-sans), Arial, Helvetica, sans-serif" }}
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div ref={wrapRef}>
        <Link href="/account/" className="text-sm text-muted underline-offset-2 hover:text-body hover:underline">
          ← Back to your account
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-2xl">
            <p className="break-words text-sm text-muted">
              Merge Governance ›{" "}
              {selected ? (
                <a
                  href={githubRepoUrl(selected.fullName)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono font-semibold text-body underline-offset-2 hover:underline"
                >
                  {selected.repo}
                </a>
              ) : (
                "no repository selected"
              )}{" "}
              › {activeTabLabel}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold text-ink">Live Center</h1>
            <p className="mt-1 text-sm text-muted">{governorLine}</p>
            <p className="mt-1 text-sm text-muted">
              Your merge queue, checks, runners, statistics, and seats
              {selected ? (
                <>
                  {" "}for <span className="font-mono font-medium text-body">{selected.fullName}</span>
                </>
              ) : null}{" "}
              — this page refreshes itself every minute
              {board?.generatedAt
                ? `; data as of ${formatDataAsOf(board.generatedAt) || formatRelativeTime(board.generatedAt) || "just now"}`
                : ""}
              .
            </p>
            {seats ? (
              <p className="mt-2 text-sm text-muted">
                Seats: {seats.purchasedSeats} purchased · {seats.activeSeats} active ·{" "}
                {seats.availableSeats} available.{" "}
                <button
                  type="button"
                  onClick={() => goTab("seats")}
                  className="font-semibold text-accent underline"
                >
                  Manage seats and billing
                </button>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2 max-[767px]:hidden">
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              aria-pressed={paused}
              title="Pauses the automatic refresh — the numbers stay as they are until you resume or press Refresh. The queue itself is not paused."
              className={LC_BTN}
            >
              {paused ? "Resume refresh" : "Pause"}
            </button>
            <button
              type="button"
              onClick={() => setFrozen((value) => !value)}
              aria-pressed={frozen}
              title="Freezes this page on the snapshot you are looking at now — nothing on the page changes until you unfreeze. Good for comparing numbers side by side."
              className={LC_BTN}
            >
              {frozen ? "Unfreeze" : "Freeze"}
            </button>
            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              title="Fetches the newest board from GitHub right now, instead of waiting for the next automatic refresh."
              className={`${LC_BTN} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        {board?.dataStale && !frozen ? (
          <p className="mt-3 rounded-xl border border-warning bg-warning-soft px-3 py-2 text-sm text-warning">
            This board is showing the last good snapshot
            {board?.generatedAt
              ? ` — data as of ${formatDataAsOf(board?.generatedAt) || formatRelativeTime(board?.generatedAt)}`
              : ""}{" "}
            — GitHub could not be re-read just now, so runner, queue, and check states may have
            changed since then. Nothing on this page is presented as current until a fresh read
            succeeds.
          </p>
        ) : null}
        {frozen ? (
          <p className="mt-3 rounded-xl border border-accent bg-accent-soft px-3 py-2 text-sm text-accent">
            This page is frozen on the snapshot from{" "}
            {board?.generatedAt ? formatRelativeTime(board?.generatedAt) || "just now" : "this load"} —
            the numbers cannot move while you compare them. Unfreeze to see fresh numbers.
          </p>
        ) : null}
        {paused && !frozen ? (
          <p className="mt-3 rounded-xl border border-line bg-panel px-3 py-2 text-sm text-body">
            Automatic refresh is paused — you are reading the board as it was. Press Resume refresh
            or Refresh to see the newest numbers.
          </p>
        ) : null}
        {refreshNote ? (
          <p className="mt-3 rounded-xl border border-warning bg-warning-soft px-3 py-2 text-sm text-warning">
            {refreshNote}
          </p>
        ) : null}

        {actionError ? (
          <div role="alert" className="mt-4 rounded-xl border border-danger bg-danger-soft p-4 text-sm text-danger">
            <p>{actionError.message}</p>
            {actionError.details.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {actionError.details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <RepositoryPanel
          apiBase={API_BASE}
          bindings={bindings}
          selected={selected}
          busy={busy}
          connectBusy={connectBusy}
          connectFailed={connectFailed}
          boardPaused={board?.summary.paused ?? false}
          onConnect={() => void connectGitHub()}
          onSelect={(fullName) => void selectRepository(fullName)}
          onEnable={(repository) => void enableRepository(repository)}
        />

        <div className="mt-5 min-w-0">
            <nav
              id="live-center-top-menu"
              aria-label="Live Center views"
              className="max-w-full rounded-3xl p-3 text-white"
              style={LC_NAVY_STYLE}
            >
              {TOP_MENU.map((group) => (
                <div
                  key={group.section}
                  className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 last:mb-0"
                >
                  <p className="w-full px-2 pt-1 text-[11px] font-bold uppercase tracking-[0.18em] text-white/60 sm:w-24 sm:shrink-0 sm:pt-0">
                    {group.section}
                  </p>
                  <ul className="flex min-w-0 flex-1 flex-wrap gap-1">
                    {group.tabs.map((entry) => {
                      const counter = tabCounter(entry.id);
                      const active = tab === entry.id || (entry.id === "overview" && tab === "queue");
                      return (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => goTab(entry.id)}
                            aria-current={active ? "page" : undefined}
                            className={`flex min-h-11 max-w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
                              active
                                ? "bg-white font-semibold text-[#071B36] shadow-sm"
                                : "text-white/80 hover:bg-white/10 hover:text-white"
                            }`}
                          >
                            <span className="min-w-0 break-words">{entry.label}</span>
                            {counter !== null ? (
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-xs ${
                                  active ? "bg-[#071B36]/10 text-[#071B36]" : "bg-white/15 text-white"
                                }`}
                              >
                                {counter}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>

          <div className="mt-4 min-w-0">
            {tab === "seats" ? (
              <SeatsPanel
                seats={seats}
                busy={busy}
                seatNotice={seatNotice}
                onMode={(mode) => void setSeatMode(mode)}
                onInvite={inviteSeat}
                onAccept={acceptInvite}
              />
            ) : tab === "minutes" ? (
              minutes ? (
                <LiveCenterMinutes minutes={minutes} />
              ) : (
                <p className="text-sm text-muted">Loading your minutes…</p>
              )
            ) : !board ? (
              <div className={LC_PANEL}>
                {boardError ? (
                  <p className="rounded-xl border border-warning bg-warning-soft px-3 py-2 text-sm text-warning">
                    {boardError}
                  </p>
                ) : selected ? (
                  <p className="text-sm text-muted">Loading your queue for {selected.fullName}…</p>
                ) : bindings && !bindings.connected ? (
                  <p className="text-sm text-body">
                    Connect GitHub above and press Enable on a repository — its queue, checks,
                    runners, and statistics then fill this console on their own.
                  </p>
                ) : bindings && bindings.repositories.length === 0 ? (
                  <p className="text-sm text-body">
                    No repositories are available to govern yet. Install the SolveLang app on the
                    repositories you want governed, then come back here.
                  </p>
                ) : (
                  <p className="text-sm text-muted">Loading your connected repositories…</p>
                )}
              </div>
            ) : (
              <>
                {tab === "overview" || tab === "queue" ? (
                  <div className="space-y-4">
                    <QueueDashboard
                      board={board}
                      seats={seats}
                      decisions={decisions}
                      busy={busy}
                      onWriteRules={(rules) => void writeRules(rules)}
                      onOpenSettings={() => goTab("config")}
                      onOpenActivity={() => goTab("activity")}
                    />
                    <OverviewExtra
                      board={board}
                      onShowFailing={() => {
                        setPrFilter("failing");
                        goTab("prs");
                      }}
                      onOpenQueue={() => goTab("overview")}
                      onOpenInbox={() => goTab("inbox")}
                    />
                  </div>
                ) : null}
                {tab === "stats" ? <LiveCenterStats board={board} /> : null}
                {tab === "config" ? (
                  <div className="space-y-4">
                    <QueueSettings
                      key={`${selected?.fullName ?? ""}-${board.rules?.batchSize ?? ""}-${board.rules?.scheduling ? `${board.rules.scheduling.schedulingMode}-${board.rules.scheduling.parallelChecks}-${board.rules.scheduling.batchWait}-${board.rules.scheduling.speculative}` : "no-scheduling"}`}
                      board={board}
                      busy={busy}
                      onWriteRules={(rules) => void writeRules(rules)}
                      onInvalidBatch={invalidBatch}
                      onInvalid={invalidSetting}
                    />
                    <QueueControls
                      key={`controls-${selected?.fullName ?? ""}-${board.rules?.batchSize ?? ""}`}
                      board={board}
                      decisions={decisions}
                      busy={busy}
                      onWriteRules={(rules) => void writeRules(rules)}
                      onInvalidBatch={invalidBatch}
                    />
                    <LiveCenterConfig board={board} />
                  </div>
                ) : null}
                {tab === "priorities" ? (
                  <PrioritiesScopes
                    board={board}
                    busy={busy}
                    onWriteRules={(rules) => void writeRules(rules)}
                    onInvalid={invalidSetting}
                  />
                ) : null}
                {tab === "protections" ? (
                  <ProtectionsFreezes
                    board={board}
                    busy={busy}
                    onWriteRules={(rules) => void writeRules(rules)}
                    onInvalid={invalidSetting}
                  />
                ) : null}
                {tab === "activity" ? <ActivityLog decisions={decisions} /> : null}
                {tab === "conflicts" ? <ConflictResolution board={board} /> : null}
                {tab === "prs" ? (
                  <PullRequestsView board={board} filter={prFilter} onFilterChange={setPrFilter} />
                ) : null}
                {tab === "runs" ? <LiveCenterRuns board={board} /> : null}
                {tab === "runners" ? <LiveCenterRunners board={board} /> : null}
                {tab === "inbox" ? <LiveCenterInbox board={board} /> : null}
              </>
            )}
          </div>
        </div>
      </div>
      </div>
      <div aria-hidden="true" className="h-20 min-[768px]:hidden" />
      <LiveCenterMobileBar
        pageFrozen={frozen}
        refreshPaused={paused}
        refreshing={refreshing}
        onToggleFreezePage={() => setFrozen((value) => !value)}
        onTogglePauseRefresh={() => setPaused((value) => !value)}
        onRefresh={() => void refresh(true)}
      />
    </main>
  );
}
