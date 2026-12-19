import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  batchSizeRules,
  buildEnableRequest,
  governanceState,
  pauseNowWindow,
  pauseRules,
  queueSections,
  resumeRules,
  seatCounts,
  splitRepoFullName,
} from "./merge-governance-account";
import type { LiveCenterBoardView } from "./live-center";

test("splitRepoFullName accepts owner/repo and rejects anything else", () => {
  assert.deepEqual(splitRepoFullName("acme/alpha"), { owner: "acme", repo: "alpha" });
  assert.deepEqual(splitRepoFullName("acme/alpha.beta-1"), { owner: "acme", repo: "alpha.beta-1" });
  assert.equal(splitRepoFullName("alpha"), null);
  assert.equal(splitRepoFullName("a/b/c"), null);
  assert.equal(splitRepoFullName("bad owner/alpha"), null);
  assert.equal(splitRepoFullName("../escaped"), null);
  assert.equal(splitRepoFullName(""), null);
});

test("buildEnableRequest needs a split name and a positive installation id", () => {
  assert.deepEqual(buildEnableRequest({ fullName: "acme/alpha", installationId: 4242 }), {
    installationId: 4242,
    owner: "acme",
    repo: "alpha",
  });
  assert.equal(buildEnableRequest({ fullName: "acme/alpha", installationId: null }), null);
  assert.equal(buildEnableRequest({ fullName: "acme/alpha", installationId: 0 }), null);
  assert.equal(buildEnableRequest({ fullName: "no-slash", installationId: 4242 }), null);
});

test("pause covers the whole week in the visitor timezone; resume clears windows only", () => {
  assert.deepEqual(pauseNowWindow("Europe/Bucharest"), {
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    startHHMM: "00:00",
    endHHMM: "23:59",
    timezone: "Europe/Bucharest",
  });
  assert.deepEqual(pauseRules("UTC").freezeWindows.length, 1);
  assert.deepEqual(resumeRules(), { freezeWindows: [] });
});

test("batchSizeRules bounds to the governor's 1..50 integer range", () => {
  assert.deepEqual(batchSizeRules(1), { batchSize: 1 });
  assert.deepEqual(batchSizeRules(50), { batchSize: 50 });
  assert.equal(batchSizeRules(0), null);
  assert.equal(batchSizeRules(51), null);
  assert.equal(batchSizeRules(2.5), null);
});

function fakeBoard(overrides: Partial<LiveCenterBoardView> = {}): LiveCenterBoardView {
  return {
    summary: { paused: false, frozen: false, frozenUntil: "", nextFreezeAt: "" },
    pullRequests: [],
    history: { merged: [], removed: [], daily: [], period: { days: 0, entered: 0, merged: 0, removed: 0 } },
    ...overrides,
  } as LiveCenterBoardView;
}

test("governanceState prefers the owner pause over a freeze", () => {
  assert.equal(governanceState(fakeBoard()).kind, "active");
  assert.equal(
    governanceState(fakeBoard({ summary: { paused: false, frozen: true, frozenUntil: "2026-12-19T00:00:00Z", nextFreezeAt: "" } })).kind,
    "frozen",
  );
  assert.equal(
    governanceState(fakeBoard({ summary: { paused: true, frozen: true, frozenUntil: "2026-12-19T00:00:00Z", nextFreezeAt: "" } })).kind,
    "paused",
  );
});

test("queueSections maps queued/merged/dequeued straight from the board view", () => {
  const board = fakeBoard({
    pullRequests: [{ number: 1 }] as never,
    history: {
      merged: [{ number: 2, title: "landed", at: "", queueTimeMs: null, reason: "" }],
      removed: [{ number: 3, title: "dropped", at: "", queueTimeMs: null, reason: "checks failing" }],
      daily: [],
      period: { days: 0, entered: 0, merged: 0, removed: 0 },
    },
  });
  const sections = queueSections(board);
  assert.equal(sections.queued.length, 1);
  assert.equal(sections.merged[0]?.number, 2);
  assert.equal(sections.dequeued[0]?.reason, "checks failing");
});

test("seatCounts reads numbers defensively and nothing else", () => {
  assert.deepEqual(seatCounts({ purchasedSeats: 5, activeSeats: 2 }), { purchasedSeats: 5, activeSeats: 2, availableSeats: 3 });
  assert.deepEqual(seatCounts({ purchasedSeats: 5, activeSeats: 2, availableSeats: 9 }), { purchasedSeats: 5, activeSeats: 2, availableSeats: 9 });
  assert.equal(seatCounts(null), null);
  assert.equal(seatCounts({ purchasedSeats: "5", activeSeats: 2 }), null);
  assert.equal(seatCounts({ error: "disabled" }), null);
});

test("the account screen derives the tenant from the session and never sends one", () => {
  const screen = readFileSync("app/account/merge-governance/MergeGovernanceAccount.tsx", "utf8");
  assert.ok(screen.includes('"/customer/merge-governance/enable"'), "enable goes through the tenant proxy");
  assert.ok(screen.includes("/customer/merge-governance/board?"), "board goes through the tenant proxy");
  assert.ok(screen.includes('"/customer/merge-governance/rules"'), "rules go through the tenant proxy");
  assert.equal(screen.includes("tenantId:"), false, "no client-supplied tenant id anywhere in the screen");
  assert.equal(screen.includes("x-admin-token"), false, "the pilot admin token never reaches the browser");
});
