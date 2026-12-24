// Data-shaping helpers for the Live Center board. The board JSON comes
// from the Merge Governance pilot through the api-access proxy unchanged;
// these helpers normalize it defensively into exactly what the page
// renders, so a missing or partial section degrades to an empty state
// instead of breaking the whole board.
//
// The pilot payload is one board object: `queue` (the governed pull
// requests, in queue order), `checks` (per-PR check summaries keyed by
// PR number), `activity` (recent workflow runs with their jobs and
// runner names), `ownerActions` (what is waiting on the owner, per PR),
// and `batches` (the batch planner's current proposal). Payload v2 adds
// `checkDetails` (every check's own row per PR), a server-computed
// `stage` per PR from the corrected Ready definition (the required
// gate registered green on the current head, the full battery
// terminal, the base the default branch, not a draft), `gate` and
// `review` state per PR, `history` (merged/removed lists plus the
// daily series), and a `pagination` block. Everything the board shows
// — stat tiles, pipeline stages, rich PR rows, grouped owner actions,
// the batch story, the statistics history — is derived here from that
// payload; nothing is invented: a field the payload does not carry
// stays empty, and for older payloads without a server stage the
// stage falls back to the local derivation below.

export type LiveCenterStage = "queue" | "checking" | "failing" | "ready";

export type LiveCenterQueueEntry = {
  number: number | null;
  title: string;
  position: number;
  state: string;
  author: string;
  draft: boolean;
  stage: LiveCenterStage;
  baseRef: string;
  headRef: string;
};

export type LiveCenterCheckRun = {
  name: string;
  kind: string;
  status: string;
  conclusion: string;
  required: boolean | null;
  durationMs: number | null;
  startedAt: string;
  completedAt: string;
};

export type LiveCenterReviewState = "approved" | "changes_requested" | "review_required" | "none";

export type LiveCenterReview = {
  state: LiveCenterReviewState;
  approvals: string[];
  changesRequestedBy: string[];
  requestedReviewers: string[];
};

export type LiveCenterGateState = "passed" | "failing" | "pending" | "missing" | "unknown";

export type LiveCenterGate = {
  state: LiveCenterGateState;
  checks: string[];
};

// Governor proof evidence on a queue entry (backend Dec 22, 2026):
// derived from live gate evidence at board read, source always
// "live-gate-evidence" — generated, never quoted from a posted
// comment. Older payloads omit it and normalize to null.
export type LiveCenterProofComment = {
  text: string;
  gateState: string;
  requiredChecks: string[] | null;
  checks: { passed: number; total: number; failed: number; pending: number };
  headSha: string | null;
  stage: string | null;
  generatedAt: string;
  source: string;
};

// Per-file conflict strategy (governor Stack E4): derived from
// changed-file overlap, never an automatic resolution —
// autoResolution is always false and admissionBlocker stays true.
// filesKnown false means either side's file list was unknown, so
// perFile is empty and no per-file claim is made.
export type LiveCenterConflictFile = {
  path: string;
  strategy: string;
  why: string;
};

export type LiveCenterConflictStrategy = {
  prNumber: number | null;
  admissionBlocker: boolean;
  strategy: string;
  autoResolution: boolean;
  filesKnown: boolean;
  overlappingFiles: number | null;
  perFile: LiveCenterConflictFile[];
  reason: string;
};

export type LiveCenterPullRequest = {
  number: number | null;
  title: string;
  author: string;
  draft: boolean;
  position: number;
  mergeableState: string;
  mergeable: boolean | null;
  headSha: string;
  headRef: string;
  baseRef: string;
  createdAt: string;
  updatedAt: string;
  labels: string[];
  comments: number;
  isStackChild: boolean;
  total: number;
  passed: number;
  failed: number;
  pending: number;
  failing: string[];
  checkRuns: LiveCenterCheckRun[];
  review: LiveCenterReview;
  gate: LiveCenterGate;
  proofComment: LiveCenterProofComment | null;
  conflict: LiveCenterConflictStrategy | null;
  ejectReason: string;
  // Changed-file list as reported (governor Stack E3): null means
  // unknown — never scope-matched. Truncated lists never match
  // either; scope enforcement fails closed.
  changedFiles: string[] | null;
  changedFilesTruncated: boolean;
  stage: LiveCenterStage;
  needsOwner: boolean;
};

export type LiveCenterStats = {
  openPrs: number;
  drafts: number;
  failingPrs: number;
  checkingPrs: number;
  readyPrs: number;
  inQueuePrs: number;
  waitingOnOwner: number;
  waitingOnYou: number;
};

export type LiveCenterActivityRow = {
  runId: number | null;
  workflowName: string;
  name: string;
  runnerName: string;
  status: string;
};

export type LiveCenterOwnerAction = {
  label: string;
  waitingOn: string;
};

export type LiveCenterOwnerActionItem = {
  number: number | null;
  title: string;
  failing: string[];
};

export type LiveCenterOwnerActionGroup = {
  key: string;
  label: string;
  items: LiveCenterOwnerActionItem[];
};

export type LiveCenterBatchMember = {
  number: number | null;
  title: string;
};

export type LiveCenterBatchProposal = {
  prNumbers: number[];
  size: number;
  stoppedReason: string;
  blockedBy: number | null;
  speculative: boolean;
};

export type LiveCenterBatch = {
  proposed: boolean;
  size: number;
  batchSize: number;
  baseRef: string;
  members: LiveCenterBatchMember[];
  blockedBy: LiveCenterBatchMember | null;
  stoppedReason: string;
  // Scheduling in force for the planned batches, as the planner
  // reported it on the batch payload; null when the payload
  // carries no scheduling block (backend not deployed yet).
  scheduling: LiveCenterScheduling | null;
  proposals: LiveCenterBatchProposal[];
};

export type LiveCenterJob = {
  id: number | null;
  name: string;
  status: string;
  rawStatus: string;
  conclusion: string;
  runnerName: string;
  labels: string[];
  startedAt: string;
  completedAt: string;
};

export type LiveCenterRun = {
  runId: number | null;
  workflowName: string;
  status: string;
  rawStatus: string;
  conclusion: string;
  headSha: string;
  headBranch: string;
  event: string;
  createdAt: string;
  updatedAt: string;
  pullRequestNumbers: number[];
  jobs: LiveCenterJob[];
};

export type LiveCenterRunnerView = {
  busy: { name: string; jobName: string; workflowName: string; startedAt: string }[];
  runningUnassigned: number;
  queuedJobs: { name: string; workflowName: string }[];
  busyCount: number;
  waitingCount: number;
};

export type LiveCenterFleetRunner = {
  name: string;
  status: "online" | "offline";
  busy: boolean;
  // Job-proven state, derived in normalizeLiveCenterBoard from the
  // board's own job map: GitHub's busy flag also reads busy for
  // runners sitting between jobs, so the flag alone is never shown
  // as "working". working is true exactly when an in-progress job
  // names this runner; jobName/startedAt describe that job.
  working: boolean;
  jobName: string;
  workflowName: string;
  startedAt: string;
};

export type LiveCenterFleetView = {
  available: boolean;
  total: number | null;
  online: number;
  busy: number;
  runners: LiveCenterFleetRunner[];
};

export type LiveCenterHistoryEntry = {
  number: number | null;
  title: string;
  at: string;
  queueTimeMs: number | null;
  reason: string;
};

export type LiveCenterHistoryDay = {
  day: string;
  entered: number;
  merged: number;
  removed: number;
  mergedRatePct: number | null;
  queueTimeMedianMs: number | null;
  openPrs: number | null;
  failingPrs: number | null;
  checksPassed: number | null;
  checksFailed: number | null;
  checksPending: number | null;
  runtimeMedianMs: number | null;
};

export type LiveCenterHistory = {
  merged: LiveCenterHistoryEntry[];
  removed: LiveCenterHistoryEntry[];
  daily: LiveCenterHistoryDay[];
  period: { days: number; entered: number; merged: number; removed: number };
};

export type LiveCenterInboxItem = {
  number: number | null;
  title: string;
  blocker: string;
  passed: number;
  total: number;
  updatedAt: string;
  runId: number | null;
};

export type LiveCenterInboxGroup = {
  key: string;
  label: string;
  description: string;
  items: LiveCenterInboxItem[];
};

export type LiveCenterPagination = {
  total: number;
  page: number;
  perPage: number;
  pages: number;
};

export type LiveCenterAutomationState = "active" | "paused" | "unknown";

export type LiveCenterAutomation = {
  state: LiveCenterAutomationState;
  rulesVersion: string;
  lastEvaluatedAt: string | null;
  reposPaused: boolean;
};

export type LiveCenterFreezeWindow = {
  daysOfWeek: number[];
  startHHMM: string;
  endHHMM: string;
  timezone: string;
};

// The merge rules in force for this repository, as the board
// payload reports them (`rules.inForce` + `rules.version`): the
// per-repo rules record the planner obeys. A payload without the
// rules block (an older pilot) normalizes to null and the
// Configuration view says the rules were not reported — nothing
// about them is guessed.
// One-off scheduled freeze (rules.scheduledFreezes): scope "repo"
// holds every merge; any other value is a base branch name.
export type LiveCenterScheduledFreeze = {
  id: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  scope: string;
};

// Protection switches with per-switch source attribution. Sources:
// "rules" (governor enforces), "branch-protection" (known required
// checks win — the switch cannot weaken them), and
// "github-branch-protection" (recorded/reported; GitHub enforces).
export type LiveCenterProtections = {
  requireGreenGate: boolean;
  requireReviewApproval: boolean;
  dismissStaleApprovals: boolean;
  blockForcePush: boolean;
  sources: Record<string, string>;
};

// Ordered priority lane: earlier lane plans first. Label
// membership and scopePaths are planner-enforced (governor Stack
// E3): a pull request scope-matches only when its full
// changed-file list is known, untruncated, non-empty, and every
// file sits under the lane's scope paths (prefix only, no glob).
export type LiveCenterPriorityLane = {
  name: string;
  labels: string[];
  scopePaths: string[];
};

// Scheduling fields (governor Stack E2): how many batches may be
// tested at once and how long a partial batch waits to fill.
// Feature-detected from rules.inForce: the deployed governor
// always reports all four fields (defaults serial / 1 / 5 /
// false); a payload without them — or with a malformed or partial
// set — normalizes to null and the controls render disabled with
// the reason, never guessed values presented as in force.
export type LiveCenterSchedulingMode = "serial" | "parallel" | "isolated";

export type LiveCenterScheduling = {
  schedulingMode: LiveCenterSchedulingMode;
  parallelChecks: number;
  batchWait: number;
  speculative: boolean;
  effectiveParallelChecks: number;
};

export type LiveCenterRules = {
  batchSize: number;
  widenTo: number;
  widenBelowFailureRate: number;
  priorityLabels: string[];
  requiredChecks: string[] | null;
  freezeWindows: LiveCenterFreezeWindow[];
  batchingPaused: boolean;
  scheduledFreezes: LiveCenterScheduledFreeze[];
  protections: LiveCenterProtections | null;
  priorityLanes: LiveCenterPriorityLane[];
  scheduling: LiveCenterScheduling | null;
  version: number;
};

// The board payload's per-request queue state: paused (the owner's
// kill state, the stronger one) and the scheduled-freeze state with
// the current window's end and the next window's start.
export type LiveCenterSummary = {
  paused: boolean;
  frozen: boolean;
  frozenUntil: string;
  nextFreezeAt: string;
};

// Batch bisection live state (governor Stack E1), feature-
// detected from whatever the board payload reports: a bisection
// block, batch-record fields (parentBatchId / bisectDepth /
// bisectChildren / verdict red_bisecting|red_bisected /
// culpritPr), queue eject reasons
// (gate_red_culprit:pr=N:checks=...), or history removal
// reasons. reported=false means this payload carried none of
// it — the dashboard says so instead of guessing a state.
export type LiveCenterBisection = {
  reported: boolean;
  verdict: string;
  parentBatchId: string;
  bisectDepth: number | null;
  bisectChildren: string[];
  culpritPr: number | null;
  failedChecks: string[];
  dissolveReason: string;
  culprits: { pr: number; checks: string[] }[];
};

export type LiveCenterBoardView = {
  repoLabel: string;
  generatedAt: string;
  // Truth flags (Item 5, Nov 28 2026): `stale` is the api-access
  // proxy's own marker when it serves its last-good snapshot after
  // an upstream failure; `dataStale` is what the page acts on — the
  // proxy marker OR a generatedAt older than the freshness window,
  // so a snapshot pinned anywhere upstream (including inside the
  // pilot's own cache) is called out on the board instead of being
  // presented as current GitHub state.
  stale: boolean;
  dataStale: boolean;
  defaultBranch: string;
  stats: LiveCenterStats;
  queue: LiveCenterQueueEntry[];
  pullRequests: LiveCenterPullRequest[];
  activity: LiveCenterActivityRow[];
  runs: LiveCenterRun[];
  runners: LiveCenterRunnerView;
  fleet: LiveCenterFleetView;
  ownerActions: LiveCenterOwnerAction[];
  ownerActionGroups: LiveCenterOwnerActionGroup[];
  inboxGroups: LiveCenterInboxGroup[];
  inboxItems: number;
  history: LiveCenterHistory;
  automation: LiveCenterAutomation;
  pagination: LiveCenterPagination;
  batch: LiveCenterBatch;
  bisection: LiveCenterBisection;
  rules: LiveCenterRules | null;
  summary: LiveCenterSummary;
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function firstText(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const text = asText(record[key]);
    if (text) return text;
  }
  return "";
}

function authorOf(record: Record<string, unknown>): string {
  const direct = asText(record.author);
  if (direct) return direct;
  const nested = asRecord(record.author);
  return firstText(nested, ["login", "name"]);
}

// A check counts as passed only on an explicit success, failed on an
// explicit failure conclusion, and pending in every other state (queued,
// in progress, or not yet reported) — the board never guesses a pass.
export function summarizeChecks(checks: unknown): { passed: number; failed: number; pending: number; failing: string[] } {
  if (Array.isArray(checks)) {
    let passed = 0;
    let failed = 0;
    let pending = 0;
    const failing: string[] = [];
    for (const item of checks) {
      const check = asRecord(item);
      const verdict = (asText(check.conclusion) || asText(check.status)).toLowerCase();
      const name = firstText(check, ["name", "title", "context"]) || "Unnamed check";
      if (verdict === "success" || verdict === "passed") {
        passed += 1;
      } else if (["failure", "failed", "timed_out", "action_required", "cancelled"].includes(verdict)) {
        failed += 1;
        failing.push(name);
      } else {
        pending += 1;
      }
    }
    return { passed, failed, pending, failing };
  }
  const summary = asRecord(checks);
  const failingRaw = summary.failing ?? summary.failingChecks ?? summary.failedNames;
  return {
    passed: asCount(summary.passed ?? summary.success),
    failed: asCount(summary.failed ?? summary.failure),
    pending: asCount(summary.pending ?? summary.running ?? summary.queued),
    failing: asArray(failingRaw).map((name) => asText(name)).filter(Boolean),
  };
}

// Pipeline stage for one PR, derived only from its check summary and
// draft flag. A failure outranks still-running checks; a draft whose
// checks all pass is still "in queue" — it is waiting on its author,
// which the owner-actions section says out loud.
export function stageForPullRequest(input: {
  draft: boolean;
  total: number;
  passed: number;
  failed: number;
  pending: number;
}): LiveCenterStage {
  if (input.failed > 0) return "failing";
  if (input.pending > 0) return "checking";
  if (input.total > 0 && input.passed >= input.total && !input.draft) return "ready";
  return "queue";
}

export const LIVE_CENTER_STAGES: { id: LiveCenterStage; label: string }[] = [
  { id: "queue", label: "In queue" },
  { id: "checking", label: "Checking" },
  { id: "failing", label: "Failing" },
  { id: "ready", label: "Ready" },
];

export function groupPullRequestsByStage(
  pullRequests: LiveCenterPullRequest[],
): { stage: LiveCenterStage; label: string; pullRequests: LiveCenterPullRequest[] }[] {
  return LIVE_CENTER_STAGES.map(({ id, label }) => ({
    stage: id,
    label,
    pullRequests: pullRequests.filter((pr) => pr.stage === id),
  }));
}

export const LIVE_CENTER_STAGE_LABELS: Record<LiveCenterStage, string> = {
  queue: "In queue",
  checking: "Checking",
  failing: "Failing",
  ready: "Ready",
};

export function reviewStateLabel(state: LiveCenterReviewState): string {
  switch (state) {
    case "approved":
      return "Approved";
    case "changes_requested":
      return "Changes requested";
    case "review_required":
      return "Review requested";
    default:
      return "No review yet";
  }
}

export function gateStateLabel(state: LiveCenterGateState): string {
  switch (state) {
    case "passed":
      return "Required gate passed";
    case "failing":
      return "Required gate failed";
    case "pending":
      return "Required gate still running";
    case "missing":
      return "Required gate has not reported yet";
    default:
      return "Required gate not reported";
  }
}

// "3h ago" / "2d ago" — the board's relative stamps. Anything under a
// minute is "just now"; anything unparsable stays empty rather than
// dressing a bad value up as a time.
// The board's freshness window: the page re-reads every minute and
// the api-access proxy caches for one minute, so a healthy board's
// generatedAt is never more than a few minutes old. Ten minutes of
// slack absorbs clock skew and one failed refresh cycle; anything
// older is stale data and the board must say so.
export const LIVE_CENTER_FRESHNESS_WINDOW_MS = 10 * 60_000;

export function boardDataStale(
  input: { stale?: unknown; generatedAt?: unknown },
  now: Date = new Date(),
): boolean {
  if (input.stale === true) return true;
  const generatedAt = typeof input.generatedAt === "string" ? input.generatedAt : "";
  const then = Date.parse(generatedAt || "");
  if (!Number.isFinite(then)) return false;
  return now.getTime() - then > LIVE_CENTER_FRESHNESS_WINDOW_MS;
}

// Absolute "data as of" stamp for the board header, in the viewer's
// own zone: "Nov 28, 2026, 2:42:07 PM EST". An unparsable value
// stays empty — the board never dresses a missing time up as one.
export function formatDataAsOf(iso: string): string {
  const then = Date.parse(iso || "");
  if (!Number.isFinite(then)) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "short",
    }).format(new Date(then));
  } catch {
    return "";
  }
}

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const then = Date.parse(iso || "");
  if (!Number.isFinite(then)) return "";
  const seconds = Math.max(0, Math.floor((now.getTime() - then) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

// The same relative stamps in words, for sentences a customer
// reads aloud: "just now", "12 minutes ago", "1 hour ago". A null
// or unparsable value stays empty — the board never dresses a
// missing time up as a real one.
export function formatRelativeTimeWords(iso: string | null, now: Date = new Date()): string {
  if (!iso) return "";
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const seconds = Math.max(0, Math.floor((now.getTime() - then) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return days === 1 ? "1 day ago" : `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? "1 month ago" : `${months} months ago`;
  const years = Math.floor(months / 12);
  return years === 1 ? "1 year ago" : `${years} years ago`;
}

// Compact durations for check rows and queue times: "45s", "3m 20s",
// "1h 5m", "2d 4h". A missing duration is an em dash — the board
// never invents a duration it was not given.
export function formatDurationMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "—";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

export function shortSha(sha: string): string {
  return sha ? sha.slice(0, 7) : "";
}

export const LIVE_CENTER_PAGE_SIZE = 25;

// One page of a long list, GitHub-style: the caller renders the
// numbered pager from { page, pages, total } and the rows from
// `items`. An out-of-range page clamps to the last page instead of
// showing an empty list.
export function paginateList<T>(
  items: T[],
  page: number,
  perPage: number = LIVE_CENTER_PAGE_SIZE,
): { items: T[]; page: number; pages: number; total: number } {
  const total = items.length;
  const size = perPage > 0 ? perPage : LIVE_CENTER_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    pages,
    total,
  };
}

export type LiveCenterPullRequestFilter = "all" | "failing" | "drafts" | "waiting";

// The rebuilt board's filter set: the original four plus the two
// stage filters the tabbed design adds. Kept as a separate, wider
// type so existing consumers typed against the original union keep
// compiling unchanged.
export type LiveCenterBoardFilter = LiveCenterPullRequestFilter | "checking" | "ready";

export function filterLiveCenterPullRequests(
  pullRequests: LiveCenterPullRequest[],
  query: string,
  filter: LiveCenterBoardFilter,
): LiveCenterPullRequest[] {
  const needle = query.trim().toLowerCase().replace(/^#/, "");
  return pullRequests.filter((pr) => {
    if (filter === "failing" && pr.stage !== "failing") return false;
    if (filter === "checking" && pr.stage !== "checking") return false;
    if (filter === "ready" && pr.stage !== "ready") return false;
    if (filter === "drafts" && !pr.draft) return false;
    if (filter === "waiting" && !pr.needsOwner) return false;
    if (!needle) return true;
    if (pr.number !== null && String(pr.number).includes(needle)) return true;
    if (pr.title.toLowerCase().includes(needle)) return true;
    if (pr.author.toLowerCase().includes(needle)) return true;
    return false;
  });
}

// One-line status for an activity row: a job still moving says so, a
// finished job reports its conclusion, and nothing is dressed up as a
// pass it did not earn.
export function activityStatusLabel(status: unknown, conclusion: unknown): string {
  const state = asText(status).toLowerCase();
  const verdict = asText(conclusion).toLowerCase();
  if (state === "in_progress") return "Running";
  if (state === "queued") return "Queued";
  if (state === "waiting") return "Waiting";
  if (state === "requested") return "Requested";
  if (state === "completed") {
    if (verdict === "success") return "Passed";
    if (verdict === "failure" || verdict === "timed_out" || verdict === "action_required") return "Failed";
    if (verdict === "cancelled") return "Cancelled";
    if (verdict === "skipped") return "Skipped";
    return "Completed";
  }
  return asText(status);
}

const FAILING_CHECKS_PREFIX = "Failing checks:";

// The pilot packs an owner action's failing checks into one comma-joined
// `waitingOn` string ("Failing checks: a, b, c"). Splitting it back into
// names here is what lets the page render chips instead of a comma wall,
// and gives every action a stable group label.
export function parseOwnerActionWaitingOn(waitingOn: string): { label: string; failing: string[] } {
  const text = waitingOn.trim();
  if (text.startsWith(FAILING_CHECKS_PREFIX)) {
    const rest = text.slice(FAILING_CHECKS_PREFIX.length);
    return {
      label: "Failing checks",
      failing: rest.split(",").map((name) => name.trim()).filter(Boolean),
    };
  }
  return { label: text, failing: [] };
}

function normalizeCheckRun(value: unknown): LiveCenterCheckRun {
  const run = asRecord(value);
  return {
    name: firstText(run, ["name", "context"]) || "Unnamed check",
    kind: asText(run.kind) || "check",
    status: asText(run.status),
    conclusion: asText(run.conclusion),
    required: typeof run.required === "boolean" ? run.required : null,
    durationMs: asNumber(run.durationMs),
    startedAt: asText(run.startedAt),
    completedAt: asText(run.completedAt),
  };
}

function normalizeReview(value: unknown, requestedReviewers: string[]): LiveCenterReview {
  const review = asRecord(value);
  const state = asText(review.state);
  return {
    state:
      state === "approved" || state === "changes_requested" || state === "review_required"
        ? state
        : "none",
    approvals: asArray(review.approvals).map((name) => asText(name)).filter(Boolean),
    changesRequestedBy: asArray(review.changesRequestedBy)
      .map((name) => asText(name))
      .filter(Boolean),
    requestedReviewers:
      asArray(review.requestedReviewers).map((name) => asText(name)).filter(Boolean).length > 0
        ? asArray(review.requestedReviewers).map((name) => asText(name)).filter(Boolean)
        : requestedReviewers,
  };
}

function normalizeGate(value: unknown): LiveCenterGate {
  const gate = asRecord(value);
  const state = asText(gate.state);
  return {
    state:
      state === "passed" || state === "failing" || state === "pending" || state === "missing"
        ? state
        : "unknown",
    checks: asArray(gate.checks).map((name) => asText(name)).filter(Boolean),
  };
}

const SERVER_STAGES: LiveCenterStage[] = ["queue", "checking", "failing", "ready"];

// The server stage (payload v2) is computed from the corrected Ready
// definition — gate registered green, battery terminal, base the
// default branch — and always wins when present. Older payloads fall
// back to the local derivation from the check summary.
function resolveStage(
  entry: Record<string, unknown>,
  input: { draft: boolean; total: number; passed: number; failed: number; pending: number },
): LiveCenterStage {
  const serverStage = asText(entry.stage) as LiveCenterStage;
  if (SERVER_STAGES.includes(serverStage)) return serverStage;
  return stageForPullRequest(input);
}

// Runner truth from the runs themselves (current-permissions data):
// a job GitHub shows in progress WITH a runner name is a busy runner;
// a queued job is waiting for one. There is no fleet list behind
// this — a runner that is idle and unassigned is not visible here,
// and the page says so rather than guessing.
// The registered fleet rides the board payload's fleet block. Any
// payload without it (older service, permission not yet granted)
// normalizes to the unavailable shape and the Runners view keeps
// its honest permission note — nothing about the fleet is guessed.
function normalizeFleet(raw: unknown): LiveCenterFleetView {
  const record = asRecord(raw);
  if (record.available !== true) {
    return { available: false, total: null, online: 0, busy: 0, runners: [] };
  }
  const runners = asArray(record.runners)
    .map((item) => {
      const r = asRecord(item);
      return {
        name: asText(r.name),
        status: r.status === "online" ? ("online" as const) : ("offline" as const),
        busy: r.busy === true,
        working: false,
        jobName: "",
        workflowName: "",
        startedAt: "",
      };
    })
    .filter((r) => r.name);
  return {
    available: true,
    total: typeof record.total === "number" ? record.total : runners.length,
    online: asCount(record.online),
    busy: asCount(record.busy),
    runners,
  };
}

export function deriveRunnerView(runs: LiveCenterRun[]): LiveCenterRunnerView {
  const busy: LiveCenterRunnerView["busy"] = [];
  const queuedJobs: LiveCenterRunnerView["queuedJobs"] = [];
  let runningUnassigned = 0;
  for (const run of runs) {
    for (const job of run.jobs) {
      if (job.rawStatus === "in_progress") {
        if (job.runnerName) {
          busy.push({ name: job.runnerName, jobName: job.name, workflowName: run.workflowName, startedAt: job.startedAt });
        } else {
          runningUnassigned += 1;
        }
      } else if (job.rawStatus === "queued") {
        queuedJobs.push({ name: job.name, workflowName: run.workflowName });
      }
    }
  }
  return {
    busy,
    runningUnassigned,
    queuedJobs,
    busyCount: busy.length,
    waitingCount: queuedJobs.length,
  };
}

// The pilot's proof-of-life block. A payload from before the block
// existed (or a malformed one) normalizes to state "unknown" with a
// null timestamp: the page then says the board did not report it,
// instead of guessing Active. A timestamp that does not parse is
// dropped to null for the same reason.
function normalizeAutomation(raw: unknown): LiveCenterAutomation {
  const automation = asRecord(raw);
  const stateText = asText(automation.state);
  const reposPaused = automation.reposPaused === true || stateText === "paused";
  const state: LiveCenterAutomationState =
    stateText === "paused" || stateText === "active"
      ? stateText
      : reposPaused
        ? "paused"
        : "unknown";
  const last = asText(automation.lastEvaluatedAt);
  return {
    state,
    rulesVersion: asText(automation.rulesVersion),
    lastEvaluatedAt: last && Number.isFinite(Date.parse(last)) ? last : null,
    reposPaused,
  };
}

function normalizeHistory(raw: unknown): LiveCenterHistory {
  const history = asRecord(raw);
  const entry = (value: unknown): LiveCenterHistoryEntry => {
    const item = asRecord(value);
    return {
      number: asNumber(item.pr ?? item.number),
      title: asText(item.title),
      at: asText(item.at),
      queueTimeMs: asNumber(item.queueTimeMs),
      reason: asText(item.reason),
    };
  };
  const day = (value: unknown): LiveCenterHistoryDay => {
    const item = asRecord(value);
    const nullable = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return {
      day: asText(item.day),
      entered: asCount(item.entered),
      merged: asCount(item.merged),
      removed: asCount(item.removed),
      mergedRatePct: nullable(item.mergedRatePct),
      queueTimeMedianMs: nullable(item.queueTimeMedianMs),
      openPrs: nullable(item.openPrs),
      failingPrs: nullable(item.failingPrs),
      checksPassed: nullable(item.checksPassed),
      checksFailed: nullable(item.checksFailed),
      checksPending: nullable(item.checksPending),
      runtimeMedianMs: nullable(item.runtimeMedianMs),
    };
  };
  const period = asRecord(history.period);
  return {
    merged: asArray(history.merged).map(entry),
    removed: asArray(history.removed).map(entry),
    daily: asArray(history.daily).map(day),
    period: {
      days: asCount(period.days),
      entered: asCount(period.entered),
      merged: asCount(period.merged),
      removed: asCount(period.removed),
    },
  };
}

// The Inbox groups, in the order the page shows them: what a person
// can actually act on first. Every group's description says, in plain
// words, what the state means and what happens next — the items
// themselves carry only the specific fact for that pull request.
function buildInboxGroups(
  pullRequests: LiveCenterPullRequest[],
  deploymentActions: { waitingOn: string; runId: number | null }[],
): LiveCenterInboxGroup[] {
  const itemFor = (pr: LiveCenterPullRequest, blocker: string): LiveCenterInboxItem => ({
    number: pr.number,
    title: pr.title,
    blocker,
    passed: pr.passed,
    total: pr.total,
    updatedAt: pr.updatedAt,
    runId: null,
  });
  const groups: LiveCenterInboxGroup[] = [];
  const drafts = pullRequests.filter((pr) => pr.draft);
  if (drafts.length > 0) {
    groups.push({
      key: "draft",
      label: "Draft — mark ready?",
      description:
        "Only the author can mark a draft ready for review. Until they do, the pull request stays out of the merge queue.",
      items: drafts.map((pr) => itemFor(pr, "Still a draft — waiting on the author to mark it ready for review")),
    });
  }
  const failing = pullRequests.filter((pr) => pr.failed > 0);
  if (failing.length > 0) {
    groups.push({
      key: "failing",
      label: "Checks failing",
      description:
        "These pull requests have checks that failed. The author pushes a fix and the checks run again on the new commit — there is nothing for you to approve here.",
      items: failing.map((pr) =>
        itemFor(pr, pr.failing.length > 0 ? `Failing checks: ${pr.failing.join(", ")}` : "Checks failed"),
      ),
    });
  }
  const conflicts = pullRequests.filter((pr) => pr.mergeableState === "dirty");
  if (conflicts.length > 0) {
    groups.push({
      key: "conflicts",
      label: "Merge conflicts",
      description:
        "The branch and the base branch changed the same lines. The author has to resolve the conflict before this can merge.",
      items: conflicts.map((pr) => itemFor(pr, "Merge conflicts with the base branch")),
    });
  }
  const behind = pullRequests.filter((pr) => pr.mergeableState === "behind");
  if (behind.length > 0) {
    groups.push({
      key: "behind",
      label: "Branch behind",
      description:
        "The base branch moved ahead. Updating the branch brings in the newest base and re-runs the checks.",
      items: behind.map((pr) => itemFor(pr, "Branch is behind the base branch")),
    });
  }
  const review = pullRequests.filter((pr) => pr.review.state === "review_required");
  if (review.length > 0) {
    groups.push({
      key: "review",
      label: "Waiting for review",
      description:
        "A reviewer was asked to look at these. When they approve — or ask for changes — the pull request moves on by itself.",
      items: review.map((pr) =>
        itemFor(
          pr,
          pr.review.requestedReviewers.length > 0
            ? `Review requested from ${pr.review.requestedReviewers.join(", ")}`
            : "Waiting for a reviewer",
        ),
      ),
    });
  }
  const gateMissing = pullRequests.filter(
    (pr) => pr.gate.state === "missing" && pr.failed === 0 && pr.pending === 0,
  );
  if (gateMissing.length > 0) {
    groups.push({
      key: "gate",
      label: "Required gate has not reported",
      description:
        "The one check that must pass before merging has not reported on the newest commit yet. This is a wait, not a failure — and a pull request in this state is never counted as ready.",
      items: gateMissing.map((pr) =>
        itemFor(
          pr,
          pr.gate.checks.length > 0
            ? `Waiting on ${pr.gate.checks.join(", ")} to report on the newest commit`
            : "Waiting on the required gate to report on the newest commit",
        ),
      ),
    });
  }
  if (deploymentActions.length > 0) {
    groups.push({
      key: "deployment",
      label: "Deployment approvals",
      description:
        "A finished workflow run is waiting for a person to approve the deployment. Opening the run on GitHub is where the approval happens.",
      items: deploymentActions.map((action) => ({
        number: null,
        title: "",
        blocker: action.waitingOn,
        passed: 0,
        total: 0,
        updatedAt: "",
        runId: action.runId,
      })),
    });
  }
  return groups;
}

function normalizeFreezeWindow(value: unknown): LiveCenterFreezeWindow {
  const window = asRecord(value);
  return {
    daysOfWeek: asArray(window.daysOfWeek)
      .map((day) => asNumber(day))
      .filter((day): day is number => day !== null),
    startHHMM: asText(window.startHHMM),
    endHHMM: asText(window.endHHMM),
    timezone: asText(window.timezone),
  };
}

function normalizeScheduledFreeze(value: unknown): LiveCenterScheduledFreeze | null {
  const freeze = asRecord(value);
  const id = asText(freeze.id);
  const startsAt = asText(freeze.startsAt);
  const endsAt = asText(freeze.endsAt);
  if (!id || !startsAt || !endsAt) return null;
  return {
    id,
    startsAt,
    endsAt,
    reason: asText(freeze.reason),
    scope: asText(freeze.scope) || "repo",
  };
}

function normalizeProtections(value: unknown): LiveCenterProtections | null {
  if (typeof value !== "object" || value === null) return null;
  const protections = asRecord(value);
  const sources: Record<string, string> = {};
  for (const [key, source] of Object.entries(asRecord(protections.sources))) {
    if (typeof source === "string" && source) sources[key] = source;
  }
  return {
    requireGreenGate: protections.requireGreenGate === true,
    requireReviewApproval: protections.requireReviewApproval === true,
    dismissStaleApprovals: protections.dismissStaleApprovals === true,
    blockForcePush: protections.blockForcePush === true,
    sources,
  };
}

function normalizePriorityLane(value: unknown): LiveCenterPriorityLane | null {
  const lane = asRecord(value);
  const name = asText(lane.name);
  if (!name) return null;
  return {
    name,
    labels: asArray(lane.labels).map((label) => asText(label)).filter(Boolean),
    scopePaths: asArray(lane.scopePaths).map((path) => asText(path)).filter(Boolean),
  };
}

export function normalizeProofComment(value: unknown): LiveCenterProofComment | null {
  if (typeof value !== "object" || value === null) return null;
  const proof = asRecord(value);
  const text = asText(proof.text);
  if (!text) return null;
  const checks = asRecord(proof.checks);
  return {
    text,
    gateState: asText(proof.gateState) || "unknown",
    requiredChecks: Array.isArray(proof.requiredChecks)
      ? proof.requiredChecks.map((name) => asText(name)).filter(Boolean)
      : null,
    checks: {
      passed: asCount(checks.passed),
      total: asCount(checks.total),
      failed: asCount(checks.failed),
      pending: asCount(checks.pending),
    },
    headSha: asText(proof.headSha) || null,
    stage: asText(proof.stage) || null,
    generatedAt: asText(proof.generatedAt),
    source: asText(proof.source),
  };
}

export function normalizeSchedulingFields(value: unknown): LiveCenterScheduling | null {
  const fields = asRecord(value);
  const mode = fields.schedulingMode;
  if (mode !== "serial" && mode !== "parallel" && mode !== "isolated") return null;
  const parallelChecks = fields.parallelChecks;
  const batchWait = fields.batchWait;
  if (!Number.isInteger(parallelChecks) || (parallelChecks as number) < 1 || (parallelChecks as number) > 16) return null;
  if (!Number.isInteger(batchWait) || (batchWait as number) < 0 || (batchWait as number) > 120) return null;
  if (typeof fields.speculative !== "boolean") return null;
  const reportedEffective = fields.effectiveParallelChecks;
  return {
    schedulingMode: mode,
    parallelChecks: parallelChecks as number,
    batchWait: batchWait as number,
    speculative: fields.speculative,
    effectiveParallelChecks:
      Number.isInteger(reportedEffective) && (reportedEffective as number) >= 1
        ? (reportedEffective as number)
        : mode === "serial"
          ? 1
          : (parallelChecks as number),
  };
}

export function normalizeConflictStrategy(value: unknown): LiveCenterConflictStrategy | null {
  if (typeof value !== "object" || value === null) return null;
  const conflict = asRecord(value);
  if (typeof conflict.admissionBlocker !== "boolean" && typeof conflict.filesKnown !== "boolean") {
    return null;
  }
  return {
    prNumber: asNumber(conflict.prNumber),
    admissionBlocker: conflict.admissionBlocker === true,
    strategy: asText(conflict.strategy) || "manual",
    autoResolution: conflict.autoResolution === true,
    filesKnown: conflict.filesKnown === true,
    overlappingFiles:
      typeof conflict.overlappingFiles === "number" && Number.isFinite(conflict.overlappingFiles)
        ? Math.floor(conflict.overlappingFiles)
        : null,
    perFile: asArray(conflict.perFile)
      .map((item) => {
        const file = asRecord(item);
        return {
          path: asText(file.path),
          strategy: asText(file.strategy),
          why: asText(file.why),
        };
      })
      .filter((file) => file.path.length > 0),
    reason: asText(conflict.reason),
  };
}

function parseCulpritReason(reason: string): { pr: number; checks: string[] } | null {
  const match = /gate_red_culprit:pr=(\d+)(?::checks=([^\s]*))?/.exec(reason);
  if (!match) return null;
  return {
    pr: Number(match[1]),
    checks: (match[2] || "").split(",").map((c) => c.trim()).filter(Boolean),
  };
}

function normalizeBisection(
  board: Record<string, unknown>,
  batchRecord: Record<string, unknown>,
  pullRequests: LiveCenterPullRequest[],
  history: LiveCenterHistory,
): LiveCenterBisection {
  const candidates = [board.bisection, board.governorBatch, board.activeBatch, batchRecord]
    .map((value) => asRecord(value))
    .filter((record) => Object.keys(record).length > 0);
  let verdict = "";
  let parentBatchId = "";
  let bisectDepth: number | null = null;
  let bisectChildren: string[] = [];
  let culpritPr: number | null = null;
  let failedChecks: string[] = [];
  let dissolveReason = "";
  for (const record of candidates) {
    const v = asText(record.verdict);
    if (v === "red_bisecting" || v === "red_bisected") verdict = verdict || v;
    parentBatchId = parentBatchId || asText(record.parentBatchId);
    if (bisectDepth === null && Number.isInteger(record.bisectDepth)) {
      bisectDepth = record.bisectDepth as number;
    }
    if (bisectChildren.length === 0) {
      bisectChildren = asArray(record.bisectChildren).map((c) => asText(c)).filter(Boolean);
    }
    if (culpritPr === null) culpritPr = asNumber(record.culpritPr);
    if (failedChecks.length === 0) {
      failedChecks = asArray(record.failedChecks).map((c) => asText(c)).filter(Boolean);
    }
    const dissolve = asText(record.dissolveReason);
    if (!dissolveReason && dissolve.includes("gate_red")) dissolveReason = dissolve;
  }
  const culprits = new Map<number, string[]>();
  const noteReason = (reason: string) => {
    const culprit = parseCulpritReason(reason);
    if (culprit && !culprits.has(culprit.pr)) culprits.set(culprit.pr, culprit.checks);
    if (!dissolveReason && reason.includes("gate_red_bisect")) dissolveReason = reason;
  };
  for (const pr of pullRequests) noteReason(pr.ejectReason);
  for (const entry of history.removed) noteReason(entry.reason);
  if (culpritPr !== null && !culprits.has(culpritPr)) culprits.set(culpritPr, failedChecks);
  const reported =
    verdict.length > 0 ||
    parentBatchId.length > 0 ||
    bisectChildren.length > 0 ||
    culpritPr !== null ||
    culprits.size > 0 ||
    dissolveReason.length > 0;
  return {
    reported,
    verdict,
    parentBatchId,
    bisectDepth,
    bisectChildren,
    culpritPr,
    failedChecks,
    dissolveReason,
    culprits: [...culprits.entries()].map(([pr, checks]) => ({ pr, checks })),
  };
}

// Scope matching mirrors the governor planner exactly: a file
// sits under a scope path when the scope is a directory prefix
// ("site/" or "site") containing it, or names the file exactly.
export function fileUnderScope(file: string, scopePath: string): boolean {
  if (typeof file !== "string" || typeof scopePath !== "string") return false;
  const scope = scopePath.trim().replace(/^\.\//, "");
  if (scope.length === 0) return false;
  if (scope.endsWith("/")) return file.startsWith(scope);
  return file === scope || file.startsWith(`${scope}/`);
}

export function prMatchesScope(
  pr: Pick<LiveCenterPullRequest, "changedFiles" | "changedFilesTruncated">,
  scopePaths: string[],
): boolean {
  const scopes = (Array.isArray(scopePaths) ? scopePaths : []).filter(
    (scope) => typeof scope === "string" && scope.trim().length > 0,
  );
  if (scopes.length === 0) return false;
  if (!Array.isArray(pr.changedFiles) || pr.changedFiles.length === 0) return false;
  if (pr.changedFilesTruncated) return false;
  return pr.changedFiles.every((file) => scopes.some((scope) => fileUnderScope(file, scope)));
}

export type LiveCenterLaneAssignment = {
  lane: LiveCenterPriorityLane;
  index: number;
  via: "label" | "scope";
};

// The lane a pull request belongs to: first usable lane whose
// labels it carries or whose scope paths contain all its changed
// files — the planner's own rule, so the display cannot disagree
// with planning.
export function laneForPr(
  pr: Pick<LiveCenterPullRequest, "labels" | "changedFiles" | "changedFilesTruncated">,
  priorityLanes: LiveCenterPriorityLane[],
): LiveCenterLaneAssignment | null {
  const lanes = (Array.isArray(priorityLanes) ? priorityLanes : []).filter(
    (lane) => lane && (lane.labels.length > 0 || lane.scopePaths.length > 0),
  );
  for (let index = 0; index < lanes.length; index += 1) {
    const lane = lanes[index];
    if (lane.labels.some((label) => pr.labels.includes(label))) {
      return { lane, index, via: "label" };
    }
    if (prMatchesScope(pr, lane.scopePaths)) return { lane, index, via: "scope" };
  }
  return null;
}

export type LiveCenterScopeState = {
  hasScopeLanes: boolean;
  filesReported: number;
  filesUnknown: number;
  filesTruncated: number;
  byLane: { lane: LiveCenterPriorityLane; prNumbers: (number | null)[]; viaScope: number }[];
  unscoped: (number | null)[];
};

export function scopeLaneState(
  pullRequests: LiveCenterPullRequest[],
  priorityLanes: LiveCenterPriorityLane[],
): LiveCenterScopeState {
  const lanes = Array.isArray(priorityLanes) ? priorityLanes : [];
  const byLane = lanes.map((lane) => ({
    lane,
    prNumbers: [] as (number | null)[],
    viaScope: 0,
  }));
  const unscoped: (number | null)[] = [];
  let filesReported = 0;
  let filesUnknown = 0;
  let filesTruncated = 0;
  for (const pr of pullRequests) {
    if (Array.isArray(pr.changedFiles)) filesReported += 1;
    else filesUnknown += 1;
    if (pr.changedFilesTruncated) filesTruncated += 1;
    const match = laneForPr(pr, lanes);
    if (!match) {
      unscoped.push(pr.number);
      continue;
    }
    const bucket = byLane.find((entry) => entry.lane.name === match.lane.name);
    if (bucket) {
      bucket.prNumbers.push(pr.number);
      if (match.via === "scope") bucket.viaScope += 1;
    } else {
      unscoped.push(pr.number);
    }
  }
  return {
    hasScopeLanes: lanes.some((lane) => lane.scopePaths.length > 0),
    filesReported,
    filesUnknown,
    filesTruncated,
    byLane,
    unscoped,
  };
}

function normalizeRules(raw: unknown): LiveCenterRules | null {
  if (typeof raw !== "object" || raw === null) return null;
  const root = asRecord(raw);
  const inForce = asRecord(root.inForce);
  if (Object.keys(inForce).length === 0) return null;
  const rate = inForce.widenBelowFailureRate;
  return {
    batchSize: asCount(inForce.batchSize),
    widenTo: asCount(inForce.widenTo),
    widenBelowFailureRate:
      typeof rate === "number" && Number.isFinite(rate) ? rate : 0,
    priorityLabels: asArray(inForce.priorityLabels)
      .map((name) => asText(name))
      .filter(Boolean),
    requiredChecks: Array.isArray(inForce.requiredChecks)
      ? inForce.requiredChecks.map((name) => asText(name)).filter(Boolean)
      : null,
    freezeWindows: asArray(inForce.freezeWindows).map(normalizeFreezeWindow),
    batchingPaused: inForce.batchingPaused === true,
    scheduledFreezes: asArray(inForce.scheduledFreezes)
      .map(normalizeScheduledFreeze)
      .filter((freeze): freeze is LiveCenterScheduledFreeze => freeze !== null),
    protections: normalizeProtections(inForce.protections),
    priorityLanes: asArray(inForce.priorityLanes)
      .map(normalizePriorityLane)
      .filter((lane): lane is LiveCenterPriorityLane => lane !== null),
    scheduling: normalizeSchedulingFields(inForce),
    version: asCount(root.version),
  };
}

function normalizeSummary(raw: unknown): LiveCenterSummary {
  const summary = asRecord(raw);
  return {
    paused: summary.paused === true,
    frozen: summary.frozen === true,
    frozenUntil: asText(summary.frozenUntil),
    nextFreezeAt: asText(summary.nextFreezeAt),
  };
}

const WEEKDAY_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

// One freeze window in plain words: "Weekdays, 09:00 – 17:00
// (America/New_York)". A window whose end is not after its start
// runs past midnight, and the sentence says so.
export function describeFreezeWindow(window: LiveCenterFreezeWindow): string {
  const days = [...new Set(window.daysOfWeek)].sort((a, b) => a - b);
  let dayText = "Every day";
  if (days.length > 0 && days.length < 7) {
    if (days.join(",") === "1,2,3,4,5") dayText = "Weekdays";
    else if (days.join(",") === "0,6") dayText = "Weekends";
    else {
      dayText = days
        .map((day) => WEEKDAY_LONG[day] ?? "")
        .filter(Boolean)
        .join(", ");
    }
  }
  const spansMidnight = window.endHHMM <= window.startHHMM;
  const span = spansMidnight
    ? `${window.startHHMM} – ${window.endHHMM} the next day`
    : `${window.startHHMM} – ${window.endHHMM}`;
  return `${dayText}, ${span}${window.timezone ? ` (${window.timezone})` : ""}`;
}

// A freeze boundary as a short local stamp ("Mon 17:00"). The
// window's own timezone wins when one is given; an unparsable or
// unformattable value stays empty rather than dressing a bad value
// up as a time.
export function formatFreezeInstant(iso: string, timezone?: string): string {
  const then = Date.parse(iso || "");
  if (!Number.isFinite(then)) return "";
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  };
  if (timezone) {
    try {
      return new Intl.DateTimeFormat("en-US", { ...options, timeZone: timezone }).format(
        new Date(then),
      );
    } catch {
      // Fall through to the viewer's own zone.
    }
  }
  return new Intl.DateTimeFormat("en-US", options).format(new Date(then));
}

export function normalizeLiveCenterBoard(raw: unknown): LiveCenterBoardView {
  const board = asRecord(raw);
  const checksByNumber = asRecord(board.checks);
  const checkDetailsByNumber = asRecord(board.checkDetails);
  const rawBatch = asRecord(board.batches ?? board.batch);
  const defaultBranch = asText(rawBatch.baseRef ?? rawBatch.base_ref);

  const rawQueue = asArray(board.queue ?? board.mergeQueue);
  const titleByNumber = new Map<number, string>();
  for (const item of rawQueue) {
    const entry = asRecord(item);
    const pr = asRecord(entry.pullRequest);
    const number = asNumber(entry.number ?? entry.prNumber ?? pr.number);
    const title = firstText(entry, ["title"]) || asText(pr.title);
    if (number !== null && title) titleByNumber.set(number, title);
  }

  const rawActions = asArray(board.ownerActions ?? board.owner_actions);
  const ownerPrNumbers = new Set<number>();
  for (const item of rawActions) {
    const action = asRecord(item);
    const number = asNumber(action.pr ?? action.number ?? action.prNumber);
    if (number !== null) ownerPrNumbers.add(number);
  }

  const pullRequests: LiveCenterPullRequest[] = rawQueue.map((item, index) => {
    const entry = asRecord(item);
    const pr = asRecord(entry.pullRequest);
    const number = asNumber(entry.number ?? entry.prNumber ?? pr.number);
    const summary = summarizeChecks(
      (number !== null ? checksByNumber[String(number)] ?? checksByNumber[number] : undefined) ??
        entry.checks ??
        pr.checks ??
        pr.checkRuns,
    );
    const total = summary.passed + summary.failed + summary.pending;
    const draft = entry.draft === true || pr.draft === true;
    const baseRef = firstText(entry, ["baseRef", "base_ref"]) || asText(asRecord(entry.base).ref);
    const requestedReviewers = [
      ...asArray(entry.requestedReviewers).map((name) => asText(name)).filter(Boolean),
    ];
    const detail =
      number !== null ? asRecord(checkDetailsByNumber[String(number)]) : asRecord(null);
    return {
      number,
      title: firstText(entry, ["title"]) || asText(pr.title),
      author: authorOf(entry) || authorOf(pr),
      draft,
      position: asNumber(entry.position) ?? index + 1,
      mergeableState: firstText(entry, ["mergeableState", "state", "status"]),
      mergeable: typeof entry.mergeable === "boolean" ? entry.mergeable : null,
      headSha: firstText(entry, ["headSha", "head_sha"]),
      headRef: firstText(entry, ["headRef", "head_ref"]),
      baseRef,
      createdAt: firstText(entry, ["createdAt", "created_at"]),
      updatedAt: firstText(entry, ["updatedAt", "updated_at"]),
      labels: asArray(entry.labels).map((name) => asText(name)).filter(Boolean),
      comments: asCount(entry.comments),
      isStackChild: Boolean(baseRef && defaultBranch && baseRef !== defaultBranch),
      total,
      ...summary,
      checkRuns: asArray(detail.runs).map(normalizeCheckRun),
      review: normalizeReview(entry.review, requestedReviewers),
      gate: normalizeGate(entry.gate),
      proofComment: normalizeProofComment(entry.proofComment),
      conflict: normalizeConflictStrategy(entry.conflict),
      ejectReason: firstText(entry, ["mqEjectReason", "ejectReason"]),
      changedFiles: Array.isArray(entry.changedFiles)
        ? entry.changedFiles.map((f) => asText(f)).filter(Boolean)
        : null,
      changedFilesTruncated: entry.changedFilesTruncated === true,
      stage: resolveStage(entry, { draft, total, ...summary }),
      needsOwner: number !== null && ownerPrNumbers.has(number),
    };
  });

  // Legacy fallback: a board that carries its PRs outside the queue
  // still renders them (without queue-only fields) instead of an
  // empty list.
  if (pullRequests.length === 0) {
    for (const [index, item] of asArray(board.pullRequests ?? board.pull_requests).entries()) {
      const pr = asRecord(item);
      const summary = summarizeChecks(pr.checks ?? pr.checkRuns);
      const total = summary.passed + summary.failed + summary.pending;
      const number = asNumber(pr.number ?? pr.prNumber);
      const baseRef = firstText(pr, ["baseRef", "base_ref"]);
      pullRequests.push({
        number,
        title: asText(pr.title),
        author: authorOf(pr),
        draft: pr.draft === true,
        position: index + 1,
        mergeableState: firstText(pr, ["mergeableState", "state", "status"]),
        mergeable: typeof pr.mergeable === "boolean" ? pr.mergeable : null,
        headSha: firstText(pr, ["headSha", "head_sha"]),
        headRef: firstText(pr, ["headRef", "head_ref"]),
        baseRef,
        createdAt: firstText(pr, ["createdAt", "created_at"]),
        updatedAt: firstText(pr, ["updatedAt", "updated_at"]),
        labels: asArray(pr.labels).map((name) => asText(name)).filter(Boolean),
        comments: asCount(pr.comments),
        isStackChild: Boolean(baseRef && defaultBranch && baseRef !== defaultBranch),
        total,
        ...summary,
        checkRuns: [],
        review: normalizeReview(pr.review, []),
        gate: normalizeGate(pr.gate),
        proofComment: normalizeProofComment(pr.proofComment),
        conflict: normalizeConflictStrategy(pr.conflict),
        ejectReason: firstText(pr, ["mqEjectReason", "ejectReason"]),
        changedFiles: Array.isArray(pr.changedFiles)
          ? pr.changedFiles.map((f) => asText(f)).filter(Boolean)
          : null,
        changedFilesTruncated: pr.changedFilesTruncated === true,
        stage: resolveStage(pr, { draft: pr.draft === true, total, ...summary }),
        needsOwner: number !== null && ownerPrNumbers.has(number),
      });
    }
  }

  const queue: LiveCenterQueueEntry[] = pullRequests.map((pr) => ({
    number: pr.number,
    title: pr.title,
    position: pr.position,
    state: pr.mergeableState,
    author: pr.author,
    draft: pr.draft,
    stage: pr.stage,
    baseRef: pr.baseRef,
    headRef: pr.headRef,
  }));

  const runs: LiveCenterRun[] = asArray(board.activity ?? board.runs).map((item) => {
    const run = asRecord(item);
    return {
      runId: asNumber(run.runId ?? run.id),
      workflowName: firstText(run, ["workflowName", "name"]) || "Workflow run",
      status: activityStatusLabel(run.status ?? run.state, run.conclusion),
      rawStatus: asText(run.status ?? run.state),
      conclusion: asText(run.conclusion),
      headSha: firstText(run, ["headSha", "head_sha"]),
      headBranch: firstText(run, ["headBranch", "head_branch"]),
      event: asText(run.event),
      createdAt: firstText(run, ["createdAt", "created_at"]),
      updatedAt: firstText(run, ["updatedAt", "updated_at"]),
      pullRequestNumbers: asArray(run.pullRequestNumbers)
        .map((value) => asNumber(value))
        .filter((value): value is number => value !== null),
      jobs: asArray(run.jobs).map((jobItem) => {
        const job = asRecord(jobItem);
        return {
          id: asNumber(job.id),
          name: firstText(job, ["name", "jobName"]) || "Job",
          status: activityStatusLabel(job.status ?? job.state, job.conclusion),
          rawStatus: asText(job.status ?? job.state),
          conclusion: asText(job.conclusion),
          runnerName: firstText(job, ["runnerName", "runner_name", "runner"]),
          labels: asArray(job.labels).map((name) => asText(name)).filter(Boolean),
          startedAt: firstText(job, ["startedAt", "started_at"]),
          completedAt: firstText(job, ["completedAt", "completed_at"]),
        };
      }),
    };
  });
  const runners = deriveRunnerView(runs);
  const fleet = normalizeFleet(board.fleet);
  // Fleet truth comes from the job map, not GitHub's busy flag: a
  // fleet runner is working exactly when an in-progress job names
  // it, and the fleet's working count is the job-proven busy count.
  if (fleet.available) {
    const busyByName = new Map(runners.busy.map((entry) => [entry.name, entry]));
    for (const entry of fleet.runners) {
      const held = busyByName.get(entry.name);
      if (held) {
        entry.working = true;
        entry.jobName = held.jobName;
        entry.workflowName = held.workflowName;
        entry.startedAt = held.startedAt;
      }
    }
    fleet.busy = runners.busyCount;
    // One-table order: working first (longest-running at the top),
    // then free machines by name, then offline by name.
    const rank = (entry: (typeof fleet.runners)[number]) =>
      entry.working ? 0 : entry.status === "online" ? 1 : 2;
    fleet.runners.sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (a.working && b.working) return a.startedAt.localeCompare(b.startedAt);
      return a.name.localeCompare(b.name);
    });
  }

  const activity: LiveCenterActivityRow[] = [];
  for (const item of asArray(board.activity ?? board.runs)) {
    const run = asRecord(item);
    const workflowName = firstText(run, ["workflowName", "name"]) || "Workflow run";
    const runJobs = asArray(run.jobs);
    if (runJobs.length === 0) {
      activity.push({
        runId: asNumber(run.runId ?? run.id),
        workflowName,
        name: workflowName,
        runnerName: firstText(run, ["runnerName", "runner_name", "runner"]),
        status: activityStatusLabel(run.status ?? run.state, run.conclusion),
      });
      continue;
    }
    for (const jobItem of runJobs) {
      const job = asRecord(jobItem);
      activity.push({
        runId: asNumber(run.runId ?? run.id),
        workflowName,
        name: firstText(job, ["name", "jobName"]) || workflowName,
        runnerName: firstText(job, ["runnerName", "runner_name", "runner"]),
        status: activityStatusLabel(job.status ?? job.state, job.conclusion),
      });
    }
  }
  if (activity.length === 0) {
    for (const item of asArray(board.jobs ?? board.runners ?? board.runnersAtWork)) {
      const job = asRecord(item);
      activity.push({
        runId: null,
        workflowName: "",
        name: firstText(job, ["name", "jobName", "workflowName"]) || "Job",
        runnerName: firstText(job, ["runner_name", "runnerName", "runner"]),
        status: activityStatusLabel(job.status ?? job.state, job.conclusion) || firstText(job, ["status", "state"]),
      });
    }
  }

  const ownerActions: LiveCenterOwnerAction[] = [];
  const ownerActionGroups: LiveCenterOwnerActionGroup[] = [];
  const groupByKey = new Map<string, LiveCenterOwnerActionGroup>();
  for (const item of rawActions) {
    const action = asRecord(item);
    const number = asNumber(action.pr ?? action.number ?? action.prNumber);
    const title = asText(action.title) || (number !== null ? titleByNumber.get(number) ?? "" : "");
    const waitingOn = firstText(action, ["waitingOn", "waiting_on", "description", "reason"]);
    const label = number !== null ? `#${number}${title ? ` ${title}` : ""}` : title;
    ownerActions.push({ label, waitingOn });

    const parsed = parseOwnerActionWaitingOn(waitingOn);
    const key = parsed.label || waitingOn;
    let group = groupByKey.get(key);
    if (!group) {
      group = { key, label: parsed.label, items: [] };
      groupByKey.set(key, group);
      ownerActionGroups.push(group);
    }
    group.items.push({ number, title, failing: parsed.failing });
  }

  const batchRecord = asRecord(board.batches ?? board.batch);
  const memberNumbers = asArray(batchRecord.prNumbers ?? batchRecord.pr_numbers)
    .map((value) => asNumber(value))
    .filter((value): value is number => value !== null);
  const blockedByNumber = asNumber(batchRecord.blockedBy ?? batchRecord.blocked_by);
  const batch: LiveCenterBatch = {
    proposed: memberNumbers.length > 0,
    size: asCount(batchRecord.size) || memberNumbers.length,
    batchSize: asCount(batchRecord.batchSize ?? batchRecord.batch_size),
    baseRef: asText(batchRecord.baseRef ?? batchRecord.base_ref),
    members: memberNumbers.map((number) => ({ number, title: titleByNumber.get(number) ?? "" })),
    blockedBy:
      blockedByNumber !== null
        ? { number: blockedByNumber, title: titleByNumber.get(blockedByNumber) ?? "" }
        : null,
    stoppedReason: asText(batchRecord.stoppedReason ?? batchRecord.stopped_reason),
    scheduling: normalizeSchedulingFields(batchRecord.scheduling),
    proposals: asArray(batchRecord.proposals).map((item) => {
      const proposal = asRecord(item);
      const numbers = asArray(proposal.prNumbers)
        .map((value) => asNumber(value))
        .filter((value): value is number => value !== null);
      return {
        prNumbers: numbers,
        size: asCount(proposal.size) || numbers.length,
        stoppedReason: asText(proposal.stoppedReason),
        blockedBy: asNumber(proposal.blockedBy),
        speculative: proposal.speculative === true,
      };
    }),
  };

  const stats: LiveCenterStats = {
    openPrs: pullRequests.length,
    drafts: pullRequests.filter((pr) => pr.draft).length,
    failingPrs: pullRequests.filter((pr) => pr.stage === "failing").length,
    checkingPrs: pullRequests.filter((pr) => pr.stage === "checking").length,
    readyPrs: pullRequests.filter((pr) => pr.stage === "ready").length,
    inQueuePrs: pullRequests.filter((pr) => pr.stage === "queue").length,
    waitingOnOwner: ownerActions.length,
    waitingOnYou: ownerPrNumbers.size,
  };

  const deploymentActions = rawActions
    .map((item) => asRecord(item))
    .filter((action) => asText(action.type) === "deployment_approval")
    .map((action) => ({
      waitingOn: firstText(action, ["waitingOn", "waiting_on", "description", "reason"]),
      runId: asNumber(action.runId ?? action.run_id),
    }));
  const inboxGroups = buildInboxGroups(pullRequests, deploymentActions);
  // The Inbox view's own total: every item in every group. The view
  // prints this same sum ("N items waiting across G groups"), and
  // the Inbox tab counter reads it from here, so the tab number and
  // the view can never disagree.
  const inboxItems = inboxGroups.reduce((sum, group) => sum + group.items.length, 0);

  const rawPagination = asRecord(board.pagination);
  const pagination: LiveCenterPagination = {
    total: asCount(rawPagination.total) || pullRequests.length,
    page: asCount(rawPagination.page) || 1,
    perPage: asCount(rawPagination.perPage) || pullRequests.length || LIVE_CENTER_PAGE_SIZE,
    pages: asCount(rawPagination.pages) || 1,
  };

  const history = normalizeHistory(board.history);
  return {
    repoLabel: firstText(board, ["repo", "repository", "repoFullName"]),
    generatedAt: asText(board.generatedAt),
    stale: board.stale === true,
    dataStale: boardDataStale(board),
    defaultBranch,
    stats,
    queue,
    pullRequests,
    activity,
    runs,
    runners,
    fleet,
    ownerActions,
    ownerActionGroups,
    inboxGroups,
    inboxItems,
    history,
    bisection: normalizeBisection(board, batchRecord, pullRequests, history),
    automation: normalizeAutomation(board.automation),
    pagination,
    batch,
    rules: normalizeRules(board.rules),
    summary: normalizeSummary(board.summary),
  };
}

// ---------------------------------------------------------------------
// Runner minutes — the runners-ledger seam.
//
// The minutes themselves live in the separate runners service
// (balances, cache-GB accounting, spot/on-demand lane splits). That
// service is not deployed yet, so the api-access proxy answers the
// minutes read with `{ configured: false }` and the page renders the
// honest not-configured state. When the service lands, the proxy
// returns its account summary in the shape normalized below — the
// page does not change. The seam NEVER invents a balance: a field
// the service does not send stays null and renders as an em dash or
// an explanatory line, never as a made-up number.

export const LIVE_CENTER_MINUTES_BUY_PATH = "/account/runner-minutes-checkout/";

export type LiveCenterMinutesBalance = {
  kind: string;
  label: string;
  minutesLeft: number | null;
  packMinutes: number | null;
  rateText: string;
  // Numeric rate when the service sends one; null otherwise (the
  // projection may still read a "$x per minute" rateText, and says
  // so — it never invents a price).
  rateDollarsPerMinute: number | null;
  lowBalance: boolean;
  note: string;
};

// One account's minutes section: the balances, cache, lane split,
// per-repository split, recent jobs and recommendation for ONE
// ledger tenant. The combined single-account view is one of these;
// the owner's per-tenant breakdown is a list of these, each labelled
// with its account.
export type LiveCenterMinutesSection = {
  balances: LiveCenterMinutesBalance[];
  cache: { gbStored: number | null; monthCostText: string; note: string } | null;
  lanes: {
    windowLabel: string;
    // Length of the usage window in days when the service sends
    // it; null otherwise (a "Last N days/hours" label is parsed
    // as the fallback basis, anything else projects nothing).
    windowDays: number | null;
    spotMinutes: number | null;
    onDemandMinutes: number | null;
    creditsDrawn: number | null;
  } | null;
  // Real per-day usage when the service sends it; empty otherwise
  // and the daily bars simply do not render.
  dailyUsage: { day: string; minutes: number | null }[];
  byRepository: { repo: string; minutes: number | null; jobs: number | null }[];
  recentJobs: {
    name: string;
    repo: string;
    machine: string;
    lane: string;
    durationText: string;
    creditsDrawn: number | null;
  }[];
  recommendation: { text: string; actionLabel: string } | null;
};

// One tenant's section in the owner's per-tenant breakdown: the
// tenant id, its display label and its paused flag ride alongside
// the section, so a balance can never be read as another account's.
export type LiveCenterMinutesTenant = LiveCenterMinutesSection & {
  tenantId: string;
  label: string;
  paused: boolean;
};

export type LiveCenterMinutesView = LiveCenterMinutesSection & {
  configured: boolean;
  // The owner's per-tenant breakdown; empty for every other session,
  // whose view is the single combined section above.
  tenants: LiveCenterMinutesTenant[];
  buyPath: string;
};

function normalizeMinutesSection(root: Record<string, unknown>): LiveCenterMinutesSection {
  const nullable = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const cacheRaw = asRecord(root.cache);
  const lanesRaw = asRecord(root.lanes);
  const recommendationRaw = asRecord(root.recommendation);
  return {
    balances: asArray(root.balances).map((item) => {
      const balance = asRecord(item);
      return {
        kind: asText(balance.kind),
        label: asText(balance.label),
        minutesLeft: nullable(balance.minutesLeft),
        packMinutes: nullable(balance.packMinutes),
        rateText: asText(balance.rateText),
        rateDollarsPerMinute: nullable(balance.rateDollarsPerMinute),
        lowBalance: balance.lowBalance === true,
        note: asText(balance.note),
      };
    }),
    cache:
      Object.keys(cacheRaw).length > 0
        ? {
            gbStored: nullable(cacheRaw.gbStored),
            monthCostText: asText(cacheRaw.monthCostText),
            note: asText(cacheRaw.note),
          }
        : null,
    lanes:
      Object.keys(lanesRaw).length > 0
        ? {
            windowLabel: asText(lanesRaw.windowLabel),
            windowDays: nullable(lanesRaw.windowDays),
            spotMinutes: nullable(lanesRaw.spotMinutes),
            onDemandMinutes: nullable(lanesRaw.onDemandMinutes),
            creditsDrawn: nullable(lanesRaw.creditsDrawn),
          }
        : null,
    dailyUsage: asArray(root.dailyUsage).map((item) => {
      const row = asRecord(item);
      return { day: asText(row.day), minutes: nullable(row.minutes) };
    }),
    byRepository: asArray(root.byRepository).map((item) => {
      const row = asRecord(item);
      return {
        repo: asText(row.repo),
        minutes: nullable(row.minutes),
        jobs: nullable(row.jobs),
      };
    }),
    recentJobs: asArray(root.recentJobs).map((item) => {
      const job = asRecord(item);
      return {
        name: asText(job.name),
        repo: asText(job.repo),
        machine: asText(job.machine),
        lane: asText(job.lane),
        durationText: asText(job.durationText),
        creditsDrawn: nullable(job.creditsDrawn),
      };
    }),
    recommendation: asText(recommendationRaw.text)
      ? {
          text: asText(recommendationRaw.text),
          actionLabel: asText(recommendationRaw.actionLabel) || "See your options",
        }
      : null,
  };
}

function emptyMinutesSection(): LiveCenterMinutesSection {
  return {
    balances: [],
    cache: null,
    lanes: null,
    dailyUsage: [],
    byRepository: [],
    recentJobs: [],
    recommendation: null,
  };
}

export function normalizeLiveCenterMinutes(raw: unknown): LiveCenterMinutesView {
  const root = asRecord(raw);
  const configured = root.configured === true;
  return {
    configured,
    ...(configured ? normalizeMinutesSection(root) : emptyMinutesSection()),
    tenants: configured
      ? asArray(root.tenants).map((item) => {
          const tenant = asRecord(item);
          return {
            tenantId: asText(tenant.tenantId),
            label: asText(tenant.label) || asText(tenant.tenantId),
            paused: tenant.paused === true,
            ...normalizeMinutesSection(tenant),
          };
        })
      : [],
    buyPath: asText(root.buyPath) || LIVE_CENTER_MINUTES_BUY_PATH,
  };
}


// --- Minutes allotment + projection (stack D2) --------------------
// Pure derivations over the real minutes payload. A field the
// service does not report stays null here and the tab says what is
// missing instead of projecting from air.

export type LiveCenterMinutesAllotment = {
  usedMinutes: number;
  packMinutes: number;
  minutesLeft: number;
  usedPercent: number;
};

export function minutesAllotment(
  balance: LiveCenterMinutesBalance,
): LiveCenterMinutesAllotment | null {
  if (
    balance.packMinutes === null ||
    balance.minutesLeft === null ||
    balance.packMinutes <= 0
  ) {
    return null;
  }
  const minutesLeft = Math.max(0, Math.min(balance.minutesLeft, balance.packMinutes));
  const usedMinutes = balance.packMinutes - minutesLeft;
  return {
    usedMinutes,
    packMinutes: balance.packMinutes,
    minutesLeft,
    usedPercent: Math.round((usedMinutes / balance.packMinutes) * 1000) / 10,
  };
}

// The window length the projection divides by: the numeric field
// when sent, else an explicit "Last N days / N hours" label.
export function minutesWindowDays(section: LiveCenterMinutesSection): number | null {
  const lanes = section.lanes;
  if (!lanes) return null;
  if (lanes.windowDays !== null && lanes.windowDays > 0) return lanes.windowDays;
  const days = /last\s+(\d+(?:\.\d+)?)\s+days?/i.exec(lanes.windowLabel);
  if (days) return Number(days[1]);
  const hours = /last\s+(\d+(?:\.\d+)?)\s+hours?/i.exec(lanes.windowLabel);
  if (hours) return Number(hours[1]) / 24;
  return null;
}

function balanceRateDollars(balance: LiveCenterMinutesBalance): number | null {
  if (balance.rateDollarsPerMinute !== null && balance.rateDollarsPerMinute >= 0) {
    return balance.rateDollarsPerMinute;
  }
  const match = /\$\s*(\d+(?:\.\d+)?)\s*(?:per\s+minute|\/\s*min)/i.exec(balance.rateText);
  return match ? Number(match[1]) : null;
}

export type LiveCenterMinutesProjection = {
  windowLabel: string;
  windowDays: number;
  windowMinutes: number;
  dailyMinutes: number;
  projected30DayMinutes: number;
  // Null when no single priced balance can price the usage (rate
  // not reported, or several balances with different rates and no
  // per-balance usage split) — the minutes projection still shows.
  projected30DayCostDollars: number | null;
  rateDollarsPerMinute: number | null;
  // Days the current total balance covers at this pace; null when
  // a balance figure is missing or usage is zero.
  balanceDaysLeft: number | null;
};

export function minutesProjection(
  section: LiveCenterMinutesSection,
): LiveCenterMinutesProjection | null {
  const lanes = section.lanes;
  const windowDays = minutesWindowDays(section);
  if (!lanes || windowDays === null || windowDays <= 0) return null;
  if (lanes.spotMinutes === null && lanes.onDemandMinutes === null) return null;
  const windowMinutes = (lanes.spotMinutes ?? 0) + (lanes.onDemandMinutes ?? 0);
  const dailyMinutes = windowMinutes / windowDays;
  const projected30DayMinutes = dailyMinutes * 30;
  const priced = section.balances
    .map((balance) => balanceRateDollars(balance))
    .filter((rate): rate is number => rate !== null);
  const rate =
    priced.length > 0 && priced.every((value) => value === priced[0])
      ? priced[0]
      : null;
  const balancesKnown =
    section.balances.length > 0 &&
    section.balances.every((balance) => balance.minutesLeft !== null);
  const totalLeft = balancesKnown
    ? section.balances.reduce((sum, balance) => sum + (balance.minutesLeft ?? 0), 0)
    : null;
  return {
    windowLabel: lanes.windowLabel,
    windowDays,
    windowMinutes,
    dailyMinutes,
    projected30DayMinutes,
    projected30DayCostDollars:
      rate === null
        ? null
        : Math.round(projected30DayMinutes * rate * 100) / 100,
    rateDollarsPerMinute: rate,
    balanceDaysLeft:
      totalLeft !== null && dailyMinutes > 0 ? totalLeft / dailyMinutes : null,
  };
}

// --- Approved sidebar console (owner order Dec 22, 2026) ----------
// Pure derivations for the Queue dashboard / Statistics graphics.
// Everything reads the board history the payload already carries;
// a field the payload does not report stays null/empty here so the
// console renders an honest empty state instead of a mock number.

export type LiveCenterSevenDaySummary = {
  days: LiveCenterHistoryDay[];
  entered: number;
  merged: number;
  removed: number;
  // Median of the recorded daily queue-time medians (null when no
  // day recorded one) — labelled as such, never dressed as a mean.
  queueTimeMedianMs: number | null;
  checksPassed: number | null;
  checksFailed: number | null;
  checksPending: number | null;
  runtimeMedianMs: number | null;
};

function medianOf(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2);
}

export function sevenDaySummary(history: LiveCenterHistory): LiveCenterSevenDaySummary {
  const days = history.daily.slice(-7);
  const sumNullable = (pick: (day: LiveCenterHistoryDay) => number | null): number | null => {
    const vals = days.map(pick).filter((v): v is number => v !== null);
    return vals.length === 0 ? null : vals.reduce((a, b) => a + b, 0);
  };
  return {
    days,
    entered: days.reduce((sum, day) => sum + day.entered, 0),
    merged: days.reduce((sum, day) => sum + day.merged, 0),
    removed: days.reduce((sum, day) => sum + day.removed, 0),
    queueTimeMedianMs: medianOf(days.map((day) => day.queueTimeMedianMs)),
    checksPassed: sumNullable((day) => day.checksPassed),
    checksFailed: sumNullable((day) => day.checksFailed),
    checksPending: sumNullable((day) => day.checksPending),
    runtimeMedianMs: medianOf(days.map((day) => day.runtimeMedianMs)),
  };
}

export type LiveCenterQueueBadge = "TESTING" | "NEXT BATCH" | "QUEUED" | "MERGED" | "DEQUEUED";

// Badge from real state only: a PR whose checks are running/failing
// is TESTING; a member of the planner's proposed batch (checks not
// running) is NEXT BATCH; every other queued PR is QUEUED.
export function queueBadgeFor(
  pr: Pick<LiveCenterPullRequest, "number" | "stage">,
  batch: Pick<LiveCenterBatch, "proposed" | "members">,
): LiveCenterQueueBadge {
  if (pr.stage === "checking" || pr.stage === "failing") return "TESTING";
  if (batch.proposed && pr.number !== null && batch.members.some((m) => m.number === pr.number)) {
    return "NEXT BATCH";
  }
  return "QUEUED";
}

// Board tab addressing. The board keeps its active tab in internal
// state, but the account sidebar's "Runner minutes" entry deep-links
// to the Minutes view as /account/live-center/#minutes, so the board
// resolves its active tab from the URL hash: on mount and on every
// hashchange. A hash naming a tab id selects that tab; an absent or
// unknown hash selects the Overview tab, the board's default.
export type LiveCenterTabId =
  | "overview"
  | "prs"
  | "queue"
  | "runs"
  | "runners"
  | "stats"
  | "config"
  | "priorities"
  | "protections"
  | "activity"
  | "conflicts"
  | "inbox"
  | "seats"
  | "minutes";

export const LIVE_CENTER_TAB_IDS: readonly LiveCenterTabId[] = [
  "overview",
  "prs",
  "queue",
  "runs",
  "runners",
  "stats",
  "config",
  "priorities",
  "protections",
  "activity",
  "conflicts",
  "inbox",
  "seats",
  "minutes",
];

export const LIVE_CENTER_DEFAULT_TAB: LiveCenterTabId = "overview";

const LIVE_CENTER_HASH_ALIASES: Record<string, LiveCenterTabId> = {
  dashboard: "overview",
  "queue-dashboard": "overview",
  statistics: "stats",
  "queue-settings": "config",
  settings: "config",
  "priorities-scopes": "priorities",
  "protections-freezes": "protections",
  "activity-log": "activity",
  "conflict-resolution": "conflicts",
};

export function liveCenterTabFromHash(hash: string | null | undefined): LiveCenterTabId {
  const name = typeof hash === "string" ? hash.replace(/^#/, "").trim() : "";
  if ((LIVE_CENTER_TAB_IDS as readonly string[]).includes(name)) return name as LiveCenterTabId;
  return LIVE_CENTER_HASH_ALIASES[name] ?? LIVE_CENTER_DEFAULT_TAB;
}
