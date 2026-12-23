// Queue-dashboard derivations for the Live Center first screen: the
// needs-attention strip and the batch panel (forming state, countdown,
// ETA). Pure functions over the board payload the page already reads —
// every item below is derived from reported board/seat data, and an
// estimate is always labeled with the recorded number it came from.
// When the board carries no basis for an ETA, the ETA is null and the
// panel says so instead of showing a guessed time.

import {
  formatFreezeInstant,
  type LiveCenterBatchMember,
  type LiveCenterBoardView,
} from "./live-center";
import {
  governanceState,
  type MgovDecisionRow,
  type MgovSeatCounts,
} from "./merge-governance-account";

export type NeedsAttentionSeverity = "danger" | "info";

export type NeedsAttentionItem = {
  key: string;
  severity: NeedsAttentionSeverity;
  title: string;
  detail: string;
  prNumber: number | null;
};

// Everything on the dashboard that needs a person, in the order a
// person should clear it: a failing head blocks the whole queue,
// conflicts block their authors, exhausted seats block new members,
// and a frozen/paused queue (usually the owner's own choice) explains
// why nothing is moving. An empty list renders no strip at all.
export function needsAttentionItems(
  board: LiveCenterBoardView,
  seats: MgovSeatCounts | null | undefined,
): NeedsAttentionItem[] {
  const items: NeedsAttentionItem[] = [];
  const head = board.pullRequests[0] ?? null;

  if (head && (head.stage === "failing" || head.failed > 0 || head.gate.state === "failing")) {
    const failing = head.failing.length > 0 ? `: ${head.failing.slice(0, 3).join(", ")}` : "";
    items.push({
      key: "head-failing",
      severity: "danger",
      title: "Head of queue is failing",
      detail:
        `#${head.number ?? "?"} ${head.title} — ${head.failed} failing check` +
        `${head.failed === 1 ? "" : "s"}${failing}. Nothing behind it can merge until it ` +
        `passes or leaves the queue.`,
      prNumber: head.number,
    });
  }

  const conflicts = board.pullRequests.filter((pr) => pr.mergeableState === "dirty");
  if (conflicts.length > 0) {
    const numbers = conflicts
      .slice(0, 5)
      .map((pr) => `#${pr.number ?? "?"}`)
      .join(", ");
    items.push({
      key: "conflicts",
      severity: "danger",
      title: `${conflicts.length} pull request${conflicts.length === 1 ? "" : "s"} with merge conflicts`,
      detail: `${numbers}${conflicts.length > 5 ? ` and ${conflicts.length - 5} more` : ""} — each waits for its author to resolve and push.`,
      prNumber: conflicts.length === 1 ? conflicts[0].number : null,
    });
  }

  if (seats && seats.purchasedSeats > 0 && seats.availableSeats <= 0) {
    items.push({
      key: "seats-exhausted",
      severity: "danger",
      title: "All seats are in use",
      detail:
        `${seats.activeSeats} of ${seats.purchasedSeats} purchased seats are active and none ` +
        `are available — a new member cannot be seated until a seat frees up or more are added.`,
      prNumber: null,
    });
  }

  const state = governanceState(board);
  if (state.kind !== "active") {
    const until = state.frozenUntil ? ` until ${formatFreezeInstant(state.frozenUntil)}` : "";
    items.push({
      key: "queue-held",
      severity: "info",
      title: state.kind === "paused" ? "Queue paused" : "Queue frozen",
      detail: `No merge-bound batches are planned while this is in force${until}. Unfreeze from the controls below to resume.`,
      prNumber: null,
    });
  } else if (board.automation.state === "paused") {
    items.push({
      key: "automation-paused",
      severity: "info",
      title: "Automation paused for this repository",
      detail: "The Governor reports automation paused, so queued pull requests are not being batched.",
      prNumber: null,
    });
  }

  if (board.dataStale) {
    items.push({
      key: "data-stale",
      severity: "danger",
      title: "Board data may be out of date",
      detail:
        "This is the last good snapshot — the queue could not be re-read just now, so the " +
        "states above may already have changed.",
      prNumber: null,
    });
  }

  return items;
}

export type BatchPanelKind = "held" | "forming" | "blocked" | "waiting" | "empty";

export type BatchCountdown = {
  label: string;
  targetIso: string;
};

export type BatchPanelState = {
  kind: BatchPanelKind;
  headline: string;
  detail: string;
  members: LiveCenterBatchMember[];
  batchSize: number;
  slotsOpen: number;
  blockedBy: LiveCenterBatchMember | null;
  countdown: BatchCountdown | null;
  // Estimated milliseconds for the current batch cycle, or null when
  // the board carries no recorded basis for an estimate.
  etaMs: number | null;
  etaBasis: string;
};

// The most recent recorded median check runtime, scanning the daily
// history newest-first. Null when no day recorded one.
export function latestRuntimeMedianMs(board: LiveCenterBoardView): number | null {
  for (let index = board.history.daily.length - 1; index >= 0; index -= 1) {
    const value = board.history.daily[index].runtimeMedianMs;
    if (value !== null && Number.isFinite(value) && value > 0) return value;
  }
  return null;
}

function futureIso(iso: string, now: Date): boolean {
  const then = Date.parse(iso || "");
  return Number.isFinite(then) && then > now.getTime();
}

export function batchPanelState(board: LiveCenterBoardView, now: Date = new Date()): BatchPanelState {
  const batch = board.batch;
  const batchSize =
    batch.batchSize > 0 ? batch.batchSize : board.rules && board.rules.batchSize > 0 ? board.rules.batchSize : batch.members.length;
  const slotsOpen = Math.max(0, batchSize - batch.members.length);
  const state = governanceState(board);
  const runtimeMedianMs = latestRuntimeMedianMs(board);
  const noEtaBasis =
    "No recorded check runtime yet, so no ETA is shown rather than a guessed one.";

  if (state.kind !== "active") {
    return {
      kind: "held",
      headline: state.kind === "paused" ? "Batching held — queue paused" : "Batching held — queue frozen",
      detail:
        "No merge-bound batch is planned while the queue is held. The queue order below is " +
        "kept exactly as it is, ready to resume.",
      members: batch.members,
      batchSize,
      slotsOpen,
      blockedBy: batch.blockedBy,
      countdown: futureIso(state.frozenUntil, now)
        ? { label: "Queue resumes in", targetIso: state.frozenUntil }
        : null,
      etaMs: null,
      etaBasis: "No ETA while the queue is held — the resume time above is the board's own reported end of the hold.",
    };
  }

  const nextFreezeCountdown: BatchCountdown | null = futureIso(board.summary.nextFreezeAt, now)
    ? { label: "Next scheduled freeze starts in", targetIso: board.summary.nextFreezeAt }
    : null;

  if (batch.proposed && batch.members.length > 0) {
    return {
      kind: "forming",
      headline: `Batch forming — ${batch.members.length} of ${batchSize} slots filled`,
      detail:
        slotsOpen > 0
          ? `${slotsOpen} slot${slotsOpen === 1 ? "" : "s"} still open for ready pull requests behind the head.`
          : "The batch is full; it merges as one once its checks pass.",
      members: batch.members,
      batchSize,
      slotsOpen,
      blockedBy: batch.blockedBy,
      countdown: nextFreezeCountdown,
      etaMs: runtimeMedianMs,
      etaBasis:
        runtimeMedianMs !== null
          ? "Estimate from the most recent recorded median check runtime. The actual time depends on the checks now running."
          : noEtaBasis,
    };
  }

  if (batch.blockedBy || batch.stoppedReason) {
    const blocker = batch.blockedBy
      ? `#${batch.blockedBy.number ?? "?"} ${batch.blockedBy.title}`
      : "the head of the queue";
    return {
      kind: "blocked",
      headline: "Next batch cannot form yet",
      detail: batch.stoppedReason
        ? `Held by ${blocker} — ${batch.stoppedReason}`
        : `Held by ${blocker}. The batch forms once it is ready or leaves the queue.`,
      members: batch.members,
      batchSize,
      slotsOpen,
      blockedBy: batch.blockedBy,
      countdown: nextFreezeCountdown,
      etaMs: null,
      etaBasis: "No ETA while the batch is blocked — it depends on the blocking pull request, not on check time.",
    };
  }

  if (board.pullRequests.length === 0) {
    return {
      kind: "empty",
      headline: "No batch forming",
      detail: "The queue is empty. The next ready pull request starts a batch of up to " +
        `${batchSize > 0 ? batchSize : "the configured number of"} on its own.`,
      members: [],
      batchSize,
      slotsOpen,
      blockedBy: null,
      countdown: nextFreezeCountdown,
      etaMs: null,
      etaBasis: noEtaBasis,
    };
  }

  const head = board.pullRequests[0];
  return {
    kind: "waiting",
    headline: "Waiting on the head of the queue",
    detail:
      `#${head.number ?? "?"} ${head.title} is ${head.stage === "checking" ? "still checking" : "not ready yet"} — ` +
      `the next batch forms around it once it is ready.`,
    members: batch.members,
    batchSize,
    slotsOpen,
    blockedBy: batch.blockedBy,
    countdown: nextFreezeCountdown,
    etaMs: runtimeMedianMs,
    etaBasis:
      runtimeMedianMs !== null
        ? "Estimate for one batch cycle from the most recent recorded median check runtime, once the head is ready."
        : noEtaBasis,
  };
}

// Milliseconds until an ISO instant, floored at zero; null when the
// instant does not parse.
export function countdownMs(targetIso: string, now: Date = new Date()): number | null {
  const then = Date.parse(targetIso || "");
  if (!Number.isFinite(then)) return null;
  return Math.max(0, then - now.getTime());
}

// Compact countdown text: "2d 3h", "3h 12m", "12m 05s", "45s", "now".
export function formatCountdown(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return "now";
  const totalSeconds = Math.ceil(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  return `${seconds}s`;
}

// --- Right-rail activity -------------------------------------------------
// The dashboard rail reads the same decisions list as the full
// Activity log. Sorting is by recorded timestamp, newest first;
// rows without a parseable timestamp keep their reported order after
// the dated rows instead of being dropped or guessed at.

export function latestActivity(
  decisions: readonly MgovDecisionRow[],
  limit: number,
): MgovDecisionRow[] {
  const dated = decisions
    .map((decision, index) => ({ decision, index, at: Date.parse(decision.ts || "") }))
    .sort((a, b) => {
      const aAt = Number.isFinite(a.at) ? a.at : -Infinity;
      const bAt = Number.isFinite(b.at) ? b.at : -Infinity;
      if (bAt !== aAt) return bAt - aAt;
      return a.index - b.index;
    })
    .map((entry) => entry.decision);
  return dated.slice(0, Math.max(0, limit));
}

export type ActivityTone = "success" | "danger" | "info";

// Status colour for a decision action, from the action words the
// Governor itself records. Anything unrecognized stays neutral blue —
// colour never invents a verdict the record does not carry.
export function activityTone(action: string | undefined): ActivityTone {
  const words = (action || "").toLowerCase();
  if (/(merge|merged|approved|passed|resumed|unfrozen|enabled)/.test(words)) return "success";
  if (/(fail|failed|dequeue|dequeued|removed|ejected|frozen|paused|blocked|conflict)/.test(words)) {
    return "danger";
  }
  return "info";
}

// --- Mobile bottom action bar -------------------------------------------
// Labels for the thumb-reach Freeze / Pause / Refresh bar. The words
// mirror the header actions exactly, so the same control never wears
// two names across viewports.

export type MobileActionState = {
  pageFrozen: boolean;
  refreshPaused: boolean;
  refreshing: boolean;
};

export function mobileActionLabels(state: MobileActionState): {
  freeze: string;
  pause: string;
  refresh: string;
} {
  return {
    freeze: state.pageFrozen ? "Unfreeze" : "Freeze",
    pause: state.refreshPaused ? "Resume refresh" : "Pause",
    refresh: state.refreshing ? "Refreshing…" : "Refresh",
  };
}
