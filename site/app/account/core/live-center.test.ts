import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  activityStatusLabel,
  boardDataStale,
  formatDataAsOf,
  deriveRunnerView,
  filterLiveCenterPullRequests,
  formatDurationMs,
  formatRelativeTime,
  gateStateLabel,
  groupPullRequestsByStage,
  laneForPr,
  liveCenterTabFromHash,
  minutesAllotment,
  minutesProjection,
  minutesWindowDays,
  prMatchesScope,
  scopeLaneState,
  normalizeLiveCenterBoard,
  normalizeLiveCenterMinutes,
  paginateList,
  parseOwnerActionWaitingOn,
  reviewStateLabel,
  stageForPullRequest,
  summarizeChecks,
} from "./live-center";

test("summarizeChecks counts array checks by verdict and names the failing ones", () => {
  const summary = summarizeChecks([
    { name: "Rust runtime", status: "completed", conclusion: "success" },
    { name: "Static site", status: "completed", conclusion: "failure" },
    { name: "WASM artifact security", status: "in_progress", conclusion: null },
    { name: "SolveLang Rust security and tests", status: "queued", conclusion: null },
  ]);
  assert.deepEqual(summary, {
    passed: 1,
    failed: 1,
    pending: 2,
    failing: ["Static site"],
  });
});

test("summarizeChecks reads a pre-counted summary object", () => {
  assert.deepEqual(
    summarizeChecks({ passed: 3, failed: 1, pending: 2, failing: ["Static site"] }),
    { passed: 3, failed: 1, pending: 2, failing: ["Static site"] },
  );
  assert.deepEqual(summarizeChecks(undefined), { passed: 0, failed: 0, pending: 0, failing: [] });
  assert.deepEqual(summarizeChecks(null), { passed: 0, failed: 0, pending: 0, failing: [] });
});

test("stageForPullRequest derives the pipeline stage from checks and the draft flag", () => {
  assert.equal(stageForPullRequest({ draft: false, total: 25, passed: 13, failed: 3, pending: 9 }), "failing");
  assert.equal(stageForPullRequest({ draft: true, total: 25, passed: 13, failed: 3, pending: 9 }), "failing");
  assert.equal(stageForPullRequest({ draft: false, total: 10, passed: 6, failed: 0, pending: 4 }), "checking");
  assert.equal(stageForPullRequest({ draft: false, total: 8, passed: 8, failed: 0, pending: 0 }), "ready");
  // A draft with every check green is still waiting on its author.
  assert.equal(stageForPullRequest({ draft: true, total: 8, passed: 8, failed: 0, pending: 0 }), "queue");
  assert.equal(stageForPullRequest({ draft: false, total: 0, passed: 0, failed: 0, pending: 0 }), "queue");
});

test("activityStatusLabel names running, queued, and finished jobs honestly", () => {
  assert.equal(activityStatusLabel("in_progress", null), "Running");
  assert.equal(activityStatusLabel("queued", null), "Queued");
  assert.equal(activityStatusLabel("completed", "success"), "Passed");
  assert.equal(activityStatusLabel("completed", "failure"), "Failed");
  assert.equal(activityStatusLabel("completed", "cancelled"), "Cancelled");
  assert.equal(activityStatusLabel("completed", null), "Completed");
});

test("parseOwnerActionWaitingOn splits the pilot's comma-joined failing checks back into names", () => {
  assert.deepEqual(
    parseOwnerActionWaitingOn("Failing checks: Hosted CI - required gate, Laravel suite - shard 5 of 6"),
    { label: "Failing checks", failing: ["Hosted CI - required gate", "Laravel suite - shard 5 of 6"] },
  );
  assert.deepEqual(
    parseOwnerActionWaitingOn("Draft pull request — waiting on the author to mark it ready for review"),
    { label: "Draft pull request — waiting on the author to mark it ready for review", failing: [] },
  );
});

// A miniature of the real pilot payload (same keys, same shapes) as
// served by GET /customer/live-center/board.
const pilotBoard = {
  repo: "saiidz/upcomingsounds-private",
  generatedAt: "2026-11-10T03:45:14.266Z",
  queue: [
    { number: 101, title: "Drafty work", author: "saiidz", draft: true, mergeableState: "blocked", baseRef: "master" },
    { number: 102, title: "Failing work", author: "saiidz", draft: false, mergeableState: "blocked", baseRef: "master" },
    { number: 103, title: "Checking work", author: "octocat", draft: false, mergeableState: "unstable", baseRef: "master" },
    { number: 104, title: "Ready work", author: "octocat", draft: false, mergeableState: "clean", baseRef: "master" },
    { number: 105, title: "Passed but draft", author: "saiidz", draft: true, mergeableState: "blocked", baseRef: "master" },
  ],
  checks: {
    "101": { total: 4, passed: 1, failed: 0, pending: 3, failing: [] },
    "102": {
      total: 25,
      passed: 13,
      failed: 3,
      pending: 9,
      failing: ["Hosted CI - required gate", "Laravel suite - shard 5 of 6", "Fixture-only browser matrix"],
    },
    "103": { total: 10, passed: 6, failed: 0, pending: 4, failing: [] },
    "104": { total: 8, passed: 8, failed: 0, pending: 0, failing: [] },
    "105": { total: 8, passed: 8, failed: 0, pending: 0, failing: [] },
  },
  activity: [
    {
      runId: 9001,
      workflowName: "Hosted CI Required Checks",
      status: "in_progress",
      conclusion: null,
      jobs: [
        { name: "Validation selection", status: "queued", conclusion: null, runnerName: "" },
        { name: "Repository policy", status: "completed", conclusion: "success", runnerName: "UCS-ORACLE-CI-3" },
      ],
    },
    { runId: 9002, workflowName: "Deploy", status: "completed", conclusion: "failure", jobs: [] },
  ],
  ownerActions: [
    { type: "blocked", pr: 101, waitingOn: "Draft pull request — waiting on the author to mark it ready for review" },
    { type: "blocked", pr: 105, waitingOn: "Draft pull request — waiting on the author to mark it ready for review" },
    {
      type: "blocked",
      pr: 102,
      waitingOn: "Failing checks: Hosted CI - required gate, Laravel suite - shard 5 of 6, Fixture-only browser matrix",
    },
    { type: "blocked", pr: 102, waitingOn: "Merge conflicts with the base branch — waiting on the author to resolve them" },
  ],
  batches: {
    repo: "saiidz/upcomingsounds-private",
    baseRef: "master",
    batchSize: 3,
    size: 0,
    prNumbers: [],
    stoppedReason: "unknown",
    blockedBy: 101,
  },
};

test("normalizeLiveCenterBoard joins the pilot payload into PRs with stages and stats", () => {
  const view = normalizeLiveCenterBoard(pilotBoard);
  assert.equal(view.repoLabel, "saiidz/upcomingsounds-private");
  assert.equal(view.generatedAt, "2026-11-10T03:45:14.266Z");
  assert.deepEqual(view.stats, {
    openPrs: 5,
    drafts: 2,
    failingPrs: 1,
    checkingPrs: 2,
    readyPrs: 1,
    inQueuePrs: 1,
    waitingOnOwner: 4,
    waitingOnYou: 3,
  });
  assert.deepEqual(
    view.pullRequests.map((pr) => [pr.number, pr.stage, pr.needsOwner]),
    [
      [101, "checking", true],
      [102, "failing", true],
      [103, "checking", false],
      [104, "ready", false],
      [105, "queue", true],
    ],
  );
  const failing = view.pullRequests[1];
  assert.equal(failing.total, 25);
  assert.equal(failing.passed, 13);
  assert.equal(failing.failed, 3);
  assert.equal(failing.pending, 9);
  assert.deepEqual(failing.failing, [
    "Hosted CI - required gate",
    "Laravel suite - shard 5 of 6",
    "Fixture-only browser matrix",
  ]);
  assert.deepEqual(view.queue[0], {
    number: 101,
    title: "Drafty work",
    position: 1,
    state: "blocked",
    author: "saiidz",
    draft: true,
    stage: "checking",
    baseRef: "master",
    headRef: "",
  });
});

test("normalizeLiveCenterBoard groups owner actions and names the PR on every row", () => {
  const view = normalizeLiveCenterBoard(pilotBoard);
  assert.deepEqual(
    view.ownerActions.map((action) => action.label),
    ["#101 Drafty work", "#105 Passed but draft", "#102 Failing work", "#102 Failing work"],
  );
  assert.deepEqual(
    view.ownerActionGroups.map((group) => [group.label, group.items.map((item) => item.number)]),
    [
      ["Draft pull request — waiting on the author to mark it ready for review", [101, 105]],
      ["Failing checks", [102]],
      ["Merge conflicts with the base branch — waiting on the author to resolve them", [102]],
    ],
  );
  assert.deepEqual(view.ownerActionGroups[1].items[0].failing, [
    "Hosted CI - required gate",
    "Laravel suite - shard 5 of 6",
    "Fixture-only browser matrix",
  ]);
  assert.equal(view.ownerActionGroups[1].items[0].title, "Failing work");
});

test("normalizeLiveCenterBoard flattens activity runs into job rows with runner names", () => {
  const view = normalizeLiveCenterBoard(pilotBoard);
  assert.deepEqual(view.activity, [
    {
      runId: 9001,
      workflowName: "Hosted CI Required Checks",
      name: "Validation selection",
      runnerName: "",
      status: "Queued",
    },
    {
      runId: 9001,
      workflowName: "Hosted CI Required Checks",
      name: "Repository policy",
      runnerName: "UCS-ORACLE-CI-3",
      status: "Passed",
    },
    { runId: 9002, workflowName: "Deploy", name: "Deploy", runnerName: "", status: "Failed" },
  ]);});

test("normalizeLiveCenterBoard reads a blocked batch planner state", () => {
  const view = normalizeLiveCenterBoard(pilotBoard);
  assert.deepEqual(view.batch, {
    proposed: false,
    size: 0,
    batchSize: 3,
    baseRef: "master",
    members: [],
    blockedBy: { number: 101, title: "Drafty work" },
    stoppedReason: "unknown",
    scheduling: null,
    proposals: [],
  });
});

test("normalizeLiveCenterBoard reads a proposed batch with member titles", () => {
  const view = normalizeLiveCenterBoard({
    ...pilotBoard,
    batches: { baseRef: "master", batchSize: 3, size: 2, prNumbers: [103, 104], blockedBy: null, stoppedReason: "" },
  });
  assert.equal(view.batch.proposed, true);
  assert.equal(view.batch.size, 2);
  assert.deepEqual(view.batch.members, [
    { number: 103, title: "Checking work" },
    { number: 104, title: "Ready work" },
  ]);
  assert.equal(view.batch.blockedBy, null);
});

test("groupPullRequestsByStage buckets PRs in pipeline order", () => {
  const view = normalizeLiveCenterBoard(pilotBoard);
  assert.deepEqual(
    groupPullRequestsByStage(view.pullRequests).map((group) => [group.label, group.pullRequests.map((pr) => pr.number)]),
    [
      ["In queue", [105]],
      ["Checking", [101, 103]],
      ["Failing", [102]],
      ["Ready", [104]],
    ],
  );
});

test("filterLiveCenterPullRequests applies quick filters and search together", () => {
  const view = normalizeLiveCenterBoard(pilotBoard);
  const numbers = (list: typeof view.pullRequests) => list.map((pr) => pr.number);
  assert.deepEqual(numbers(filterLiveCenterPullRequests(view.pullRequests, "", "all")), [101, 102, 103, 104, 105]);
  assert.deepEqual(numbers(filterLiveCenterPullRequests(view.pullRequests, "", "failing")), [102]);
  assert.deepEqual(numbers(filterLiveCenterPullRequests(view.pullRequests, "", "drafts")), [101, 105]);
  assert.deepEqual(numbers(filterLiveCenterPullRequests(view.pullRequests, "", "waiting")), [101, 102, 105]);
  assert.deepEqual(numbers(filterLiveCenterPullRequests(view.pullRequests, "ready", "all")), [104]);
  assert.deepEqual(numbers(filterLiveCenterPullRequests(view.pullRequests, "#102", "all")), [102]);
  assert.deepEqual(numbers(filterLiveCenterPullRequests(view.pullRequests, "octocat", "all")), [103, 104]);
  assert.deepEqual(numbers(filterLiveCenterPullRequests(view.pullRequests, "work", "drafts")), [101]);
});

test("normalizeLiveCenterBoard degrades a missing or empty board to empty sections", () => {
  const empty = {
    repoLabel: "",
    generatedAt: "",
    stale: false,
    dataStale: false,
    defaultBranch: "",
    stats: {
      openPrs: 0, drafts: 0, failingPrs: 0, checkingPrs: 0, readyPrs: 0,
      inQueuePrs: 0, waitingOnOwner: 0, waitingOnYou: 0,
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
    automation: { state: "unknown", rulesVersion: "", lastEvaluatedAt: null, reposPaused: false },
    pagination: { total: 0, page: 1, perPage: 25, pages: 1 },
    batch: { proposed: false, size: 0, batchSize: 0, baseRef: "", members: [], blockedBy: null, stoppedReason: "", scheduling: null, proposals: [] },
    bisection: { reported: false, verdict: "", parentBatchId: "", bisectDepth: null, bisectChildren: [], culpritPr: null, failedChecks: [], dissolveReason: "", culprits: [] },
    rules: null,
    summary: { paused: false, frozen: false, frozenUntil: "", nextFreezeAt: "" },
  };
  assert.deepEqual(normalizeLiveCenterBoard(null), empty);
  assert.deepEqual(normalizeLiveCenterBoard({}), empty);
  assert.deepEqual(normalizeLiveCenterBoard("nope"), empty);
});

test("the Live Center is linked from the account menu and the account dashboard", () => {
  const menu = readFileSync("app/components/SiteHeader.tsx", "utf8");
  const menuLink = menu.indexOf('href="/account/live-center/"');
  const apiAccount = menu.indexOf("API account");
  assert.ok(menuLink >= 0 && apiAccount >= 0 && menuLink > apiAccount, "the one header menu links Live Center after API account");
  assert.ok(menu.includes(">Live Center<"), "the menu label is plain Live Center");
  const dashboard = readFileSync("app/(english)/account/api-keys/page.tsx", "utf8");
  assert.ok(dashboard.includes('href="/account/live-center/"'), "the account dashboard links to the Live Center");
});

// A miniature of the payload v2 the pilot now serves: server stages
// from the corrected Ready definition, per-check detail, review and
// gate state, history, and the pagination block.
const pilotBoardV2 = {
  repo: "saiidz/upcomingsounds-private",
  generatedAt: "2026-11-11T05:00:00.000Z",
  queue: [
    {
      number: 201, title: "Gate missing work", author: "saiidz", draft: false,
      mergeable: true, mergeableState: "clean", headSha: "abc1234567", headRef: "feat/gate",
      baseRef: "master", createdAt: "2026-11-11T01:00:00Z", updatedAt: "2026-11-11T04:00:00Z",
      labels: ["ci"], comments: 3, requestedReviewers: [],
      review: { state: "none", approvals: [], changesRequestedBy: [], requestedReviewers: [] },
      gate: { state: "missing", checks: ["Hosted CI - required gate"] },
      stage: "queue",
    },
    {
      number: 202, title: "Stack child work", author: "octocat", draft: false,
      mergeable: true, mergeableState: "clean", headSha: "def7654321", headRef: "feat/child",
      baseRef: "feat/gate", createdAt: "2026-11-11T02:00:00Z", updatedAt: "2026-11-11T04:30:00Z",
      labels: [], comments: 0, requestedReviewers: ["amy"],
      review: { state: "review_required", approvals: [], changesRequestedBy: [], requestedReviewers: ["amy"] },
      gate: { state: "passed", checks: ["Hosted CI - required gate"] },
      stage: "queue",
    },
    {
      number: 203, title: "Ready work", author: "octocat", draft: false,
      mergeable: true, mergeableState: "clean", headSha: "9998887776", headRef: "feat/ready",
      baseRef: "master", createdAt: "2026-11-11T03:00:00Z", updatedAt: "2026-11-11T04:45:00Z",
      labels: [], comments: 1, requestedReviewers: [],
      review: { state: "approved", approvals: ["amy"], changesRequestedBy: [], requestedReviewers: [] },
      gate: { state: "passed", checks: ["Hosted CI - required gate"] },
      stage: "ready",
    },
  ],
  checks: {
    "201": { total: 2, passed: 2, failed: 0, pending: 0, failing: [] },
    "202": { total: 2, passed: 2, failed: 0, pending: 0, failing: [] },
    "203": { total: 2, passed: 2, failed: 0, pending: 0, failing: [] },
  },
  checkDetails: {
    "201": {
      runs: [
        { name: "Hosted CI - required gate", kind: "check", status: "completed", conclusion: "success", required: true, durationMs: 240000, startedAt: "2026-11-11T03:00:00Z", completedAt: "2026-11-11T03:04:00Z" },
        { name: "docs", kind: "check", status: "completed", conclusion: "success", required: false, durationMs: 30000, startedAt: "2026-11-11T03:00:00Z", completedAt: "2026-11-11T03:00:30Z" },
      ],
    },
    "202": { runs: [] },
    "203": { runs: [] },
  },
  activity: [
    {
      runId: 7001, workflowName: "Hosted CI", status: "in_progress", conclusion: null,
      headSha: "abc1234567", headBranch: "feat/gate", event: "pull_request",
      createdAt: "2026-11-11T04:50:00Z", updatedAt: "2026-11-11T04:55:00Z",
      pullRequestNumbers: [201],
      jobs: [
        { id: 1, name: "shard 1", status: "in_progress", conclusion: null, runnerName: "UCS-WIN-3", labels: ["self-hosted"], startedAt: "2026-11-11T04:51:00Z", completedAt: null },
        { id: 2, name: "shard 2", status: "queued", conclusion: null, runnerName: null, labels: [], startedAt: null, completedAt: null },
      ],
    },
  ],
  ownerActions: [],
  batches: { repo: "saiidz/upcomingsounds-private", baseRef: "master", batchSize: 3, size: 0, prNumbers: [], stoppedReason: "blocked", blockedBy: 201 },
  history: {
    merged: [{ pr: 190, title: "Landed earlier", at: "2026-11-10T20:00:00Z", queueTimeMs: 5400000 }],
    removed: [{ pr: 188, title: "Abandoned spike", at: "2026-11-10T18:00:00Z", reason: "Pull request was closed without merging" }],
    daily: [
      { day: "2026-11-10", entered: 4, merged: 2, removed: 1, mergedRatePct: 50, queueTimeMedianMs: 5400000, openPrs: 100, failingPrs: 45, checksPassed: 900, checksFailed: 120, checksPending: 40, runtimeMedianMs: 210000 },
    ],
    period: { days: 14, entered: 30, merged: 12, removed: 3 },
  },
  pagination: { total: 3, page: 1, perPage: 25, pages: 1 },
};

test("normalizeLiveCenterBoard trusts the server stage over the local derivation", () => {
  const view = normalizeLiveCenterBoard(pilotBoardV2);
  // PR 201's checks all pass locally — the old derivation would call
  // it ready — but the server stage says queue (gate never reported).
  assert.deepEqual(view.pullRequests.map((pr) => pr.stage), ["queue", "queue", "ready"]);
  assert.equal(view.defaultBranch, "master");
  assert.equal(view.pullRequests[1].isStackChild, true);
  assert.equal(view.pullRequests[0].isStackChild, false);
  assert.equal(view.stats.readyPrs, 1);
  assert.equal(view.stats.inQueuePrs, 2);
  assert.deepEqual(view.pagination, { total: 3, page: 1, perPage: 25, pages: 1 });
});

test("normalizeLiveCenterBoard carries check detail, review, and gate state per PR", () => {
  const view = normalizeLiveCenterBoard(pilotBoardV2);
  const pr = view.pullRequests[0];
  assert.equal(pr.checkRuns.length, 2);
  assert.equal(pr.checkRuns[0].required, true);
  assert.equal(pr.checkRuns[0].durationMs, 240000);
  assert.equal(pr.gate.state, "missing");
  assert.deepEqual(pr.gate.checks, ["Hosted CI - required gate"]);
  assert.equal(view.pullRequests[2].review.state, "approved");
  assert.deepEqual(view.pullRequests[2].review.approvals, ["amy"]);
  assert.equal(view.pullRequests[1].review.state, "review_required");
  assert.equal(pr.headRef, "feat/gate");
  assert.deepEqual(pr.labels, ["ci"]);
  assert.equal(pr.comments, 3);
});

test("normalizeLiveCenterBoard builds runs, the runner view, and the history", () => {
  const view = normalizeLiveCenterBoard(pilotBoardV2);
  assert.equal(view.runs.length, 1);
  assert.equal(view.runs[0].headBranch, "feat/gate");
  assert.deepEqual(view.runs[0].pullRequestNumbers, [201]);
  assert.equal(view.runners.busyCount, 1);
  assert.equal(view.runners.busy[0].name, "UCS-WIN-3");
  assert.equal(view.runners.waitingCount, 1);
  assert.equal(view.history.merged[0].number, 190);
  assert.equal(view.history.merged[0].queueTimeMs, 5400000);
  assert.equal(view.history.removed[0].reason, "Pull request was closed without merging");
  assert.equal(view.history.daily[0].mergedRatePct, 50);
  assert.deepEqual(view.history.period, { days: 14, entered: 30, merged: 12, removed: 3 });
});

test("deriveRunnerView counts only what the run data proves", () => {
  const view = normalizeLiveCenterBoard(pilotBoardV2);
  const runners = deriveRunnerView(view.runs);
  assert.equal(runners.runningUnassigned, 0);
  assert.deepEqual(runners.queuedJobs.map((job) => job.name), ["shard 2"]);
});

test("inbox groups name the draft, review, and gate waits in plain words", () => {
  const view = normalizeLiveCenterBoard(pilotBoardV2);
  assert.deepEqual(view.inboxGroups.map((group) => group.key), ["review", "gate"]);
  const gate = view.inboxGroups.find((group) => group.key === "gate");
  assert.ok(gate);
  assert.match(gate.items[0].blocker, /Hosted CI - required gate/);
  assert.match(gate.description, /never counted as ready/);

  const withDeployment = normalizeLiveCenterBoard({
    ...pilotBoardV2,
    ownerActions: [
      { type: "deployment_approval", pr: null, runId: 4242, waitingOn: "Deployment to production is waiting for approval" },
    ],
  });
  const deployment = withDeployment.inboxGroups.find((group) => group.key === "deployment");
  assert.ok(deployment);
  assert.equal(deployment.items[0].runId, 4242);
  assert.match(deployment.items[0].blocker, /waiting for approval/);
});

test("inboxItems is the Inbox total: every item in every group", () => {
  const view = normalizeLiveCenterBoard(pilotBoardV2);
  // pilotBoardV2 waits on a person twice: PR 202 waits for its review
  // and PR 201 waits for its required gate — two groups, one item each.
  assert.equal(view.inboxItems, 2);
  assert.equal(
    view.inboxItems,
    view.inboxGroups.reduce((sum, group) => sum + group.items.length, 0),
  );

  // A deployment approval is a third waiting item, in its own group.
  const withDeployment = normalizeLiveCenterBoard({
    ...pilotBoardV2,
    ownerActions: [
      { type: "deployment_approval", pr: null, runId: 4242, waitingOn: "Deployment to production is waiting for approval" },
    ],
  });
  assert.equal(withDeployment.inboxItems, 3);
});

test("state labels and formatters speak plainly", () => {
  assert.equal(reviewStateLabel("approved"), "Approved");
  assert.equal(reviewStateLabel("review_required"), "Review requested");
  assert.equal(gateStateLabel("missing"), "Required gate has not reported yet");
  assert.equal(gateStateLabel("unknown"), "Required gate not reported");
  const now = new Date("2026-11-11T05:00:00Z");
  assert.equal(formatRelativeTime("2026-11-11T04:59:30Z", now), "just now");
  assert.equal(formatRelativeTime("2026-11-11T02:00:00Z", now), "3h ago");
  assert.equal(formatRelativeTime("2026-11-09T05:00:00Z", now), "2d ago");
  assert.equal(formatRelativeTime("not-a-date", now), "");
  assert.equal(formatDurationMs(45000), "45s");
  assert.equal(formatDurationMs(200000), "3m 20s");
  assert.equal(formatDurationMs(5400000), "1h 30m");
  assert.equal(formatDurationMs(null), "—");
});

test("paginateList slices GitHub-style pages and clamps the page", () => {
  const items = Array.from({ length: 60 }, (_, i) => i + 1);
  const page2 = paginateList(items, 2);
  assert.equal(page2.items.length, 25);
  assert.equal(page2.items[0], 26);
  assert.deepEqual(
    { page: page2.page, pages: page2.pages, total: page2.total },
    { page: 2, pages: 3, total: 60 },
  );
  const clamped = paginateList(items, 99);
  assert.equal(clamped.page, 3);
  assert.equal(clamped.items.length, 10);
});

test("the minutes seam is honestly unconfigured until the runners service answers", () => {
  const empty = normalizeLiveCenterMinutes({ configured: false });
  assert.equal(empty.configured, false);
  assert.deepEqual(empty.balances, []);
  assert.equal(empty.cache, null);
  assert.equal(empty.lanes, null);
  assert.equal(empty.buyPath, "/account/runner-minutes-checkout/");
  assert.equal(normalizeLiveCenterMinutes(null).configured, false);
  assert.equal(normalizeLiveCenterMinutes({}).configured, false);

  const live = normalizeLiveCenterMinutes({
    configured: true,
    balances: [
      { kind: "standard", label: "Standard minutes", minutesLeft: 812, packMinutes: 1000, rateText: "Draws at 1×", lowBalance: false, note: "" },
    ],
    cache: { gbStored: 4.2, monthCostText: "$0.10", note: "Cache is kept for 7 days." },
    lanes: { windowLabel: "Last 24 hours", spotMinutes: 300, onDemandMinutes: 40, creditsDrawn: 12 },
    byRepository: [{ repo: "saiidz/solvelang", minutes: 340, jobs: 51 }],
    recentJobs: [
      { name: "tests", repo: "saiidz/solvelang", machine: "Windows · 4 vCPU", lane: "spot", durationText: "6m 10s", creditsDrawn: 6 },
    ],
    recommendation: { text: "Your standard balance covers about 3 days at this pace.", actionLabel: "Buy a pack" },
  });
  assert.equal(live.configured, true);
  assert.equal(live.balances[0].minutesLeft, 812);
  assert.equal(live.cache?.gbStored, 4.2);
  assert.equal(live.lanes?.spotMinutes, 300);
  assert.equal(live.byRepository[0].jobs, 51);
  assert.equal(live.recentJobs[0].lane, "spot");
  assert.equal(live.recommendation?.actionLabel, "Buy a pack");
});

test("normalizeLiveCenterMinutes maps the owner's per-tenant breakdown with labels and paused flags", () => {
  const view = normalizeLiveCenterMinutes({
    configured: true,
    tenants: [
      {
        tenantId: "acct_owner",
        label: "Owner account",
        paused: true,
        balances: [
          { kind: "standard", label: "Standard minutes", minutesLeft: 0, packMinutes: 5000, rateText: "1 credit per minute", lowBalance: true, note: "" },
        ],
        cache: { gbStored: 0, monthCostText: "Included", note: "" },
      },
      { tenantId: "acct_proof", paused: false, balances: [] },
    ],
  });
  assert.equal(view.tenants.length, 2);
  assert.equal(view.tenants[0].tenantId, "acct_owner");
  assert.equal(view.tenants[0].label, "Owner account");
  assert.equal(view.tenants[0].paused, true);
  assert.equal(view.tenants[0].balances[0].minutesLeft, 0);
  assert.equal(view.tenants[0].cache?.gbStored, 0);
  // An unlabelled tenant falls back to its id, never to another label.
  assert.equal(view.tenants[1].label, "acct_proof");
  assert.equal(view.tenants[1].paused, false);
  // A combined (non-owner) payload carries no tenant sections.
  assert.deepEqual(normalizeLiveCenterMinutes({ configured: true, balances: [] }).tenants, []);
  assert.deepEqual(normalizeLiveCenterMinutes({ configured: false }).tenants, []);
});

test("minutes allotment derives used share from the real pack balance", () => {
  const view = normalizeLiveCenterMinutes({
    configured: true,
    balances: [
      { kind: "standard", label: "Standard", minutesLeft: 812, packMinutes: 1000, rateText: "$0.004 per minute" },
      { kind: "trial", label: "Trial", minutesLeft: null, packMinutes: null, rateText: "" },
    ],
  });
  assert.deepEqual(minutesAllotment(view.balances[0]), {
    usedMinutes: 188,
    packMinutes: 1000,
    minutesLeft: 812,
    usedPercent: 18.8,
  });
  // No pack figure reported: no bar, never an invented allotment.
  assert.equal(minutesAllotment(view.balances[1]), null);
});

test("minutes projection prices real usage and refuses to invent a rate", () => {
  const view = normalizeLiveCenterMinutes({
    configured: true,
    balances: [
      { kind: "standard", label: "Standard", minutesLeft: 3400, packMinutes: 5000, rateText: "$0.004 per minute" },
    ],
    lanes: { windowLabel: "Last 7 days", spotMinutes: 2100, onDemandMinutes: 280, creditsDrawn: 2380 },
    dailyUsage: [{ day: "2026-12-22", minutes: 340 }],
  });
  assert.equal(minutesWindowDays(view), 7);
  assert.deepEqual(view.dailyUsage, [{ day: "2026-12-22", minutes: 340 }]);
  const projection = minutesProjection(view);
  assert.ok(projection);
  assert.equal(projection.windowMinutes, 2380);
  assert.equal(projection.dailyMinutes, 340);
  assert.equal(projection.projected30DayMinutes, 10200);
  assert.equal(projection.projected30DayCostDollars, 40.8);
  assert.equal(projection.balanceDaysLeft, 10);

  // No rate reported: minutes project, cost stays null.
  const unpriced = normalizeLiveCenterMinutes({
    configured: true,
    balances: [{ kind: "standard", label: "Standard", minutesLeft: 100, packMinutes: 1000, rateText: "Draws at 1x" }],
    lanes: { windowLabel: "Last 24 hours", windowDays: 1, spotMinutes: 50, onDemandMinutes: 0 },
  });
  const unpricedProjection = minutesProjection(unpriced);
  assert.ok(unpricedProjection);
  assert.equal(unpricedProjection.projected30DayMinutes, 1500);
  assert.equal(unpricedProjection.projected30DayCostDollars, null);

  // Unknown window length: no projection at all.
  const unknownWindow = normalizeLiveCenterMinutes({
    configured: true,
    balances: [],
    lanes: { windowLabel: "Recent usage", spotMinutes: 50, onDemandMinutes: 0 },
  });
  assert.equal(minutesProjection(unknownWindow), null);
});

test("the board page proves the session before fetching anything and handles the not-connected state", () => {
  const board = readFileSync("app/account/live-center/LiveCenterBoard.tsx", "utf8");
  const accountCheck = board.indexOf('"/customer/account"');
  const bindingsFetch = board.indexOf('"/customer/github/bindings"');
  assert.ok(accountCheck >= 0 && bindingsFetch > accountCheck, "check the signed-in account before fetching repositories");
  assert.ok(board.includes("mgovBoardPath("), "the board is the tenant-scoped Merge Governance board");
  assert.equal(board.includes('"/customer/live-center/board"'), false, "the pilot board endpoint is no longer read");
  assert.ok(board.includes("Connect GitHub above and press Enable"), "the not-connected state is friendly");
  assert.ok(board.includes("Merge Governance is being switched on"), "the 503 board state is friendly");
  assert.ok(board.includes('"/customer/live-center/minutes"'), "the minutes seam is fetched");
  for (const heading of ["Queue dashboard", "Statistics", "Queue settings (1-click)", "Priorities & scopes", "Protections & freezes", "Activity log", "Conflict resolution", "Pull requests", "Checks", "Runners", "Inbox", "Seats & billing", "Minutes"]) {
    assert.ok(board.includes(heading), `tab rendered: ${heading}`);
  }
});

test("normalizeLiveCenterBoard maps an available fleet payload", () => {
  const view = normalizeLiveCenterBoard({
    fleet: {
      available: true, total: 4, online: 3, busy: 2,
      runners: [
        { name: "ORACLE-1", status: "online", busy: true },
        { name: "MAC-1", status: "online", busy: false },
        { name: "WIN-9", status: "online", busy: true },
        { name: "OLD-1", status: "offline", busy: false },
      ],
    },
    runs: [
      {
        workflowName: "Hosted CI",
        status: "in_progress",
        jobs: [
          { name: "shard 1", status: "in_progress", runnerName: "ORACLE-1", startedAt: "2026-09-27T11:15:00Z" },
          { name: "shard 2", status: "queued", runnerName: "", startedAt: "" },
        ],
      },
    ],
  });
  assert.equal(view.fleet.available, true);
  assert.equal(view.fleet.total, 4);
  assert.equal(view.fleet.online, 3);
  // The working count is job-proven (one in-progress job names a
  // runner), never the payload's busy-flag count of 2.
  assert.equal(view.fleet.busy, 1);
  assert.deepEqual(view.fleet.runners.map((r) => r.name), ["ORACLE-1", "MAC-1", "WIN-9", "OLD-1"]);
  const byName = new Map(view.fleet.runners.map((r) => [r.name, r]));
  // A job names ORACLE-1: working, with the job and its start time.
  assert.equal(byName.get("ORACLE-1")?.working, true);
  assert.equal(byName.get("ORACLE-1")?.jobName, "shard 1");
  assert.equal(byName.get("ORACLE-1")?.startedAt, "2026-09-27T11:15:00Z");
  // WIN-9 is flagged busy by GitHub but holds no job: not working.
  assert.equal(byName.get("WIN-9")?.working, false);
  assert.equal(byName.get("MAC-1")?.working, false);
  assert.equal(byName.get("OLD-1")?.working, false);
});

test("normalizeLiveCenterBoard keeps the fleet unavailable without the block", () => {
  for (const raw of [null, {}, { fleet: { available: false } }, { fleet: "nope" }]) {
    const view = normalizeLiveCenterBoard(raw);
    assert.deepEqual(view.fleet, { available: false, total: null, online: 0, busy: 0, runners: [] });
  }
});

test("liveCenterTabFromHash resolves the Minutes deep link and every tab id", () => {
  assert.equal(liveCenterTabFromHash("#minutes"), "minutes");
  assert.equal(liveCenterTabFromHash("#overview"), "overview");
  assert.equal(liveCenterTabFromHash("#prs"), "prs");
  assert.equal(liveCenterTabFromHash("#queue"), "queue");
  assert.equal(liveCenterTabFromHash("#inbox"), "inbox");
  assert.equal(liveCenterTabFromHash("#seats"), "seats");
  assert.equal(liveCenterTabFromHash("minutes"), "minutes");
});

test("liveCenterTabFromHash falls back to overview for absent or unknown hashes", () => {
  assert.equal(liveCenterTabFromHash(""), "overview");
  assert.equal(liveCenterTabFromHash("#"), "overview");
  assert.equal(liveCenterTabFromHash("#bogus"), "overview");
  assert.equal(liveCenterTabFromHash("#sign-in-security"), "overview");
  assert.equal(liveCenterTabFromHash(null), "overview");
  assert.equal(liveCenterTabFromHash(undefined), "overview");
});

test("the sidebar Runner minutes entry deep-links to the Minutes view", () => {
  const sidebar = readFileSync("app/components/AccountSidebar.tsx", "utf8");
  const entry = sidebar.indexOf('id: "runner-minutes"');
  assert.ok(entry >= 0, "the runner-minutes entry exists");
  const block = sidebar.slice(entry, entry + 300);
  assert.ok(
    block.includes('href: "/account/live-center/#minutes"'),
    "the Runner minutes entry href is /account/live-center/#minutes",
  );
});

test("the board resolves its tab from the URL hash on mount and on hashchange", () => {
  const board = readFileSync("app/account/live-center/LiveCenterBoard.tsx", "utf8");
  assert.ok(board.includes("liveCenterTabFromHash"), "the board uses the core hash resolver");
  assert.ok(
    board.includes("liveCenterTabFromHash(window.location.hash)"),
    "the board resolves the tab from window.location.hash",
  );
  assert.ok(board.includes('addEventListener("hashchange"'), "the board listens for hashchange");
  assert.ok(board.includes('removeEventListener("hashchange"'), "the board removes the hashchange listener");
});

test("boardDataStale (Item 5): proxy stale flag wins; old generatedAt is stale; fresh is not", () => {
  const now = new Date("2026-11-28T19:50:00.000Z");
  assert.equal(boardDataStale({ stale: true, generatedAt: "2026-11-28T19:49:30.000Z" }, now), true);
  assert.equal(boardDataStale({ generatedAt: "2026-11-28T14:42:00.000Z" }, now), true);
  assert.equal(boardDataStale({ generatedAt: "2026-11-28T19:49:30.000Z" }, now), false);
  assert.equal(boardDataStale({}, now), false);
});

test("normalizeLiveCenterBoard (Item 5): carries stale flag and computes dataStale", () => {
  const view = normalizeLiveCenterBoard({ stale: true, generatedAt: "2026-11-10T03:45:14.266Z", queue: [] });
  assert.equal(view.stale, true);
  assert.equal(view.dataStale, true);
});

test("formatDataAsOf (Item 5): renders an absolute stamp, empty for garbage", () => {
  assert.match(formatDataAsOf("2026-11-28T19:42:07.000Z"), /Nov 28, 2026/);
  assert.equal(formatDataAsOf("not-a-date"), "");
});

test("sevenDaySummary sums only the last seven recorded days, medians stay medians", async () => {
  const { sevenDaySummary } = await import("./live-center");
  const day = (n: number) => ({
    day: `2026-12-${String(n).padStart(2, "0")}`,
    entered: n, merged: 1, removed: 0, mergedRatePct: null,
    queueTimeMedianMs: n * 1000, openPrs: null, failingPrs: null,
    checksPassed: 10, checksFailed: 1, checksPending: null, runtimeMedianMs: 500,
  });
  const summary = sevenDaySummary({
    merged: [], removed: [],
    daily: [1, 2, 3, 4, 5, 6, 7, 8].map(day),
    period: { days: 14, entered: 36, merged: 8, removed: 0 },
  });
  assert.equal(summary.days.length, 7);
  assert.equal(summary.entered, 35);
  assert.equal(summary.merged, 7);
  assert.equal(summary.queueTimeMedianMs, 5000);
  assert.equal(summary.checksPassed, 70);
  assert.equal(summary.checksPending, null, "unreported check field stays null, never 0");
  const empty = sevenDaySummary({ merged: [], removed: [], daily: [], period: { days: 0, entered: 0, merged: 0, removed: 0 } });
  assert.equal(empty.queueTimeMedianMs, null);
  assert.equal(empty.checksPassed, null);
});

test("queueBadgeFor maps real stage/batch state to approved badges", async () => {
  const { queueBadgeFor } = await import("./live-center");
  const batch = { proposed: true, members: [{ number: 7, title: "x" }] };
  assert.equal(queueBadgeFor({ number: 7, stage: "checking" }, batch), "TESTING");
  assert.equal(queueBadgeFor({ number: 7, stage: "failing" }, batch), "TESTING");
  assert.equal(queueBadgeFor({ number: 7, stage: "ready" }, batch), "NEXT BATCH");
  assert.equal(queueBadgeFor({ number: 8, stage: "ready" }, batch), "QUEUED");
  assert.equal(queueBadgeFor({ number: 7, stage: "queue" }, { proposed: false, members: [] }), "QUEUED");
});

test("liveCenterTabFromHash resolves approved sidebar names and legacy ids", () => {
  assert.equal(liveCenterTabFromHash("#queue-dashboard"), "overview");
  assert.equal(liveCenterTabFromHash("#statistics"), "stats");
  assert.equal(liveCenterTabFromHash("#queue-settings"), "config");
  assert.equal(liveCenterTabFromHash("#priorities"), "priorities");
  assert.equal(liveCenterTabFromHash("#protections-freezes"), "protections");
  assert.equal(liveCenterTabFromHash("#activity-log"), "activity");
  assert.equal(liveCenterTabFromHash("#conflict-resolution"), "conflicts");
  assert.equal(liveCenterTabFromHash("#queue"), "queue");
  assert.equal(liveCenterTabFromHash("#config"), "config");
});

test("normalizeLiveCenterBoard carries proofComment and the Dec 22 rules fields", () => {
  const view = normalizeLiveCenterBoard({
    repo: "acme/alpha",
    queue: [
      {
        number: 7,
        title: "feat: x",
        proofComment: {
          text: "Proof: required gate passed; checks 3/3 passed; stage ready.",
          gateState: "passed",
          requiredChecks: ["gate"],
          checks: { passed: 3, total: 3, failed: 0, pending: 0 },
          headSha: "abc123",
          stage: "ready",
          generatedAt: "2026-12-22T20:00:00.000Z",
          source: "live-gate-evidence",
        },
      },
      { number: 8, title: "feat: y" },
    ],
    rules: {
      version: 4,
      inForce: {
        batchSize: 3,
        batchingPaused: true,
        scheduledFreezes: [
          { id: "f1", startsAt: "2026-12-25T00:00:00.000Z", endsAt: "2026-12-26T00:00:00.000Z", reason: "Holiday", scope: "repo" },
          { id: "", startsAt: "", endsAt: "", reason: "", scope: "" },
        ],
        protections: {
          requireGreenGate: true,
          requireReviewApproval: false,
          dismissStaleApprovals: true,
          blockForcePush: true,
          sources: { requireGreenGate: "branch-protection", requireReviewApproval: "rules" },
        },
        priorityLanes: [
          { name: "Hotfix", labels: ["hotfix"], scopePaths: [] },
          { name: "", labels: [], scopePaths: [] },
        ],
      },
    },
  });
  assert.equal(view.pullRequests[0].proofComment?.source, "live-gate-evidence");
  assert.equal(view.pullRequests[0].proofComment?.checks.passed, 3);
  assert.equal(view.pullRequests[1].proofComment, null);
  assert.equal(view.rules?.batchingPaused, true);
  assert.equal(view.rules?.scheduledFreezes.length, 1);
  assert.equal(view.rules?.scheduledFreezes[0].reason, "Holiday");
  assert.equal(view.rules?.protections?.sources.requireGreenGate, "branch-protection");
  assert.deepEqual(view.rules?.priorityLanes, [{ name: "Hotfix", labels: ["hotfix"], scopePaths: [] }]);
});

test("normalizeLiveCenterBoard defaults Dec 22 rules fields honestly when absent", () => {
  const view = normalizeLiveCenterBoard({
    repo: "acme/alpha",
    queue: [],
    rules: { version: 1, inForce: { batchSize: 2 } },
  });
  assert.equal(view.rules?.batchingPaused, false);
  assert.deepEqual(view.rules?.scheduledFreezes, []);
  assert.equal(view.rules?.protections, null);
  assert.deepEqual(view.rules?.priorityLanes, []);
  assert.equal(view.rules?.scheduling, null);
});

test("normalizeLiveCenterBoard feature-detects scheduling fields and proposals", () => {
  const view = normalizeLiveCenterBoard({
    repo: "acme/alpha",
    queue: [],
    rules: {
      version: 5,
      inForce: {
        batchSize: 3,
        schedulingMode: "parallel",
        parallelChecks: 4,
        batchWait: 0,
        speculative: true,
      },
    },
    batches: {
      prNumbers: [1, 2],
      size: 2,
      batchSize: 3,
      stoppedReason: "batch_size_reached",
      scheduling: {
        schedulingMode: "parallel",
        parallelChecks: 4,
        batchWait: 0,
        speculative: true,
        effectiveParallelChecks: 4,
      },
      proposals: [
        { prNumbers: [1, 2], size: 2, stoppedReason: "batch_size_reached", blockedBy: null, speculative: false },
        { prNumbers: [3], size: 1, stoppedReason: "queue_end", blockedBy: null, speculative: true },
      ],
    },
  });
  assert.deepEqual(view.rules?.scheduling, {
    schedulingMode: "parallel",
    parallelChecks: 4,
    batchWait: 0,
    speculative: true,
    effectiveParallelChecks: 4,
  });
  assert.equal(view.batch.scheduling?.effectiveParallelChecks, 4);
  assert.equal(view.batch.proposals.length, 2);
  assert.equal(view.batch.proposals[1].speculative, true);
  // Serial forces the effective cap to one even when more is stored.
  const serial = normalizeLiveCenterBoard({
    repo: "acme/alpha",
    queue: [],
    rules: {
      version: 5,
      inForce: { batchSize: 3, schedulingMode: "serial", parallelChecks: 8, batchWait: 5, speculative: false },
    },
  });
  assert.equal(serial.rules?.scheduling?.effectiveParallelChecks, 1);
  // Partial or malformed sets are not guessed: scheduling is null.
  for (const inForce of [
    { batchSize: 3, schedulingMode: "parallel" },
    { batchSize: 3, schedulingMode: "turbo", parallelChecks: 4, batchWait: 0, speculative: true },
    { batchSize: 3, schedulingMode: "parallel", parallelChecks: 99, batchWait: 0, speculative: true },
    { batchSize: 3, schedulingMode: "parallel", parallelChecks: 4, batchWait: 121, speculative: true },
    { batchSize: 3, schedulingMode: "parallel", parallelChecks: 4, batchWait: 0, speculative: "yes" },
  ]) {
    const bad = normalizeLiveCenterBoard({ repo: "acme/alpha", queue: [], rules: { version: 5, inForce } });
    assert.equal(bad.rules?.scheduling, null);
  }
});

test("normalizeLiveCenterBoard carries conflict strategy and bisection state", () => {
  const view = normalizeLiveCenterBoard({
    repo: "acme/alpha",
    queue: [
      {
        number: 9,
        title: "feat: x",
        mergeableState: "dirty",
        conflict: {
          prNumber: 9,
          admissionBlocker: true,
          strategy: "manual",
          autoResolution: false,
          filesKnown: true,
          overlappingFiles: 1,
          perFile: [
            { path: "src/a.js", strategy: "retry_after_eject", why: "no_overlap_with_batch" },
            { path: "src/b.js", strategy: "manual", why: "changed_by_both_sides" },
          ],
          reason: "merge_conflicts_with_base",
        },
      },
      {
        number: 3,
        title: "feat: culprit",
        mergeableState: "clean",
        mqEjectReason: "gate_red_culprit:pr=3:checks=gate,lint",
      },
      { number: 10, title: "feat: y", mergeableState: "dirty" },
    ],
    batches: {
      prNumbers: [9],
      batchSize: 3,
      verdict: "red_bisected",
      bisectDepth: 1,
      bisectChildren: ["child-a", "child-b"],
      failedChecks: ["gate"],
    },
    history: {
      merged: [],
      removed: [{ number: 4, title: "old", at: "2026-12-23T00:00:00.000Z", reason: "gate_red_culprit:pr=4:checks=gate" }],
      daily: [],
      period: { days: 1, entered: 0, merged: 0, removed: 1 },
    },
  });
  assert.equal(view.pullRequests[0].conflict?.filesKnown, true);
  assert.equal(view.pullRequests[0].conflict?.perFile[1].strategy, "manual");
  assert.equal(view.pullRequests[0].conflict?.autoResolution, false);
  assert.equal(view.pullRequests[2].conflict, null);
  assert.equal(view.bisection.reported, true);
  assert.equal(view.bisection.verdict, "red_bisected");
  assert.equal(view.bisection.bisectDepth, 1);
  assert.deepEqual(view.bisection.bisectChildren, ["child-a", "child-b"]);
  assert.deepEqual(view.bisection.culprits, [
    { pr: 3, checks: ["gate", "lint"] },
    { pr: 4, checks: ["gate"] },
  ]);
  const quiet = normalizeLiveCenterBoard({ repo: "acme/alpha", queue: [] });
  assert.equal(quiet.bisection.reported, false);
  assert.deepEqual(quiet.bisection.culprits, []);
});

test("scope lanes match by path prefix, fail-closed on unknown files", () => {
  const lanes = [
    { name: "frontend", labels: [], scopePaths: ["site/"] },
    { name: "backend", labels: [], scopePaths: ["services"] },
    { name: "critical", labels: ["p0"], scopePaths: [] },
  ];
  const view = normalizeLiveCenterBoard({
    repo: "acme/alpha",
    queue: [
      { number: 1, title: "a", labels: [], changedFiles: ["site/app.js", "site/b.js"] },
      { number: 2, title: "b", labels: [], changedFiles: ["services/api.js"] },
      { number: 3, title: "c", labels: ["p0"], changedFiles: ["site/app.js"] },
      { number: 4, title: "d", labels: [], changedFiles: null },
      { number: 5, title: "e", labels: [], changedFiles: ["site/app.js"], changedFilesTruncated: true },
      { number: 6, title: "f", labels: [], changedFiles: ["site/app.js", "docs/readme.md"] },
      { number: 7, title: "g", labels: [] },
    ],
    rules: { version: 6, inForce: { batchSize: 3, priorityLanes: lanes } },
    batches: { prNumbers: [1], batchSize: 3, stoppedReason: "scope_barrier", blockedBy: 2 },
  });
  assert.equal(view.batch.stoppedReason, "scope_barrier");
  assert.deepEqual(view.pullRequests[0].changedFiles, ["site/app.js", "site/b.js"]);
  assert.equal(view.pullRequests[3].changedFiles, null);
  assert.equal(view.pullRequests[6].changedFiles, null);
  assert.equal(laneForPr(view.pullRequests[0], lanes)?.lane.name, "frontend");
  assert.equal(laneForPr(view.pullRequests[0], lanes)?.via, "scope");
  assert.equal(laneForPr(view.pullRequests[1], lanes)?.lane.name, "backend");
  // Label lane is later in order, scope lane wins first for #3.
  assert.equal(laneForPr(view.pullRequests[2], lanes)?.lane.name, "frontend");
  assert.equal(laneForPr(view.pullRequests[3], lanes), null);
  assert.equal(laneForPr(view.pullRequests[4], lanes), null);
  assert.equal(laneForPr(view.pullRequests[5], lanes), null);
  assert.equal(prMatchesScope({ changedFiles: ["services"], changedFilesTruncated: false }, ["services"]), true);
  assert.equal(prMatchesScope({ changedFiles: ["servicesx/a.js"], changedFilesTruncated: false }, ["services"]), false);
  const state = scopeLaneState(view.pullRequests, lanes);
  assert.equal(state.hasScopeLanes, true);
  assert.equal(state.filesReported, 5);
  assert.equal(state.filesUnknown, 2);
  assert.equal(state.filesTruncated, 1);
  assert.deepEqual(state.byLane[0].prNumbers, [1, 3]);
  assert.deepEqual(state.unscoped, [4, 5, 6, 7]);
});
