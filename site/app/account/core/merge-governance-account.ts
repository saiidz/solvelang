// Merge Governance customer surface (Phase A): pure request shaping
// and board interpretation for the signed-in account screen. No
// fetch, no window — the component owns I/O and this module owns
// the contracts, so the public QA suite can pin the shapes directly.
//
// Backend contracts (platform api-access, tenant = session account):
//   POST /customer/merge-governance/enable {installationId, owner, repo, requiredChecks?}
//   GET  /customer/merge-governance/board?owner=&repo=
//        -> the governor's raw board payload (normalizeLiveCenterBoard
//           shapes it for display, same as Live Center)
//   GET  /customer/merge-governance/decisions?limit=&action=&repo=&since=
//   POST /customer/merge-governance/rules {owner, repo, rules}
//        -> governor strict validation; 400 invalid_rules carries a
//           details list the screen renders verbatim
//   GET  /customer/subscriptions/merge-governance/seats
//        -> { purchasedSeats, activeSeats, availableSeats, mode,
//             members: [{ identity, state, source, invitedAt,
//             activatedAt }], ... }
//   POST /customer/subscriptions/merge-governance/seats/mode
//        { mode: "manual" | "automatic" }
//   POST /customer/subscriptions/merge-governance/seats/invite
//        { identity } — email or GitHub login, purchaser's session
//   POST /customer/subscriptions/merge-governance/seats/accept
//        { accountId } — the PURCHASER's account id; the invitee
//        identity is derived server-side from the session email

import type { GitHubBindingsRepository, GitHubBindingsView } from "./github-auto-run";
import type {
  LiveCenterBoardView,
  LiveCenterFreezeWindow,
  LiveCenterPriorityLane,
  LiveCenterProtections,
  LiveCenterScheduledFreeze,
  LiveCenterScheduling,
  LiveCenterSchedulingMode,
} from "./live-center";
import { describeFreezeWindow } from "./live-center";

const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

export const MGOV_MAX_BATCH_SIZE = 50;

export function splitRepoFullName(fullName: string): { owner: string; repo: string } | null {
  if (typeof fullName !== "string") return null;
  const parts = fullName.split("/");
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!SEGMENT.test(owner) || !SEGMENT.test(repo)) return null;
  return { owner, repo };
}

// The enable request for one connected repository, or null when the
// repository cannot be governed yet (no installation binding — the
// screen says so instead of offering a doomed Enable).
export function buildEnableRequest(
  repository: GitHubBindingsRepository,
): { installationId: number; owner: string; repo: string } | null {
  const split = splitRepoFullName(repository.fullName);
  const installationId = repository.installationId;
  if (!split || typeof installationId !== "number" || !Number.isSafeInteger(installationId) || installationId <= 0) {
    return null;
  }
  return { installationId, owner: split.owner, repo: split.repo };
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

// Pause-now freeze: every day, all day, in the visitor's timezone.
// The governor treats an unpinned gate fail-closed and a freeze
// window as "plan no merge-bound batches", so this window is a
// true pause that the customer can lift with one Resume click.
export function pauseNowWindow(timezone: string): LiveCenterFreezeWindow {
  return {
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    startHHMM: "00:00",
    endHHMM: "23:59",
    timezone: timezone || "UTC",
  };
}

export function pauseRules(timezone: string): { freezeWindows: LiveCenterFreezeWindow[] } {
  return { freezeWindows: [pauseNowWindow(timezone)] };
}

// Resume clears freeze windows only; every other rules field merges
// server-side and survives untouched.
export function resumeRules(): { freezeWindows: LiveCenterFreezeWindow[] } {
  return { freezeWindows: [] };
}

export function batchSizeRules(value: number): { batchSize: number } | null {
  if (!Number.isSafeInteger(value) || value < 1 || value > MGOV_MAX_BATCH_SIZE) return null;
  return { batchSize: value };
}

// Pause batching (backend Dec 22, 2026): while paused the planner
// caps batches at one — the head still merges singly, multi-PR
// batches stop. Distinct from Freeze queue (holds all merges).
export function batchingPausedRules(paused: boolean): { batchingPaused: boolean } {
  return { batchingPaused: paused === true };
}

export const MGOV_MAX_SCHEDULED_FREEZES = 50;
export const MGOV_MAX_PRIORITY_LANES = 10;

// One-off scheduled freezes replace wholesale on write (create =
// list with the new entry, cancel = list without it), so builders
// always send the full list the board reported, changed by one.
export function scheduledFreezeRules(
  freezes: LiveCenterScheduledFreeze[],
): { scheduledFreezes: LiveCenterScheduledFreeze[] } | null {
  if (!Array.isArray(freezes) || freezes.length > MGOV_MAX_SCHEDULED_FREEZES) return null;
  const ids = new Set<string>();
  for (const freeze of freezes) {
    if (!freeze.id.trim() || freeze.id.length > 80 || ids.has(freeze.id)) return null;
    ids.add(freeze.id);
    const start = Date.parse(freeze.startsAt);
    const end = Date.parse(freeze.endsAt);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    if (!freeze.reason.trim() || freeze.reason.length > 300) return null;
    if (!freeze.scope.trim() || freeze.scope.length > 200) return null;
  }
  return { scheduledFreezes: freezes };
}

export function newScheduledFreeze(input: {
  startsAt: string;
  endsAt: string;
  reason: string;
  scope: string;
}): LiveCenterScheduledFreeze | null {
  const candidate: LiveCenterScheduledFreeze = {
    id: `freeze-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    reason: input.reason.trim(),
    scope: input.scope.trim() || "repo",
  };
  return scheduledFreezeRules([candidate]) ? candidate : null;
}

// Protection switches replace wholesale server-side (top-level rules
// fields merge, the protections object does not), so a toggle always
// sends all four switches with one flipped.
export type MgovProtectionField =
  | "requireGreenGate"
  | "requireReviewApproval"
  | "dismissStaleApprovals"
  | "blockForcePush";

export function protectionsRules(
  current: LiveCenterProtections,
  field: MgovProtectionField,
  value: boolean,
): { protections: Record<MgovProtectionField, boolean> } {
  return {
    protections: {
      requireGreenGate: current.requireGreenGate,
      requireReviewApproval: current.requireReviewApproval,
      dismissStaleApprovals: current.dismissStaleApprovals,
      blockForcePush: current.blockForcePush,
      [field]: value === true,
    },
  };
}

// Priority lanes replace wholesale on write, ordered — earlier lane
// plans first. A lane needs a name and at least one label or scope
// path (the governor's write gate rejects empty lanes).
export function priorityLanesRules(
  lanes: LiveCenterPriorityLane[],
): { priorityLanes: LiveCenterPriorityLane[] } | null {
  if (!Array.isArray(lanes) || lanes.length > MGOV_MAX_PRIORITY_LANES) return null;
  const names = new Set<string>();
  for (const lane of lanes) {
    const name = lane.name.trim();
    if (!name || name.length > 60 || names.has(name)) return null;
    names.add(name);
    if (lane.labels.length > 20 || lane.scopePaths.length > 50) return null;
    if (lane.labels.length + lane.scopePaths.length === 0) return null;
    if ([...lane.labels, ...lane.scopePaths].some((item) => !item.trim())) return null;
  }
  return { priorityLanes: lanes };
}

export function parseLaneList(raw: string): string[] {
  return [...new Set(raw.split(",").map((item) => item.trim()).filter(Boolean))];
}

// Scheduling (governor Stack E2): strict write gate mirrored —
// mode serial|parallel|isolated, parallelChecks 1..16, batchWait
// whole minutes 0..120, speculative boolean. Serial mode forces
// the effective parallel cap to one server-side whatever is
// stored; without speculation the planner plans one batch and
// reports the unused cap. Only sent when the board reported the
// scheduling fields (feature-detect in normalizeRules).
export const MGOV_MAX_PARALLEL_CHECKS = 16;
export const MGOV_MAX_BATCH_WAIT_MINUTES = 120;
export const MGOV_SCHEDULING_MODES: LiveCenterSchedulingMode[] = [
  "serial",
  "parallel",
  "isolated",
];

export function schedulingRules(input: {
  schedulingMode: LiveCenterSchedulingMode;
  parallelChecks: number;
  batchWait: number;
  speculative: boolean;
}): Pick<LiveCenterScheduling, "schedulingMode" | "parallelChecks" | "batchWait" | "speculative"> | null {
  if (!MGOV_SCHEDULING_MODES.includes(input.schedulingMode)) return null;
  if (
    !Number.isInteger(input.parallelChecks) ||
    input.parallelChecks < 1 ||
    input.parallelChecks > MGOV_MAX_PARALLEL_CHECKS
  ) {
    return null;
  }
  if (
    !Number.isInteger(input.batchWait) ||
    input.batchWait < 0 ||
    input.batchWait > MGOV_MAX_BATCH_WAIT_MINUTES
  ) {
    return null;
  }
  if (typeof input.speculative !== "boolean") return null;
  return {
    schedulingMode: input.schedulingMode,
    parallelChecks: input.parallelChecks,
    batchWait: input.batchWait,
    speculative: input.speculative,
  };
}

export type MgovQueueSections = {
  queued: LiveCenterBoardView["pullRequests"];
  merged: LiveCenterBoardView["history"]["merged"];
  dequeued: LiveCenterBoardView["history"]["removed"];
};

export function queueSections(board: LiveCenterBoardView): MgovQueueSections {
  return {
    queued: board.pullRequests,
    merged: board.history.merged,
    dequeued: board.history.removed,
  };
}

export type MgovGovernanceState =
  | { kind: "paused"; frozenUntil: string }
  | { kind: "frozen"; frozenUntil: string }
  | { kind: "active"; frozenUntil: string };

// The board's own per-request state, never a local guess: the
// owner's kill-state (paused) outranks a scheduled freeze.
export function governanceState(board: LiveCenterBoardView): MgovGovernanceState {
  if (board.summary.paused) return { kind: "paused", frozenUntil: board.summary.frozenUntil };
  if (board.summary.frozen) return { kind: "frozen", frozenUntil: board.summary.frozenUntil };
  return { kind: "active", frozenUntil: board.summary.frozenUntil };
}

export function freezeWindowLine(window: LiveCenterFreezeWindow): string {
  return describeFreezeWindow(window);
}

export type MgovSeatCounts = {
  purchasedSeats: number;
  activeSeats: number;
  availableSeats: number;
};

// Defensive read of the seats summary: numbers only, anything else
// (older service, disabled billing) reads as null and the screen
// simply omits the line rather than inventing counts.
export function seatCounts(raw: unknown): MgovSeatCounts | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const purchased = record.purchasedSeats;
  const active = record.activeSeats;
  if (typeof purchased !== "number" || typeof active !== "number") return null;
  if (!Number.isFinite(purchased) || !Number.isFinite(active)) return null;
  const available =
    typeof record.availableSeats === "number" && Number.isFinite(record.availableSeats)
      ? record.availableSeats
      : Math.max(0, purchased - active);
  return { purchasedSeats: purchased, activeSeats: active, availableSeats: available };
}

export type MgovSeatMode = "manual" | "automatic";

export type MgovSeatMember = {
  identity: string;
  state: "invited" | "active";
  source: string;
  invitedAt: string | null;
  activatedAt: string | null;
};

export type MgovSeatsView = MgovSeatCounts & {
  mode: MgovSeatMode;
  members: MgovSeatMember[];
};

// The full seats read for the billing panel: counts (same defensive
// rule as seatCounts) plus the billing mode and the typed member
// list. Unknown mode values read as manual (the service default);
// malformed member entries are dropped, never rendered half-typed.
export function seatSummaryView(raw: unknown): MgovSeatsView | null {
  const counts = seatCounts(raw);
  if (!counts || !raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const members: MgovSeatMember[] = [];
  if (Array.isArray(record.members)) {
    for (const entry of record.members) {
      if (!entry || typeof entry !== "object") continue;
      const member = entry as Record<string, unknown>;
      if (typeof member.identity !== "string" || !member.identity) continue;
      if (member.state !== "invited" && member.state !== "active") continue;
      members.push({
        identity: member.identity,
        state: member.state,
        source: typeof member.source === "string" ? member.source : "",
        invitedAt: typeof member.invitedAt === "string" ? member.invitedAt : null,
        activatedAt: typeof member.activatedAt === "string" ? member.activatedAt : null,
      });
    }
  }
  return {
    ...counts,
    mode: record.mode === "automatic" ? "automatic" : "manual",
    members,
  };
}

// Invite identity: an email address or a GitHub login (the service
// normalizes both, GitHub logins under a github: prefix). The form
// validates shape only; the service remains the authority.
export function buildInviteRequest(rawIdentity: string): { identity: string } | null {
  const identity = rawIdentity.trim().toLowerCase();
  if (!identity || identity.length > 254) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity)) return { identity };
  const login = identity.startsWith("github:") ? identity.slice("github:".length) : identity;
  if (/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(login)) return { identity };
  return null;
}

export function buildModeRequest(mode: string): { mode: MgovSeatMode } | null {
  return mode === "manual" || mode === "automatic" ? { mode } : null;
}

// Accept needs the purchaser's account ID (the seat record lives on
// the purchaser's tenant). The invitee's own identity never travels
// in the body — the service derives it from the session.
export function buildAcceptRequest(rawAccountId: string): { accountId: string } | null {
  const accountId = rawAccountId.trim();
  return /^acct_[a-f0-9]{32}$/.test(accountId) ? { accountId } : null;
}

// --- Live Center home (owner order Dec 21, 2026) ---------------------
// Merge Governance lives in the Live Center now; these helpers own
// the tenant-scoped paths and the first-repository choice so the
// board component stays I/O-only and the shapes stay pinned here.

export type MgovSelectedRepo = { owner: string; repo: string; fullName: string };

export function selectedRepo(fullName: string): MgovSelectedRepo | null {
  const split = splitRepoFullName(fullName);
  return split ? { owner: split.owner, repo: split.repo, fullName } : null;
}

// The repository the Live Center opens on: the first already-enabled
// repository with a governable name, falling back to the first
// connected repository when none is enabled yet. Null means nothing
// is connected (the screen then shows the Connect GitHub state).
export function initialRepository(
  repositories: readonly { fullName: string; governanceEnabled?: boolean }[],
): MgovSelectedRepo | null {
  for (const repository of repositories) {
    if (!repository.governanceEnabled) continue;
    const target = selectedRepo(repository.fullName);
    if (target) return target;
  }
  for (const repository of repositories) {
    const target = selectedRepo(repository.fullName);
    if (target) return target;
  }
  return null;
}

// The repository selector is a slim bar once governance is running:
// it starts expanded only for first-run discovery — nothing selected
// yet, or no repository enabled yet, so Connect/Enable is visible
// without hunting. The customer's own Show/Hide choice overrides
// this default in the panel.
export function repositoryPanelStartsExpanded(
  bindings: GitHubBindingsView | null,
  selected: MgovSelectedRepo | null,
): boolean {
  if (!bindings || !selected) return true;
  return !bindings.repositories.some((repository) => repository.governanceEnabled);
}

export function mgovBoardPath(repo: MgovSelectedRepo): string {
  return `/customer/merge-governance/board?owner=${encodeURIComponent(repo.owner)}&repo=${encodeURIComponent(repo.repo)}`;
}

export function mgovDecisionsPath(fullName: string, limit = 25): string {
  return `/customer/merge-governance/decisions?repo=${encodeURIComponent(fullName)}&limit=${limit}`;
}

export type MgovSettingsDiffEntry = {
  field: string;
  before: unknown;
  after: unknown;
};

export type MgovDecisionRow = {
  ts?: string;
  action?: string;
  repo?: string;
  reason?: string;
  pr?: number;
  // Who made the change, when the governor recorded it (settings
  // writes). Absent on older entries — the log says so, never guesses.
  actor?: string;
  // Field-level before/after for a settings write. Absent/null on
  // entries recorded before diffs were stored, and on every
  // non-settings decision.
  settingsDiff?: MgovSettingsDiffEntry[] | null;
};

// Defensive read of the decisions list: typed rows only, anything
// else drops out rather than rendering half-typed.
export function normalizeDecisions(raw: unknown): MgovDecisionRow[] {
  if (!raw || typeof raw !== "object") return [];
  const list = (raw as Record<string, unknown>).decisions;
  if (!Array.isArray(list)) return [];
  const rows: MgovDecisionRow[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const diffRaw = record.settingsDiff;
    rows.push({
      ts: typeof record.ts === "string" ? record.ts : undefined,
      action: typeof record.action === "string" ? record.action : undefined,
      repo: typeof record.repo === "string" ? record.repo : undefined,
      reason: typeof record.reason === "string" ? record.reason : undefined,
      pr: typeof record.pr === "number" ? record.pr : undefined,
      actor:
        typeof record.actor === "string" && record.actor.trim()
          ? record.actor.trim()
          : undefined,
      settingsDiff: Array.isArray(diffRaw)
        ? diffRaw
            .filter(
              (entry): entry is Record<string, unknown> =>
                Boolean(entry) &&
                typeof entry === "object" &&
                typeof (entry as Record<string, unknown>).field === "string",
            )
            .map((entry) => ({
              field: entry.field as string,
              before: entry.before ?? null,
              after: entry.after ?? null,
            }))
        : null,
    });
  }
  return rows;
}

// --- Activity log filters + settings-diff display -------------------
// Pure derivations over the decisions feed: category chips, text
// search, and before/after formatting. The component owns state;
// these stay pinned by the studio suite.

export type MgovDecisionCategory =
  | "all"
  | "settings"
  | "merges"
  | "dequeues"
  | "freezes";

export const MGOV_DECISION_CATEGORIES: { id: MgovDecisionCategory; label: string }[] = [
  { id: "all", label: "All events" },
  { id: "settings", label: "Settings" },
  { id: "merges", label: "Merges" },
  { id: "dequeues", label: "Dequeues" },
  { id: "freezes", label: "Freezes" },
];

export function decisionCategory(
  action: string | undefined,
): Exclude<MgovDecisionCategory, "all"> | "other" {
  const name = (action ?? "").toLowerCase();
  if (name === "rules_updated" || name === "rules_fallback") return "settings";
  if (/freeze|frozen/.test(name)) return "freezes";
  if (/merge|landed|landing/.test(name)) return "merges";
  if (/dequeue|eject|dissolv|removed|blocked|held/.test(name)) return "dequeues";
  return "other";
}

export function filterDecisions(
  decisions: MgovDecisionRow[],
  category: MgovDecisionCategory,
  query: string,
): MgovDecisionRow[] {
  const needle = query.trim().toLowerCase().replace(/^#/, "");
  return decisions.filter((decision) => {
    if (category !== "all" && decisionCategory(decision.action) !== category) {
      return false;
    }
    if (!needle) return true;
    const haystack = [
      decision.action ?? "",
      decision.reason ?? "",
      decision.actor ?? "",
      decision.repo ?? "",
      decision.pr !== undefined ? String(decision.pr) : "",
      ...(decision.settingsDiff ?? []).map((entry) => entry.field),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}

const SETTINGS_FIELD_LABELS: Record<string, string> = {
  batchSize: "Batch size",
  widenTo: "Widen batches to",
  widenBelowFailureRate: "Widen below failure rate",
  priorityLabels: "Priority labels",
  requiredChecks: "Required checks",
  freezeWindows: "Freeze windows",
  batchingPaused: "Pause batching",
  scheduledFreezes: "Scheduled freezes",
  protections: "Protections",
  priorityLanes: "Priority lanes",
};

export function settingsFieldLabel(field: string): string {
  return SETTINGS_FIELD_LABELS[field] ?? field;
}

// One settings value as the log shows it. Booleans read as on/off,
// empty lists as "none", structured values as compact JSON — the
// exact stored value, never a paraphrase that could drift.
export function formatSettingsValue(value: unknown): string {
  if (value === null || value === undefined) return "not set";
  if (typeof value === "boolean") return value ? "on" : "off";
  if (typeof value === "number" || typeof value === "string") return String(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return "none";
    if (value.every((item) => typeof item === "string")) return value.join(", ");
  }
  return JSON.stringify(value);
}
