import assert from "node:assert/strict";
import test from "node:test";
import {
  activityTone,
  batchPanelState,
  countdownMs,
  formatCountdown,
  latestActivity,
  latestRuntimeMedianMs,
  mobileActionLabels,
  needsAttentionItems,
} from "./live-center-dashboard";
import type { LiveCenterBoardView, LiveCenterPullRequest } from "./live-center";

function pr(overrides: Partial<LiveCenterPullRequest>): LiveCenterPullRequest {
  return {
    number: 1,
    title: "A pull request",
    author: "someone",
    draft: false,
    position: 1,
    mergeableState: "clean",
    mergeable: true,
    headSha: "abc1234",
    headRef: "feature",
    baseRef: "main",
    createdAt: "2026-12-23T10:00:00Z",
    updatedAt: "2026-12-23T11:00:00Z",
    labels: [],
    comments: 0,
    isStackChild: false,
    total: 10,
    passed: 10,
    failed: 0,
    pending: 0,
    failing: [],
    checkRuns: [],
    review: { state: "approved", approvals: [], changesRequestedBy: [], requestedReviewers: [] },
    gate: { state: "passed", checks: [] },
    stage: "ready",
    needsOwner: false,
    proofComment: null,
    conflict: null,
    ejectReason: "",
    changedFiles: null,
    changedFilesTruncated: false,
    ...overrides,
  };
}

function board(overrides: Record<string, unknown> = {}): LiveCenterBoardView {
  const base = {
    repoLabel: "owner/repo",
    generatedAt: "2026-12-23T12:00:00Z",
    stale: false,
    dataStale: false,
    defaultBranch: "main",
    stats: {
      openPrs: 0,
      drafts: 0,
      failingPrs: 0,
      checkingPrs: 0,
      readyPrs: 0,
      inQueuePrs: 0,
      waitingOnOwner: 0,
      waitingOnYou: 0,
    },
    queue: [],
    pullRequests: [],
    activity: [],
    runs: [],
    runners: { busy: [], runningUnassigned: 0, queuedJobs: [], busyCount: 0, waitingCount: 0 },
    fleet: { available: false, total: null, online: 0, busy: 0, runners: [] },
    ownerActions: [],
    ownerActionGroups: [],
    inboxGroups: [],
    inboxItems: 0,
    history: { merged: [], removed: [], daily: [], period: { days: 0, entered: 0, merged: 0, removed: 0 } },
    automation: { state: "active", rulesVersion: "", lastEvaluatedAt: null, reposPaused: false },
    pagination: { total: 0, page: 1, perPage: 25, pages: 1 },
    batch: { proposed: false, size: 0, batchSize: 5, baseRef: "main", members: [], blockedBy: null, stoppedReason: "" },
    rules: null,
    summary: { paused: false, frozen: false, frozenUntil: "", nextFreezeAt: "" },
  };
  return { ...base, ...overrides } as unknown as LiveCenterBoardView;
}

const NOW = new Date("2026-12-23T12:00:00Z");

test("needsAttentionItems is empty for a healthy queue so no strip renders", () => {
  const items = needsAttentionItems(board({ pullRequests: [pr({})] }), {
    purchasedSeats: 5,
    activeSeats: 2,
    availableSeats: 3,
  });
  assert.deepEqual(items, []);
});

test("needsAttentionItems names a failing head, conflicts, exhausted seats, and a held queue", () => {
  const items = needsAttentionItems(
    board({
      pullRequests: [
        pr({ number: 7, stage: "failing", failed: 2, failing: ["Unit", "Lint"], gate: { state: "failing", checks: [] } }),
        pr({ number: 8, mergeableState: "dirty" }),
        pr({ number: 9, mergeableState: "dirty" }),
      ],
      summary: { paused: false, frozen: true, frozenUntil: "2026-12-24T00:00:00Z", nextFreezeAt: "" },
    }),
    { purchasedSeats: 3, activeSeats: 3, availableSeats: 0 },
  );
  assert.deepEqual(
    items.map((item) => item.key),
    ["head-failing", "conflicts", "seats-exhausted", "queue-held"],
  );
  assert.equal(items[0].severity, "danger");
  assert.equal(items[0].prNumber, 7);
  assert.match(items[0].detail, /2 failing checks: Unit, Lint/);
  assert.match(items[1].detail, /#8, #9/);
  assert.equal(items[3].severity, "info");
});

test("needsAttentionItems never invents a seats item without purchased seats", () => {
  const items = needsAttentionItems(board({}), { purchasedSeats: 0, activeSeats: 0, availableSeats: 0 });
  assert.deepEqual(items, []);
  assert.deepEqual(needsAttentionItems(board({}), null), []);
});

test("batchPanelState reports a forming batch with an ETA from recorded runtime", () => {
  const state = batchPanelState(
    board({
      pullRequests: [pr({ number: 7 }), pr({ number: 8 })],
      batch: {
        proposed: true,
        size: 2,
        batchSize: 5,
        baseRef: "main",
        members: [
          { number: 7, title: "One" },
          { number: 8, title: "Two" },
        ],
        blockedBy: null,
        stoppedReason: "",
      },
      history: {
        merged: [],
        removed: [],
        daily: [
          { day: "2026-12-22", runtimeMedianMs: 600_000 },
          { day: "2026-12-23", runtimeMedianMs: null },
        ],
        period: { days: 2, entered: 0, merged: 0, removed: 0 },
      },
    }),
    NOW,
  );
  assert.equal(state.kind, "forming");
  assert.equal(state.slotsOpen, 3);
  assert.equal(state.etaMs, 600_000);
  assert.match(state.etaBasis, /most recent recorded median check runtime/);
});

test("batchPanelState shows no ETA rather than a guessed one without recorded runtime", () => {
  const state = batchPanelState(
    board({
      pullRequests: [pr({ number: 7 })],
      batch: {
        proposed: true,
        size: 1,
        batchSize: 5,
        baseRef: "main",
        members: [{ number: 7, title: "One" }],
        blockedBy: null,
        stoppedReason: "",
      },
    }),
    NOW,
  );
  assert.equal(state.etaMs, null);
  assert.match(state.etaBasis, /no ETA is shown rather than a guessed one/);
});

test("batchPanelState counts down to the reported end of a freeze", () => {
  const state = batchPanelState(
    board({
      pullRequests: [pr({ number: 7 })],
      summary: { paused: false, frozen: true, frozenUntil: "2026-12-23T14:30:00Z", nextFreezeAt: "" },
    }),
    NOW,
  );
  assert.equal(state.kind, "held");
  assert.deepEqual(state.countdown, { label: "Queue resumes in", targetIso: "2026-12-23T14:30:00Z" });
  assert.equal(state.etaMs, null);
});

test("batchPanelState names the blocker and the board's own stopped reason", () => {
  const state = batchPanelState(
    board({
      pullRequests: [pr({ number: 7, stage: "failing", failed: 1 })],
      batch: {
        proposed: false,
        size: 0,
        batchSize: 5,
        baseRef: "main",
        members: [],
        blockedBy: { number: 7, title: "Broken head" },
        stoppedReason: "required gate is red",
      },
    }),
    NOW,
  );
  assert.equal(state.kind, "blocked");
  assert.match(state.detail, /#7 Broken head — required gate is red/);
});

test("batchPanelState counts down to the next scheduled freeze while active", () => {
  const state = batchPanelState(
    board({
      summary: { paused: false, frozen: false, frozenUntil: "", nextFreezeAt: "2026-12-23T18:00:00Z" },
    }),
    NOW,
  );
  assert.equal(state.kind, "empty");
  assert.deepEqual(state.countdown, {
    label: "Next scheduled freeze starts in",
    targetIso: "2026-12-23T18:00:00Z",
  });
});

test("latestRuntimeMedianMs scans newest first and skips empty days", () => {
  const view = board({
    history: {
      merged: [],
      removed: [],
      daily: [
        { day: "2026-12-21", runtimeMedianMs: 300_000 },
        { day: "2026-12-22", runtimeMedianMs: null },
        { day: "2026-12-23", runtimeMedianMs: 0 },
      ],
      period: { days: 3, entered: 0, merged: 0, removed: 0 },
    },
  });
  assert.equal(latestRuntimeMedianMs(view), 300_000);
  assert.equal(latestRuntimeMedianMs(board({})), null);
});

test("countdownMs and formatCountdown render compact honest countdowns", () => {
  assert.equal(countdownMs("2026-12-23T12:10:00Z", NOW), 600_000);
  assert.equal(countdownMs("2026-12-23T11:00:00Z", NOW), 0);
  assert.equal(countdownMs("not-a-date", NOW), null);
  assert.equal(formatCountdown(600_000), "10m 00s");
  assert.equal(formatCountdown(45_000), "45s");
  assert.equal(formatCountdown(3_720_000), "1h 2m");
  assert.equal(formatCountdown(90_000_000), "1d 1h");
  assert.equal(formatCountdown(0), "now");
  assert.equal(formatCountdown(null), "now");
});

test("latestActivity sorts newest first, keeps undated rows last, and honors the limit", () => {
  const rows = [
    { ts: "2026-12-23T10:00:00Z", action: "merged", pr: 1 },
    { action: "note", pr: 2 },
    { ts: "2026-12-23T12:00:00Z", action: "dequeued", pr: 3 },
    { ts: "2026-12-23T11:00:00Z", action: "batch planned", pr: 4 },
  ];
  assert.deepEqual(
    latestActivity(rows, 3).map((row) => row.pr),
    [3, 4, 1],
  );
  assert.deepEqual(
    latestActivity(rows, 10).map((row) => row.pr),
    [3, 4, 1, 2],
  );
  assert.deepEqual(latestActivity(rows, 0), []);
});

test("activityTone colors only what the recorded action words carry", () => {
  assert.equal(activityTone("merged"), "success");
  assert.equal(activityTone("queue unfrozen"), "success");
  assert.equal(activityTone("dequeued"), "danger");
  assert.equal(activityTone("queue frozen"), "danger");
  assert.equal(activityTone("batch planned"), "info");
  assert.equal(activityTone(undefined), "info");
  assert.equal(activityTone(""), "info");
});

test("mobileActionLabels mirror the header action words in every state", () => {
  assert.deepEqual(mobileActionLabels({ pageFrozen: false, refreshPaused: false, refreshing: false }), {
    freeze: "Freeze",
    pause: "Pause",
    refresh: "Refresh",
  });
  assert.deepEqual(mobileActionLabels({ pageFrozen: true, refreshPaused: true, refreshing: true }), {
    freeze: "Unfreeze",
    pause: "Resume refresh",
    refresh: "Refreshing…",
  });
});
