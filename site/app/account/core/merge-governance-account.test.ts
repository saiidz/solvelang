import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  batchSizeRules,
  batchingPausedRules,
  newScheduledFreeze,
  parseLaneList,
  priorityLanesRules,
  protectionsRules,
  schedulingRules,
  scheduledFreezeRules,
  buildAcceptRequest,
  buildEnableRequest,
  buildInviteRequest,
  buildModeRequest,
  governanceState,
  initialRepository,
  mgovBoardPath,
  mgovDecisionsPath,
  decisionCategory,
  filterDecisions,
  formatSettingsValue,
  normalizeDecisions,
  settingsFieldLabel,
  repositoryPanelStartsExpanded,
  selectedRepo,
  pauseNowWindow,
  pauseRules,
  queueSections,
  resumeRules,
  seatCounts,
  seatSummaryView,
  splitRepoFullName,
} from "./merge-governance-account";
import type { LiveCenterBoardView } from "./live-center";
import { normalizeGitHubBindings } from "./github-auto-run";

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
  assert.deepEqual(buildEnableRequest({ fullName: "acme/alpha", installationId: 4242, governanceEnabled: false, paused: false }), {
    installationId: 4242,
    owner: "acme",
    repo: "alpha",
  });
  assert.equal(buildEnableRequest({ fullName: "acme/alpha", installationId: null, governanceEnabled: false, paused: false }), null);
  assert.equal(buildEnableRequest({ fullName: "acme/alpha", installationId: 0, governanceEnabled: false, paused: false }), null);
  assert.equal(buildEnableRequest({ fullName: "no-slash", installationId: 4242, governanceEnabled: false, paused: false }), null);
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

test("seatSummaryView carries mode and typed members, dropping malformed entries", () => {
  const view = seatSummaryView({
    purchasedSeats: 5,
    activeSeats: 2,
    availableSeats: 3,
    mode: "automatic",
    members: [
      { identity: "dev@example.com", state: "active", source: "manual", invitedAt: "2026-12-01T00:00:00.000Z", activatedAt: "2026-12-02T00:00:00.000Z" },
      { identity: "github:octocat", state: "invited", source: "manual", invitedAt: "2026-12-03T00:00:00.000Z", activatedAt: null },
      { identity: 42, state: "active" },
      { identity: "nope@example.com", state: "pending" },
      "junk",
    ],
  });
  assert.deepEqual(view, {
    purchasedSeats: 5,
    activeSeats: 2,
    availableSeats: 3,
    mode: "automatic",
    members: [
      { identity: "dev@example.com", state: "active", source: "manual", invitedAt: "2026-12-01T00:00:00.000Z", activatedAt: "2026-12-02T00:00:00.000Z" },
      { identity: "github:octocat", state: "invited", source: "manual", invitedAt: "2026-12-03T00:00:00.000Z", activatedAt: null },
    ],
  });
  assert.equal(seatSummaryView({ purchasedSeats: 1, activeSeats: 0, mode: "weird" })?.mode, "manual");
  assert.equal(seatSummaryView(null), null);
  assert.equal(seatSummaryView({ purchasedSeats: "5", activeSeats: 0 }), null);
});

test("seat mutation builders validate shape and never carry the invitee identity", () => {
  assert.deepEqual(buildInviteRequest(" Dev@Example.COM "), { identity: "dev@example.com" });
  assert.deepEqual(buildInviteRequest("OctoCat"), { identity: "octocat" });
  assert.deepEqual(buildInviteRequest("github:OctoCat"), { identity: "github:octocat" });
  assert.equal(buildInviteRequest("not an identity"), null);
  assert.equal(buildInviteRequest(""), null);
  assert.deepEqual(buildModeRequest("automatic"), { mode: "automatic" });
  assert.deepEqual(buildModeRequest("manual"), { mode: "manual" });
  assert.equal(buildModeRequest("auto"), null);
  assert.deepEqual(buildAcceptRequest(" acct_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa "), { accountId: "acct_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" });
  assert.equal(buildAcceptRequest("acct_xyz"), null);
  assert.equal(buildAcceptRequest("dev@example.com"), null);
});

test("the Live Center derives the tenant from the session and never sends one", () => {
  const screen = readFileSync("app/account/live-center/LiveCenterBoard.tsx", "utf8");
  assert.ok(screen.includes('"/customer/merge-governance/enable"'), "enable goes through the tenant proxy");
  assert.ok(screen.includes("mgovBoardPath("), "board goes through the tenant proxy path builder");
  assert.ok(screen.includes('"/customer/merge-governance/rules"'), "rules go through the tenant proxy");
  assert.ok(screen.includes('"/customer/github/bindings"'), "repositories come from the bindings read");
  assert.ok(screen.includes('"/customer/github/connect-link"'), "connect goes through the tenant proxy");
  assert.equal(screen.includes("/customer/live-center/board"), false, "the pilot board endpoint is no longer read");
  assert.equal(screen.includes("tenantId:"), false, "no client-supplied tenant id anywhere in the screen");
  assert.equal(screen.includes("x-admin-token"), false, "the pilot admin token never reaches the browser");
});

test("Merge Governance capabilities live in the Live Center panels", () => {
  const panels = readFileSync("app/account/live-center/LiveCenterGovernance.tsx", "utf8");
  for (const label of [
    "Connect GitHub",
    "Enable",
    "Pause merges",
    "Resume merges",
    "Batch size",
    "Gate checks",
    "Scheduled freezes",
    "Latest decisions",
    "Seats &amp; billing",
    "Invite a developer",
    "Accept invitation",
    "Buy or add seats",
  ]) {
    assert.ok(panels.includes(label), `the Live Center carries ${label}`);
  }
  const board = readFileSync("app/account/live-center/LiveCenterBoard.tsx", "utf8");
  assert.ok(board.includes('label: "Seats & billing"'), "seats have their own Live Center tab");
  assert.ok(board.includes('label: "Statistics"'), "statistics stay a Live Center tab");
  for (const price of [
    "Indie $19 per developer/mo",
    "Regular $20 per",
    "developer/mo ($240/yr)",
    "Plus $50 per developer/mo ($600/yr)",
    "Checkout shows the exact",
    "adding seats to an existing subscription prorates that",
  ]) {
    assert.ok(panels.includes(price), `Seats tab states published pricing: ${price}`);
  }
  assert.equal(panels.includes("$12"), false, "Seats tab never prints a $12 seat price");
});

test("bindings normalization carries strict governance state", () => {
  const view = normalizeGitHubBindings({
    connected: true,
    installations: [{ accountLogin: "acme", state: "active" }],
    repositories: [
      { fullName: "acme/alpha", installationId: 42, governanceEnabled: true, paused: true },
      { fullName: "acme/beta", installationId: 42, governanceEnabled: "yes", paused: 1 },
      { fullName: "acme/gamma", installationId: 42 },
    ],
  });
  assert.deepEqual(view.repositories, [
    { fullName: "acme/alpha", installationId: 42, governanceEnabled: true, paused: true },
    { fullName: "acme/beta", installationId: 42, governanceEnabled: false, paused: false },
    { fullName: "acme/gamma", installationId: 42, governanceEnabled: false, paused: false },
  ]);
});

test("Live Center opens on the first enabled repository, then falls back to connected", () => {
  assert.deepEqual(
    initialRepository([
      { fullName: "acme/alpha", governanceEnabled: false },
      { fullName: "acme/beta", governanceEnabled: true },
    ]),
    { owner: "acme", repo: "beta", fullName: "acme/beta" },
  );
  assert.deepEqual(initialRepository([{ fullName: "acme/alpha" }, { fullName: "acme/beta" }]), {
    owner: "acme",
    repo: "alpha",
    fullName: "acme/alpha",
  });
  assert.deepEqual(initialRepository([{ fullName: "no-slash" }, { fullName: "acme/beta" }])?.fullName, "acme/beta");
  assert.equal(initialRepository([]), null);
  assert.equal(selectedRepo("../escaped"), null);
});

test("repository selector starts expanded only for first-run discovery", () => {
  const selected = selectedRepo("acme/alpha");
  assert.ok(selected);
  const bindings = (governanceEnabled: boolean) => ({
    connected: true,
    accounts: [{ login: "acme", state: "active" }],
    repositories: [
      { fullName: "acme/alpha", installationId: 42, governanceEnabled, paused: false },
    ],
  });
  assert.equal(repositoryPanelStartsExpanded(null, selected), true);
  assert.equal(repositoryPanelStartsExpanded(bindings(true), null), true);
  assert.equal(repositoryPanelStartsExpanded(bindings(false), selected), true);
  assert.equal(repositoryPanelStartsExpanded(bindings(true), selected), false);

  const panels = readFileSync("app/account/live-center/LiveCenterGovernance.tsx", "utf8");
  assert.ok(panels.includes('aria-expanded={expanded}'), "the selector toggle reports its state");
  assert.ok(panels.includes('"Hide repositories" : "Show repositories"'), "the toggle names both actions");
  assert.ok(
    panels.includes("!repository.governanceEnabled && request"),
    "Enable is offered only when governance is not already enabled",
  );
  assert.ok(panels.includes("repository.paused"), "paused state is shown from bindings");
  const board = readFileSync("app/account/live-center/LiveCenterBoard.tsx", "utf8");
  assert.ok(board.includes("await loadBindings(fallback)"), "Enable re-reads reported governance state");
});

test("tenant board and decisions paths are encoded and carry no tenant id", () => {
  const repo = selectedRepo("acme/alpha.beta-1");
  assert.ok(repo);
  assert.equal(mgovBoardPath(repo), "/customer/merge-governance/board?owner=acme&repo=alpha.beta-1");
  assert.equal(mgovDecisionsPath("acme/alpha"), "/customer/merge-governance/decisions?repo=acme%2Falpha&limit=25");
  assert.equal(mgovBoardPath(repo).includes("tenant"), false);
});

test("normalizeDecisions keeps typed rows and drops junk", () => {
  assert.deepEqual(
    normalizeDecisions({ decisions: [{ ts: "2026-12-21T00:00:00Z", action: "merge", reason: "gate green", pr: 7 }, "junk", null, { action: 3 }] }),
    [
      { ts: "2026-12-21T00:00:00Z", action: "merge", repo: undefined, reason: "gate green", pr: 7, actor: undefined, settingsDiff: null },
      { ts: undefined, action: undefined, repo: undefined, reason: undefined, pr: undefined, actor: undefined, settingsDiff: null },
    ],
  );
  assert.deepEqual(normalizeDecisions(null), []);
  assert.deepEqual(normalizeDecisions({ decisions: "nope" }), []);
});

test("normalizeDecisions carries actor and the settings before/after diff", () => {
  const rows = normalizeDecisions({
    decisions: [
      {
        ts: "2026-12-23T00:00:00Z",
        action: "rules_updated",
        reason: "version=2 fields=batchSize changed=batchSize",
        actor: " owner@example.com ",
        settingsDiff: [
          { field: "batchSize", before: 3, after: 5 },
          { field: 7, before: 1, after: 2 },
          "junk",
        ],
      },
      { action: "rules_updated", actor: "  ", settingsDiff: "nope" },
    ],
  });
  assert.equal(rows[0].actor, "owner@example.com");
  assert.deepEqual(rows[0].settingsDiff, [{ field: "batchSize", before: 3, after: 5 }]);
  // Older / malformed entries stay honestly empty, never invented.
  assert.equal(rows[1].actor, undefined);
  assert.equal(rows[1].settingsDiff, null);
});

test("activity filters categorise decisions and search actor, PR and setting", () => {
  assert.equal(decisionCategory("rules_updated"), "settings");
  assert.equal(decisionCategory("batch_skipped_frozen"), "freezes");
  assert.equal(decisionCategory("merge_landed"), "merges");
  assert.equal(decisionCategory("pr_dequeued"), "dequeues");
  assert.equal(decisionCategory("board_read"), "other");
  const rows = normalizeDecisions({
    decisions: [
      { action: "rules_updated", actor: "owner@example.com", reason: "changed=batchSize", settingsDiff: [{ field: "batchSize", before: 3, after: 5 }] },
      { action: "merge_landed", pr: 42, reason: "gate green" },
      { action: "batch_skipped_frozen", reason: "freeze window" },
    ],
  });
  assert.equal(filterDecisions(rows, "settings", "").length, 1);
  assert.equal(filterDecisions(rows, "all", "#42").length, 1);
  assert.equal(filterDecisions(rows, "all", "owner@").length, 1);
  assert.equal(filterDecisions(rows, "all", "batchsize").length, 1);
  assert.equal(filterDecisions(rows, "merges", "batchsize").length, 0);
});

test("settings values format exactly as stored", () => {
  assert.equal(settingsFieldLabel("batchSize"), "Batch size");
  assert.equal(settingsFieldLabel("unknownField"), "unknownField");
  assert.equal(formatSettingsValue(null), "not set");
  assert.equal(formatSettingsValue(true), "on");
  assert.equal(formatSettingsValue(false), "off");
  assert.equal(formatSettingsValue(5), "5");
  assert.equal(formatSettingsValue([]), "none");
  assert.equal(formatSettingsValue(["ci", "lint"]), "ci, lint");
  assert.equal(formatSettingsValue({ requireGreenGate: true }), '{"requireGreenGate":true}');
});

test("Queue dashboard is the approved top-menu console first screen", () => {
  const board = readFileSync("app/account/live-center/LiveCenterBoard.tsx", "utf8");
  const console_ = readFileSync("app/account/live-center/LiveCenterConsole.tsx", "utf8");
  const stats = readFileSync("app/account/live-center/LiveCenterStats.tsx", "utf8");
  const panels = readFileSync("app/account/live-center/LiveCenterGovernance.tsx", "utf8");
  // Top menu below the activated repository bar: QUEUE + GOVERNANCE
  // + ACCOUNT groups (additive principle). One sidebar only — the
  // account rail; the console sidebar is gone.
  for (const label of [
    'section: "Queue"',
    'section: "Governance"',
    'section: "Account"',
    'label: "Queue dashboard"',
    'label: "Statistics"',
    'label: "Queue settings (1-click)"',
    'label: "Priorities & scopes"',
    'label: "Protections & freezes"',
    'label: "Activity log"',
    'label: "Conflict resolution"',
    'label: "Pull requests"',
    'label: "Checks"',
    'label: "Runners"',
    'label: "Inbox"',
    'label: "Seats & billing"',
    'label: "Minutes"',
    "Merge Governance ›",
    "Governor App:",
    "live-center-top-menu",
    "const TOP_MENU:",
  ]) {
    assert.ok(board.includes(label), `Top-menu console carries ${label}`);
  }
  assert.ok(!board.includes("live-center-sidebar"), "console sidebar is gone — one sidebar only");
  assert.ok(!board.includes("248px"), "no console sidebar column remains");
  assert.ok(
    board.indexOf("<RepositoryPanel") < board.indexOf('id="live-center-top-menu"'),
    "top menu renders below the activated repository bar",
  );
  for (const label of [
    "Merge Governance console",
    "Queue dashboard",
    "queued pull request",
    "Head of queue:",
    "Batch forming:",
    "In queue now",
    "Merged · 7 days",
    "Dequeued · 7 days",
    "Avg queue time",
    "Freeze queue",
    "Pause batching",
    "Resume batching",
    "batchingPausedRules",
    "protectionsRules",
    "scheduledFreezeRules",
    "priorityLanesRules",
    "Schedule freeze",
    "Add lane",
    "schedulingRules",
    "Parallel checks",
    "Batch wait (minutes)",
    "Speculative checks",
    "did not report scheduling fields",
    "Planned batches on the latest board read",
    "Batch bisection",
    "No bisection is reported on this board read",
    "Culprit #",
    "Retry after eject",
    "no per-file claim is made",
    "carried no per-file conflict strategy",
    "Scope-lane enforcement",
    "carried no changed-file lists",
    "never scope-matched",
    "scope barrier",
    "<OverviewStatistics board={board} />",
    "Apply in one click",
    "Not wired yet",
  ]) {
    assert.ok(console_.includes(label), `Console panes carry ${label}`);
  }
  assert.ok(
    board.indexOf("<QueueDashboard") < board.indexOf("<OverviewExtra"),
    "the dashboard is visible before the attention list",
  );
  for (const label of [
    "OverviewStatistics",
    "Entered vs merged",
    '"Entered"',
    '"Merged"',
    '"Removed"',
    '"Merge rate"',
    '"Median queue time"',
    "No recorded days yet — entered 0 · merged 0",
    "PR flow · last 7 days",
    "Check results · last 7 days",
    "Where queue time goes · last 7 days",
    "Wasted runs &amp; throughput · last 7 days",
  ]) {
    assert.ok(stats.includes(label), `Statistics carry ${label}`);
  }
  assert.ok(board.includes("<LiveCenterStats board={board} />"), "the Statistics view keeps day-by-day detail");
  const statsTab = stats.slice(stats.indexOf("function DayByDayTable"));
  for (const label of [
    "<EnteredVsMergedChart daily={daily} days={period.days || 14} />",
    "<DayByDayTable daily={daily} />",
    "Day by day",
    "Median queue time",
    "Checks passed",
    "Median check runtime",
    "No recorded days yet. This table fills in",
    "max-w-full overflow-x-auto",
  ]) {
    assert.ok(statsTab.includes(label), `Statistics tab carries ${label}`);
  }
  for (const label of [
    "hasHistory",
    "if (hasHistory) return",
    "Above 100% when pull requests that entered before the window merge inside it.",
    "mergeRate > 100 ? OVER_100_NOTE",
  ]) {
    assert.ok(stats.includes(label), `Statistics copy cure carries ${label}`);
  }
  // Repo slim bar: name + Governed/Paused + Show/Hide, no redundant Enable.
  for (const label of ["Show repositories", "Hide repositories", "Governed", "Paused", "boardPaused"]) {
    assert.ok(panels.includes(label), `Repository bar carries ${label}`);
  }
  assert.ok(panels.includes("Pause merges"), "Pause merges control remains wired");
});

test("batchingPausedRules carries the boolean exactly", () => {
  assert.deepEqual(batchingPausedRules(true), { batchingPaused: true });
  assert.deepEqual(batchingPausedRules(false), { batchingPaused: false });
});

test("scheduledFreezeRules validates like the governor write gate", () => {
  const good = { id: "f1", startsAt: "2026-12-25T00:00:00.000Z", endsAt: "2026-12-26T00:00:00.000Z", reason: "Holiday", scope: "repo" };
  assert.deepEqual(scheduledFreezeRules([good]), { scheduledFreezes: [good] });
  assert.deepEqual(scheduledFreezeRules([]), { scheduledFreezes: [] });
  assert.equal(scheduledFreezeRules([{ ...good, endsAt: good.startsAt }]), null);
  assert.equal(scheduledFreezeRules([{ ...good, reason: " " }]), null);
  assert.equal(scheduledFreezeRules([good, good]), null);
  const created = newScheduledFreeze({ startsAt: good.startsAt, endsAt: good.endsAt, reason: " Holiday ", scope: "" });
  assert.equal(created?.reason, "Holiday");
  assert.equal(created?.scope, "repo");
  assert.ok(created && created.id.length > 0);
  assert.equal(newScheduledFreeze({ startsAt: good.endsAt, endsAt: good.startsAt, reason: "x", scope: "repo" }), null);
});

test("protectionsRules sends all four switches with one flipped", () => {
  const current = {
    requireGreenGate: true,
    requireReviewApproval: false,
    dismissStaleApprovals: false,
    blockForcePush: true,
    sources: { requireGreenGate: "branch-protection" },
  };
  assert.deepEqual(protectionsRules(current, "requireReviewApproval", true), {
    protections: { requireGreenGate: true, requireReviewApproval: true, dismissStaleApprovals: false, blockForcePush: true },
  });
});

test("priorityLanesRules validates names, membership, and bounds", () => {
  const lane = { name: "Hotfix", labels: ["hotfix"], scopePaths: [] };
  assert.deepEqual(priorityLanesRules([lane]), { priorityLanes: [lane] });
  assert.deepEqual(priorityLanesRules([]), { priorityLanes: [] });
  assert.equal(priorityLanesRules([{ name: "Empty", labels: [], scopePaths: [] }]), null);
  assert.equal(priorityLanesRules([lane, lane]), null);
  assert.deepEqual(parseLaneList(" hotfix, urgent ,hotfix,,"), ["hotfix", "urgent"]);
});

test("schedulingRules mirrors the governor write gate", () => {
  assert.deepEqual(
    schedulingRules({ schedulingMode: "parallel", parallelChecks: 4, batchWait: 0, speculative: true }),
    { schedulingMode: "parallel", parallelChecks: 4, batchWait: 0, speculative: true },
  );
  assert.deepEqual(
    schedulingRules({ schedulingMode: "isolated", parallelChecks: 16, batchWait: 120, speculative: false }),
    { schedulingMode: "isolated", parallelChecks: 16, batchWait: 120, speculative: false },
  );
  assert.equal(schedulingRules({ schedulingMode: "turbo" as never, parallelChecks: 4, batchWait: 0, speculative: true }), null);
  assert.equal(schedulingRules({ schedulingMode: "parallel", parallelChecks: 0, batchWait: 0, speculative: true }), null);
  assert.equal(schedulingRules({ schedulingMode: "parallel", parallelChecks: 17, batchWait: 0, speculative: true }), null);
  assert.equal(schedulingRules({ schedulingMode: "parallel", parallelChecks: 4, batchWait: -1, speculative: true }), null);
  assert.equal(schedulingRules({ schedulingMode: "parallel", parallelChecks: 4, batchWait: 121, speculative: true }), null);
  assert.equal(schedulingRules({ schedulingMode: "parallel", parallelChecks: 4, batchWait: 2.5, speculative: true }), null);
});
