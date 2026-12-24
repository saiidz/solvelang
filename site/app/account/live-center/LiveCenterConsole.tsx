"use client";

// Approved console panes under the top menu (owner order Dec 22,
// 2026; Dec 16 preview checklist): Queue dashboard, Queue settings (1-click),
// Priorities & scopes, Protections & freezes, Activity log, and
// Conflict resolution. Real data only: every number reads the tenant
// board / decisions payloads, and every control the backend does not
// support yet renders an honest "not wired yet" state — never a
// fake apply, toast, or mock number. Wired: Freeze queue /
// Unfreeze, Pause batching, batch size, protection switches,
// scheduled freezes, and priority lanes (governor backend Dec 22,
// 2026). Scheduling controls (mode, parallel checks, batch wait,
// speculative) are wired to the governor scheduling fields and
// feature-detect them on the board payload: absent fields render
// disabled with the reason until the backend deploys. Still
// honest placeholders: enforcement ruleset, comment commands,
// conflict auto-resolution. Bisection live state and per-file
// conflict strategy render from the board payload when reported
// (governor Stack E1/E4) and say so plainly when it is not.

import { useState, type ReactNode } from "react";
import {
  formatDurationMs,
  queueBadgeFor,
  formatFreezeInstant,
  formatRelativeTime,
  scopeLaneState,
  sevenDaySummary,
  type LiveCenterBoardView,
} from "@/app/account/core/live-center";
import {
  MGOV_DECISION_CATEGORIES,
  batchSizeRules,
  batchingPausedRules,
  browserTimeZone,
  freezeWindowLine,
  governanceState,
  newScheduledFreeze,
  parseLaneList,
  pauseRules,
  priorityLanesRules,
  filterDecisions,
  formatSettingsValue,
  protectionsRules,
  resumeRules,
  scheduledFreezeRules,
  schedulingRules,
  settingsFieldLabel,
  type MgovDecisionCategory,
  type MgovDecisionRow,
  type MgovProtectionField,
  type MgovSeatCounts,
} from "@/app/account/core/merge-governance-account";
import type {
  LiveCenterPriorityLane,
  LiveCenterProtections,
  LiveCenterSchedulingMode,
} from "@/app/account/core/live-center";
import {
  BatchPanel,
  NeedsAttentionStrip,
} from "@/app/account/live-center/LiveCenterDashboardImports";
import { LiveCenterActivityRail } from "@/app/account/live-center/LiveCenterActivityRail";
import { LiveCenterQueue } from "@/app/account/live-center/LiveCenterQueue";
import { OverviewStatistics } from "@/app/account/live-center/LiveCenterStats";
import { LC_BTN, LC_PANEL, githubPrUrl } from "@/app/account/live-center/LiveCenterPrRows";

export const LC_CARD = "rounded-3xl border border-line bg-panel p-4 sm:p-5";
export const LC_PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
export const LC_PRIMARY_STYLE = {
  backgroundImage: "linear-gradient(135deg,#1768FF,#2F82FF)",
} as const;
export const LC_NAVY_STYLE = {
  backgroundImage: "linear-gradient(160deg,#071B36,#17335A)",
} as const;

export function NotWired({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 rounded-xl border border-dashed border-line bg-panel-inset px-3 py-2 text-xs leading-relaxed text-muted">
      <span className="font-semibold text-body">Not wired yet.</span> {children}
    </p>
  );
}

function WiredToggle({
  label,
  detail,
  value,
  source,
  busy,
  onToggle,
}: {
  label: string;
  detail: string;
  value: boolean;
  source?: string;
  busy: boolean;
  onToggle: (value: boolean) => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-sm text-muted">{detail}</p>
        {source ? <p className="mt-0.5 text-xs text-muted">Source: {source}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={label}
        disabled={busy}
        onClick={() => onToggle(!value)}
        className={`inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
          value
            ? "border-success bg-success-soft text-success"
            : "border-line bg-panel-alt text-muted"
        }`}
      >
        {value ? "On" : "Off"}
      </button>
    </li>
  );
}

function StatCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className={LC_CARD}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 break-words font-mono text-2xl font-bold text-ink sm:text-3xl">{value}</p>
      <p className="mt-2 text-xs leading-relaxed text-muted">{note}</p>
    </div>
  );
}

export function QueueDashboard({
  board,
  seats,
  decisions,
  busy,
  onWriteRules,
  onOpenSettings,
  onOpenActivity,
}: {
  board: LiveCenterBoardView;
  seats?: MgovSeatCounts | null;
  decisions?: MgovDecisionRow[];
  busy: boolean;
  onWriteRules: (rules: Record<string, unknown>) => void;
  onOpenSettings: () => void;
  onOpenActivity?: () => void;
}) {
  const week = sevenDaySummary(board.history);
  // Summary counts use the exact badge definition the rows render
  // (queueBadgeFor: TESTING = checks running or failing), so the
  // summary can never disagree with the rows below it.
  const badgeCounts = { TESTING: 0, "NEXT BATCH": 0, QUEUED: 0 };
  for (const pr of board.pullRequests) {
    const badge = queueBadgeFor(pr, board.batch);
    if (badge in badgeCounts) badgeCounts[badge as keyof typeof badgeCounts] += 1;
  }
  const state = governanceState(board);
  const frozen = state.kind !== "active";
  const head = board.pullRequests[0] ?? null;
  return (
    <div className="grid grid-cols-1 gap-4 min-[1280px]:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
      <NeedsAttentionStrip board={board} seats={seats} />
      <section aria-label="Merge Governance console" className={LC_CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">
              Merge Governance console
            </p>
            <h2 className="mt-1 text-lg font-bold text-ink">Queue dashboard</h2>
            <p className="mt-1 text-sm text-muted">
              {board.pullRequests.length} queued pull request
              {board.pullRequests.length === 1 ? "" : "s"}
              {head ? ` · Head of queue: #${head.number ?? "?"} ${head.title}` : " · Head of queue: none"}
              {board.batch.proposed
                ? ` · Batch forming: ${board.batch.members.map((m) => `#${m.number ?? "?"}`).join(", ")}`
                : ""}
            </p>
            <p className="mt-1 text-sm text-muted">
              {badgeCounts.TESTING} testing now (checks running or failing, the TESTING rows
              below) · {badgeCounts["NEXT BATCH"]} in the next batch · {badgeCounts.QUEUED}{" "}
              queued
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              frozen ? "bg-warning-soft text-warning" : "bg-success-soft text-success"
            }`}
          >
            {state.kind === "paused" ? "Paused" : state.kind === "frozen" ? "Frozen" : "Active"}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard
            label="In queue now"
            value={String(board.pullRequests.length)}
            note="Open pull requests in queue order on the latest board read."
          />
          <StatCard
            label="Merged · 7 days"
            value={String(week.merged)}
            note={`Sum of merged over the last ${week.days.length} recorded day${week.days.length === 1 ? "" : "s"}.`}
          />
          <StatCard
            label="Dequeued · 7 days"
            value={String(week.removed)}
            note="Left the queue without merging, with reasons in the Dequeued filter below."
          />
          <StatCard
            label="Avg queue time"
            value={week.queueTimeMedianMs !== null ? formatDurationMs(week.queueTimeMedianMs) : "—"}
            note={
              week.queueTimeMedianMs !== null
                ? "Median of the recorded daily queue-time medians (the board reports medians, not a mean)."
                : "No merged pull request has a recorded queue time in the last 7 recorded days."
            }
          />
        </div>

        <div className="mt-4">
          <BatchPanel board={board} />
        </div>

        <div className="mt-4 rounded-xl border border-line bg-panel-inset px-3 py-3" aria-label="Batch bisection">
          <p className="text-sm font-semibold text-ink">Batch bisection</p>
          {board.bisection.reported ? (
            <div className="mt-1 space-y-1 text-sm text-body">
              <p>
                {board.bisection.verdict === "red_bisecting"
                  ? "A red batch is splitting into halves that retest separately."
                  : board.bisection.verdict === "red_bisected"
                    ? "A red batch split into halves that retest separately; green halves land, the culprit is ejected back to the queue."
                    : "Bisection activity is reported on this board."}
                {board.bisection.bisectDepth !== null
                  ? ` Split depth ${board.bisection.bisectDepth}.`
                  : ""}
                {board.bisection.bisectChildren.length > 0
                  ? ` ${board.bisection.bisectChildren.length} child batch${board.bisection.bisectChildren.length === 1 ? "" : "es"} retesting.`
                  : ""}
              </p>
              {board.bisection.failedChecks.length > 0 ? (
                <p className="break-words text-muted">
                  Failed checks: {board.bisection.failedChecks.join(", ")}
                </p>
              ) : null}
              {board.bisection.culprits.length > 0 ? (
                <ul className="space-y-1">
                  {board.bisection.culprits.map((culprit) => (
                    <li key={culprit.pr} className="flex flex-wrap items-center gap-2 break-words">
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
                        Culprit #{culprit.pr}
                      </span>
                      <span className="text-muted">
                        ejected back to queued
                        {culprit.checks.length > 0
                          ? ` — failed: ${culprit.checks.join(", ")}`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted">
              No bisection is reported on this board read. When a multi-pull-request batch fails
              its combined check, it splits in half and retests, narrowing to the one pull
              request that broke it — that live state will show here. This payload carried no
              bisection fields, so nothing is guessed.
            </p>
          )}
        </div>

        {frozen ? (
          <p role="status" className="mt-4 rounded-xl border border-warning bg-warning-soft px-3 py-2 text-sm text-warning">
            Queue {state.kind === "paused" ? "paused" : "frozen"}
            {state.frozenUntil ? ` until ${formatFreezeInstant(state.frozenUntil)}` : ""} — no
            merge-bound batches are planned while this is in force.
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {frozen ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onWriteRules(resumeRules())}
              className={LC_PRIMARY}
              style={LC_PRIMARY_STYLE}
            >
              Unfreeze queue
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onWriteRules(pauseRules(browserTimeZone()))}
              className={LC_PRIMARY}
              style={LC_PRIMARY_STYLE}
            >
              Freeze queue
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            aria-pressed={board.rules?.batchingPaused === true}
            onClick={() =>
              onWriteRules(batchingPausedRules(!(board.rules?.batchingPaused === true)))
            }
            className={`${LC_BTN} min-h-11`}
          >
            {board.rules?.batchingPaused ? "Resume batching" : "Pause batching"}
          </button>
          <button type="button" onClick={onOpenSettings} className={`${LC_BTN} min-h-11`}>
            Queue settings
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">
          Freeze queue writes an all-day freeze window through the rules endpoint and re-reads the
          board — the banner above is the board&apos;s own reported state, never a blind flip.
          Pause batching caps batches at one: the head still merges singly, multi-PR batches stop
          {board.rules?.batchingPaused ? " — batching is paused now." : "."}
        </p>
      </section>

      <LiveCenterQueue board={board} />
      <OverviewStatistics board={board} />
      </div>
      <LiveCenterActivityRail decisions={decisions ?? []} onOpenActivity={onOpenActivity} />
    </div>
  );
}

function Stepper({
  label,
  value,
  onChange,
  disabled,
  hint,
  min = 1,
  max = 50,
  disabledNote,
}: {
  label: string;
  value: number;
  onChange?: (value: number) => void;
  disabled?: boolean;
  hint: string;
  min?: number;
  max?: number;
  disabledNote?: string;
}) {
  const btn =
    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line bg-panel px-3 text-base font-bold text-body disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <div className={LC_CARD}>
      <p className="font-semibold text-ink">{label}</p>
      <p className="mt-1 text-sm text-muted">{hint}</p>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" aria-label={`Decrease ${label}`} disabled={disabled || value <= min} onClick={() => onChange?.(value - 1)} className={btn}>
          −
        </button>
        <span aria-label={`${label} value`} className="min-w-12 text-center font-mono text-xl font-bold text-ink">
          {value}
        </span>
        <button type="button" aria-label={`Increase ${label}`} disabled={disabled || value >= max} onClick={() => onChange?.(value + 1)} className={btn}>
          +
        </button>
      </div>
      {disabled ? (
        <NotWired>{disabledNote ?? "The rules endpoint does not accept this setting yet; the value shown is not saved or applied."}</NotWired>
      ) : null}
    </div>
  );
}

function Segmented({
  label,
  options,
  value,
  onChange,
  disabled,
  hint,
  disabledNote,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  hint: string;
  disabledNote?: string;
}) {
  return (
    <div className={LC_CARD}>
      <p className="font-semibold text-ink">{label}</p>
      <p className="mt-1 text-sm text-muted">{hint}</p>
      <div className="mt-3 flex flex-wrap gap-1 rounded-full border border-line bg-panel-inset p-1" role="group" aria-label={label}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              title={disabled ? (disabledNote ?? "Not wired yet — the backend does not accept this setting yet.") : undefined}
              onClick={() => onChange?.(option.value)}
              className={`min-h-11 flex-1 rounded-full px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-70 ${
                selected ? "bg-panel text-ink shadow-sm" : "text-muted"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {disabled ? (
        <NotWired>{disabledNote ?? "The rules endpoint does not accept this setting yet; nothing here is saved or applied."}</NotWired>
      ) : null}
    </div>
  );
}

export function QueueSettings({
  board,
  busy,
  onWriteRules,
  onInvalidBatch,
  onInvalid,
}: {
  board: LiveCenterBoardView;
  busy: boolean;
  onWriteRules: (rules: Record<string, unknown>) => void;
  onInvalidBatch: () => void;
  onInvalid?: (message: string) => void;
}) {
  const reported = board.rules?.batchSize ?? board.batch.batchSize ?? 1;
  const [batchSize, setBatchSize] = useState(reported > 0 ? reported : 1);
  // Scheduling is feature-detected: null means this board payload
  // carried no scheduling fields (backend not deployed/reported
  // yet), so the controls stay disabled with that reason and
  // Apply saves batch size only. Defaults shown while disabled
  // are the governor defaults, labelled not in force.
  const scheduling = board.rules?.scheduling ?? null;
  const schedulingNote =
    "This board payload did not report scheduling fields, so they are not in force here yet — the values shown are the defaults, nothing is saved or applied. The controls enable when the governor reports them.";
  const [mode, setMode] = useState<LiveCenterSchedulingMode>(
    scheduling?.schedulingMode ?? "serial",
  );
  const [parallelChecks, setParallelChecks] = useState(scheduling?.parallelChecks ?? 1);
  const [batchWait, setBatchWait] = useState(scheduling?.batchWait ?? 5);
  const [speculative, setSpeculative] = useState(scheduling?.speculative ?? false);
  const queued = board.pullRequests.length;
  const batches = queued > 0 ? Math.ceil(queued / batchSize) : 0;
  const savedRuns = queued > 0 ? queued - batches : 0;
  const simulated = board.pullRequests.slice(0, batchSize);

  function apply() {
    const size = batchSizeRules(batchSize);
    if (!size) {
      onInvalidBatch();
      return;
    }
    if (!scheduling) {
      onWriteRules(size);
      return;
    }
    const sched = schedulingRules({
      schedulingMode: mode,
      parallelChecks,
      batchWait,
      speculative,
    });
    if (!sched) {
      (onInvalid ?? onInvalidBatch)(
        "Scheduling needs a mode, parallel checks 1–16, and a batch wait of 0–120 whole minutes.",
      );
      return;
    }
    onWriteRules({ ...size, ...sched });
  }

  return (
    <section aria-label="Queue settings" className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-ink">Queue settings (1-click)</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          {scheduling
            ? `Batch size and scheduling are wired to the rules endpoint. In force now: ${scheduling.schedulingMode}, ${scheduling.effectiveParallelChecks} effective parallel check${scheduling.effectiveParallelChecks === 1 ? "" : "s"}, batch wait ${scheduling.batchWait} min, speculative ${scheduling.speculative ? "on" : "off"}. Apply saves what you set here and the board re-reads the reported values.`
            : "Batch size is wired to the rules endpoint today. Scheduling fields were not reported by this board payload, so those controls stay disabled with the reason — Apply saves batch size only and never pretends the rest applied."}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Stepper
          label="Batch size"
          value={batchSize}
          onChange={setBatchSize}
          hint={`Pull requests checked as one combined tree. Board currently reports ${reported > 0 ? reported : "no batch size"}.`}
        />
        <Stepper
          label="Parallel checks"
          value={parallelChecks}
          onChange={setParallelChecks}
          min={1}
          max={16}
          disabled={!scheduling}
          disabledNote={schedulingNote}
          hint="How many batches may check at the same time (1–16). Serial mode forces the effective cap to one whatever is stored here."
        />
        <Stepper
          label="Batch wait (minutes)"
          value={batchWait}
          onChange={setBatchWait}
          min={0}
          max={120}
          disabled={!scheduling}
          disabledNote={schedulingNote}
          hint="Whole minutes a partial batch waits to fill before checking (0–120)."
        />
        <Segmented
          label="Scheduling"
          options={[
            { value: "serial", label: "Serial" },
            { value: "parallel", label: "Parallel" },
            { value: "isolated", label: "Isolated" },
          ]}
          value={mode}
          onChange={(value) => setMode(value as LiveCenterSchedulingMode)}
          disabled={!scheduling}
          disabledNote={schedulingNote}
          hint="Serial checks one batch at a time. Parallel may check several. Isolated tests every pull request on its own tree."
        />
      </div>
      <div className={LC_CARD}>
        <ul className="divide-y divide-line">
          {scheduling ? (
            <WiredToggle
              label="Speculative checks"
              detail="Plan and check batches past the head before it lands, assuming the batches ahead land. Without this, extra parallel capacity stays unused and the planner says so. Saved on Apply."
              value={speculative}
              busy={busy}
              onToggle={setSpeculative}
            />
          ) : (
            <li className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-medium text-ink">Speculative checks</p>
                <p className="mt-0.5 text-sm text-muted">
                  Check the next batch before the head lands, so a green head never waits on checks.
                </p>
              </div>
              <button
                type="button"
                disabled
                aria-disabled="true"
                title={schedulingNote}
                className="inline-flex min-h-11 cursor-not-allowed items-center rounded-full border border-line bg-panel-alt px-4 py-2 text-sm font-semibold text-muted opacity-70"
              >
                Not reported yet
              </button>
            </li>
          )}
        </ul>
        {board.batch.proposals.length > 0 ? (
          <div className="mt-3 border-t border-line pt-3">
            <p className="text-sm font-semibold text-ink">Planned batches on the latest board read</p>
            <ul className="mt-2 space-y-1 text-sm text-body">
              {board.batch.proposals.map((proposal, index) => (
                <li key={index} className="flex flex-wrap items-center gap-2 break-words">
                  <span className="font-mono font-semibold text-ink">
                    {proposal.prNumbers.length > 0
                      ? proposal.prNumbers.map((n) => `#${n}`).join(", ")
                      : "empty"}
                  </span>
                  {proposal.speculative ? (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">
                      speculative
                    </span>
                  ) : (
                    <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
                      head
                    </span>
                  )}
                  {proposal.stoppedReason ? (
                    <span className="text-muted">stopped: {proposal.stoppedReason}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={apply} className={LC_PRIMARY} style={LC_PRIMARY_STYLE}>
          Apply in one click →
        </button>
        <p className="text-sm text-muted">
          Saves batch size {batchSize}
          {scheduling
            ? `, ${mode} scheduling, ${parallelChecks} parallel check${parallelChecks === 1 ? "" : "s"}, batch wait ${batchWait} min, speculative ${speculative ? "on" : "off"}`
            : ""}{" "}
          through the rules endpoint — no configuration pull request. The board re-reads and shows
          the reported values.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Performance calculator</h3>
          {queued === 0 ? (
            <p className="mt-2 text-sm text-muted">
              The queue is empty right now, so there is nothing real to calculate from. This fills
              in from the live queue — no sample numbers.
            </p>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-body">
              From the live queue: {queued} queued pull request{queued === 1 ? "" : "s"} at batch
              size {batchSize} form {batches} combined-tree check{batches === 1 ? "" : "s"} instead
              of {queued} individual ones — {savedRuns} fewer check run{savedRuns === 1 ? "" : "s"}{" "}
              if every batch passes first try. Arithmetic on the real queue, not a promise: a
              failing batch splits and re-checks.
            </p>
          )}
        </div>
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">PR simulator</h3>
          {simulated.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              No queued pull requests to simulate with. When the queue has pull requests, the first
              batch at the chosen size is shown here in real queue order.
            </p>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted">First batch at size {batchSize}, in real queue order:</p>
              <ul className="mt-2 space-y-1 text-sm text-body">
                {simulated.map((pr) => (
                  <li key={pr.number ?? pr.title} className="break-words">
                    <span className="font-mono font-semibold text-ink">#{pr.number ?? "—"}</span> {pr.title}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      <div className={LC_CARD}>
        <h3 className="font-semibold text-ink">What Apply actually does</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-body">
          <li>
            Writes the batch size{scheduling ? " and scheduling fields" : ""} to this
            repository&apos;s merge rules (rules endpoint).
          </li>
          <li>The planner uses it for the next batch it forms — batches already checking finish as they are.</li>
          <li>This page re-reads the board and shows the reported value; a rejected write shows the server&apos;s own error.</li>
        </ol>
      </div>
    </section>
  );
}

export function PrioritiesScopes({
  board,
  busy,
  onWriteRules,
  onInvalid,
}: {
  board: LiveCenterBoardView;
  busy: boolean;
  onWriteRules: (rules: Record<string, unknown>) => void;
  onInvalid: (message: string) => void;
}) {
  const labels = board.rules?.priorityLabels ?? [];
  const lanes = board.rules?.priorityLanes ?? [];
  const [name, setName] = useState("");
  const [laneLabels, setLaneLabels] = useState("");
  const [scopePaths, setScopePaths] = useState("");
  const inputClass =
    "min-h-11 w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm text-body";
  const scopes = new Map<string, number>();
  for (const pr of board.pullRequests) {
    const scope = pr.baseRef || board.defaultBranch || "default branch";
    scopes.set(scope, (scopes.get(scope) ?? 0) + 1);
  }
  const scopeState = scopeLaneState(board.pullRequests, lanes);

  function writeLanes(next: LiveCenterPriorityLane[]) {
    const rules = priorityLanesRules(next);
    if (!rules) {
      onInvalid("A lane needs a unique name and at least one label or scope path (max 10 lanes).");
      return;
    }
    onWriteRules(rules);
  }

  function addLane() {
    writeLanes([
      ...lanes,
      { name: name.trim(), labels: parseLaneList(laneLabels), scopePaths: parseLaneList(scopePaths) },
    ]);
    setName("");
    setLaneLabels("");
    setScopePaths("");
  }

  function moveLane(index: number, delta: number) {
    const next = [...lanes];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    writeLanes(next);
  }

  return (
    <section aria-label="Priorities and scopes" className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-ink">Priorities &amp; scopes</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Lanes plan in order — earlier lane first, queue order inside a lane. Legacy priority
          labels in force:{" "}
          {labels.length > 0 ? (
            <span className="font-mono font-semibold text-body">{labels.join(", ")}</span>
          ) : (
            "none reported."
          )}
        </p>
      </div>
      <div className={LC_CARD}>
        <h3 className="font-semibold text-ink">Priority lanes</h3>
        {lanes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            No lanes configured — pull requests plan strictly in queue order (legacy priority
            labels aside).
          </p>
        ) : (
          <ol className="mt-2 divide-y divide-line">
            {lanes.map((lane, index) => (
              <li key={lane.name} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-medium text-ink">
                    {index + 1}. {lane.name}
                  </p>
                  <p className="mt-0.5 break-words text-sm text-muted">
                    {lane.labels.length > 0 ? `Labels: ${lane.labels.join(", ")}` : "No labels"}
                    {lane.scopePaths.length > 0
                      ? ` · Scope paths: ${lane.scopePaths.join(", ")}`
                      : ""}
                  </p>
                  <p className="mt-0.5 break-words text-xs text-muted">
                    {(() => {
                      const bucket = scopeState.byLane.find((b) => b.lane.name === lane.name);
                      if (!bucket || bucket.prNumbers.length === 0) {
                        return "No queued pull requests assigned on this board read.";
                      }
                      return `Assigned now: ${bucket.prNumbers.map((n) => `#${n ?? "?"}`).join(", ")}${bucket.viaScope > 0 ? ` (${bucket.viaScope} by scope path)` : ""}`;
                    })()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy || index === 0} onClick={() => moveLane(index, -1)} className={`${LC_BTN} min-h-11`} aria-label={`Move ${lane.name} up`}>
                    ↑
                  </button>
                  <button type="button" disabled={busy || index === lanes.length - 1} onClick={() => moveLane(index, 1)} className={`${LC_BTN} min-h-11`} aria-label={`Move ${lane.name} down`}>
                    ↓
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => writeLanes(lanes.filter((_, i) => i !== index))}
                    className={`${LC_BTN} min-h-11`}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="text-sm text-body">
            Lane name
            <input type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Hotfix" className={inputClass} />
          </label>
          <label className="text-sm text-body">
            Labels (comma separated)
            <input type="text" value={laneLabels} onChange={(e) => setLaneLabels(e.target.value)} placeholder="hotfix, urgent" className={inputClass} />
          </label>
          <label className="text-sm text-body">
            Scope paths (comma separated)
            <input type="text" value={scopePaths} onChange={(e) => setScopePaths(e.target.value)} placeholder="apps/api/" className={inputClass} />
          </label>
        </div>
        <button type="button" disabled={busy} onClick={addLane} className={`${LC_PRIMARY} mt-3`} style={LC_PRIMARY_STYLE}>
          Add lane
        </button>
        <p className="mt-2 text-xs text-muted">
          Label membership and scope paths are enforced by the planner. Scope paths are
          directory prefixes (no glob patterns): a pull request joins a scope lane only when
          every changed file sits under the lane&apos;s paths. Unknown or truncated file lists
          never scope-match — enforcement fails closed, it does not guess.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Scope-lane enforcement</h3>
          {!scopeState.hasScopeLanes ? (
            <p className="mt-2 text-sm text-muted">
              No scope lanes are configured, so nothing is scope-enforced — lanes above match by
              label only, and the queue plans as one queue.
            </p>
          ) : scopeState.filesReported === 0 ? (
            <p className="mt-2 text-sm text-muted">
              Scope lanes are configured, but this board payload carried no changed-file lists,
              so scope assignment is not reported here and no pull request is shown as
              scope-matched. Unknown lists never scope-match (fail-closed) — assignment appears
              when the governor reports changed files.
            </p>
          ) : (
            <div className="mt-2 space-y-2 text-sm text-body">
              <p className="text-muted">
                Changed files reported for {scopeState.filesReported} of{" "}
                {board.pullRequests.length} queued pull requests
                {scopeState.filesUnknown > 0
                  ? ` · ${scopeState.filesUnknown} unknown (never scope-matched)`
                  : ""}
                {scopeState.filesTruncated > 0
                  ? ` · ${scopeState.filesTruncated} truncated (never scope-matched)`
                  : ""}
                .
              </p>
              <ul className="space-y-1">
                {scopeState.byLane
                  .filter((bucket) => bucket.lane.scopePaths.length > 0)
                  .map((bucket) => (
                    <li key={bucket.lane.name} className="break-words">
                      <span className="font-semibold text-ink">{bucket.lane.name}</span>{" "}
                      <span className="font-mono text-muted">
                        {bucket.lane.scopePaths.join(", ")}
                      </span>{" "}
                      —{" "}
                      {bucket.prNumbers.length > 0
                        ? bucket.prNumbers.map((n) => `#${n ?? "?"}`).join(", ")
                        : "no queued pull requests assigned"}
                    </li>
                  ))}
              </ul>
              <p className="text-muted">
                Unscoped:{" "}
                {scopeState.unscoped.length > 0
                  ? scopeState.unscoped.map((n) => `#${n ?? "?"}`).join(", ")
                  : "none"}
                . A batch that starts inside a scope lane stops before a pull request from
                another lane, so each scope tests as its own queue
                {board.batch.stoppedReason === "scope_barrier"
                  ? " — the planned batch on this read stopped at that scope barrier."
                  : "."}
              </p>
            </div>
          )}
          {scopes.size > 0 ? (
            <p className="mt-3 text-xs text-muted">
              Base branches in the queue:{" "}
              {[...scopes.entries()].map(([scope, count]) => `${scope} (${count})`).join(", ")}
            </p>
          ) : null}
        </div>
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Barrier scope</h3>
          <p className="mt-2 text-sm text-muted">
            The planner&apos;s scope barrier already applies: a batch that starts inside a scope
            lane stops before another lane, so scopes test as their own queues. A stronger
            barrier — every scope waiting until all are green, for changes that must land
            together — is separate.
          </p>
          <NotWired>No all-scopes barrier switch is reported by the board and the endpoint does not accept one yet.</NotWired>
          <h3 className="mt-4 font-semibold text-ink">Batch bisection</h3>
          <p className="mt-2 text-sm text-muted">
            When a batch of {board.rules?.batchSize ?? board.batch.batchSize ?? "—"} fails its
            combined check, it splits in half and re-checks, narrowing to the one pull request that
            broke it while the rest keep moving. Live split state shows on the Queue dashboard
            when the board reports it.
          </p>
          <div aria-hidden="true" className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-body">
            <span className="rounded-full border border-line bg-panel-inset px-3 py-1">Batch</span>
            <span>→</span>
            <span className="rounded-full border border-line bg-panel-inset px-3 py-1">Half A</span>
            <span className="rounded-full border border-line bg-panel-inset px-3 py-1">Half B</span>
            <span>→</span>
            <span className="rounded-full bg-danger-soft px-3 py-1 text-danger">Culprit ejected to queue</span>
          </div>
        </div>
      </div>
    </section>
  );
}

const PROTECTION_ROWS: {
  field: MgovProtectionField;
  label: string;
  detail: string;
}[] = [
  {
    field: "requireGreenGate",
    label: "Require green gate",
    detail: "The required check must report green on the newest commit before merging. Known branch protection wins — this switch cannot weaken it.",
  },
  {
    field: "requireReviewApproval",
    label: "Require review approval",
    detail: "At least one approving review before a pull request can be planned Ready.",
  },
  {
    field: "dismissStaleApprovals",
    label: "Dismiss stale approvals",
    detail: "A new commit dismisses approvals given to the old code. Recorded here; GitHub branch protection enforces it.",
  },
  {
    field: "blockForcePush",
    label: "Block force-push to queue branches",
    detail: "Queued branches cannot be rewritten under the queue. Recorded here; GitHub branch protection enforces it.",
  },
];

function protectionSourceLine(protections: LiveCenterProtections, field: MgovProtectionField): string {
  const source = protections.sources[field];
  if (source === "branch-protection") return "branch protection (wins over this switch)";
  if (source === "github-branch-protection") return "GitHub branch protection enforces; governor records";
  if (source === "rules") return "merge rules (governor enforces)";
  return "not reported";
}

export function ProtectionsFreezes({
  board,
  busy,
  onWriteRules,
  onInvalid,
}: {
  board: LiveCenterBoardView;
  busy: boolean;
  onWriteRules: (rules: Record<string, unknown>) => void;
  onInvalid: (message: string) => void;
}) {
  const windows = board.rules?.freezeWindows ?? [];
  const required = board.rules?.requiredChecks ?? null;
  const protections = board.rules?.protections ?? null;
  const scheduled = board.rules?.scheduledFreezes ?? [];
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [scope, setScope] = useState("repo");
  const inputClass =
    "min-h-11 w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm text-body";

  function createFreeze() {
    const freeze = newScheduledFreeze({
      startsAt: startsAt ? new Date(startsAt).toISOString() : "",
      endsAt: endsAt ? new Date(endsAt).toISOString() : "",
      reason,
      scope,
    });
    const rules = freeze ? scheduledFreezeRules([...scheduled, freeze]) : null;
    if (!rules) {
      onInvalid("A scheduled freeze needs a start, an end after the start, and a reason.");
      return;
    }
    onWriteRules(rules);
    setStartsAt("");
    setEndsAt("");
    setReason("");
    setScope("repo");
  }

  function cancelFreeze(id: string) {
    const rules = scheduledFreezeRules(scheduled.filter((freeze) => freeze.id !== id));
    if (rules) onWriteRules(rules);
  }

  return (
    <section aria-label="Protections and freezes" className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-ink">Protections &amp; freezes</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Required gate:{" "}
          {required && required.length > 0 ? (
            <span className="font-mono font-semibold text-body">{required.join(", ")}</span>
          ) : (
            "discovered from branch protection — a pull request merges only when its required checks are green."
          )}
        </p>
      </div>
      <div className={LC_CARD}>
        <h3 className="font-semibold text-ink">Merge protections</h3>
        {protections ? (
          <ul className="divide-y divide-line">
            {PROTECTION_ROWS.map((row) => (
              <WiredToggle
                key={row.field}
                label={row.label}
                detail={row.detail}
                value={protections[row.field]}
                source={protectionSourceLine(protections, row.field)}
                busy={busy}
                onToggle={(value) => onWriteRules(protectionsRules(protections, row.field, value))}
              />
            ))}
          </ul>
        ) : (
          <NotWired>
            This board payload did not report protection switches, so none are shown or guessed.
          </NotWired>
        )}
      </div>
      <div className={LC_CARD}>
        <h3 className="font-semibold text-ink">Scheduled freezes</h3>
        <p className="mt-1 text-sm text-muted">
          One-off freezes hold merges (checks keep running). Scope is the whole repository or one
          base branch.
        </p>
        {scheduled.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No one-off freezes are scheduled.</p>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {scheduled.map((freeze) => (
              <li key={freeze.id} className="rounded-3xl border border-line bg-panel-inset p-4">
                <p className="font-semibold text-ink">{freeze.reason}</p>
                <p className="mt-1 text-sm text-muted">
                  {formatFreezeInstant(freeze.startsAt)} → {formatFreezeInstant(freeze.endsAt)}
                </p>
                <p className="mt-1 text-sm text-muted">
                  Scope: {freeze.scope === "repo" ? "whole repository" : `base branch ${freeze.scope}`}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => cancelFreeze(freeze.id)}
                  className={`${LC_BTN} mt-3 min-h-11`}
                >
                  Cancel freeze
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm text-body">
            Starts
            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={inputClass} />
          </label>
          <label className="text-sm text-body">
            Ends
            <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={inputClass} />
          </label>
          <label className="text-sm text-body">
            Reason
            <input type="text" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Holiday freeze" className={inputClass} />
          </label>
          <label className="text-sm text-body">
            Scope (repo or base branch)
            <input type="text" value={scope} maxLength={200} onChange={(e) => setScope(e.target.value)} className={inputClass} />
          </label>
        </div>
        <button type="button" disabled={busy} onClick={createFreeze} className={`${LC_PRIMARY} mt-3`} style={LC_PRIMARY_STYLE}>
          Schedule freeze
        </button>
        {windows.length > 0 ? (
          <>
            <h4 className="mt-5 font-semibold text-ink">Recurring freeze windows</h4>
            <ul className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {windows.map((window, index) => (
                <li key={`${window.startHHMM}-${window.endHHMM}-${index}`} className="rounded-3xl border border-line bg-panel-inset p-4">
                  <p className="font-semibold text-ink">{freezeWindowLine(window)}</p>
                  <p className="mt-1 text-sm text-muted">No merge-bound batches are planned while this window is in force.</p>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {board.summary.frozen && board.summary.frozenUntil ? (
          <p className="mt-3 text-sm text-warning">In force now — merges resume at {formatFreezeInstant(board.summary.frozenUntil)}.</p>
        ) : board.summary.nextFreezeAt ? (
          <p className="mt-3 text-sm text-muted">Next freeze starts {formatFreezeInstant(board.summary.nextFreezeAt)}.</p>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Enforcement ruleset</h3>
          <p className="mt-2 text-sm text-muted">Install a GitHub ruleset so only the Governor can merge to the default branch.</p>
          <button type="button" disabled aria-disabled="true" title="Not wired yet — no ruleset-install endpoint exists yet." className="mt-3 inline-flex min-h-11 cursor-not-allowed items-center rounded-xl border border-line bg-panel-alt px-4 py-2 text-sm font-semibold text-muted opacity-70">
            Install enforcement ruleset — not wired yet
          </button>
        </div>
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Org policies</h3>
          <NotWired>Organisation-wide policy inheritance is not reported by the board yet.</NotWired>
        </div>
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Comment commands</h3>
          <NotWired>Queue commands from pull-request comments are not wired yet; use this console.</NotWired>
        </div>
      </div>
    </section>
  );
}

export function ActivityLog({ decisions }: { decisions: MgovDecisionRow[] }) {
  const [category, setCategory] = useState<MgovDecisionCategory>("all");
  const [query, setQuery] = useState("");
  const visible = filterDecisions(decisions, category, query);
  const countFor = (id: MgovDecisionCategory) =>
    filterDecisions(decisions, id, "").length;
  return (
    <section aria-label="Activity log" className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-ink">Activity log</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Governor decisions for this repository, newest first — who acted, why, and for
          settings changes exactly what changed, before and after. Nothing here is gated
          behind a plan.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter activity by type">
        {MGOV_DECISION_CATEGORIES.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={category === entry.id}
            onClick={() => setCategory(entry.id)}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition ${
              category === entry.id
                ? "border-transparent text-white"
                : "border-line bg-panel text-body hover:bg-panel-alt"
            }`}
            style={category === entry.id ? LC_PRIMARY_STYLE : undefined}
          >
            {entry.label}
            <span className={category === entry.id ? "text-white/80" : "text-muted"}>
              {countFor(entry.id)}
            </span>
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="activity-search" className="text-sm font-medium text-ink">
          Search activity
        </label>
        <input
          id="activity-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by pull request #, actor, reason, or setting…"
          className="mt-1 min-h-11 w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm text-ink placeholder:text-muted"
        />
      </div>
      <div className={LC_PANEL}>
        <p className="text-xs text-muted" aria-live="polite">
          Showing {visible.length} of {decisions.length} recorded{" "}
          {decisions.length === 1 ? "entry" : "entries"}.
        </p>
        {decisions.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            No decisions recorded yet for this repository. Entries appear here as the Governor acts —
            nothing is back-filled.
          </p>
        ) : visible.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            No entries match this filter and search. Clear the search or choose All events to
            see the full log.
          </p>
        ) : (
          <ul className="mt-1 divide-y divide-line">
            {visible.map((decision, index) => (
              <li key={`${decision.ts ?? ""}-${index}`} className="py-3">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                    {decision.action ?? "decision"}
                  </span>
                  {decision.pr ? <span className="font-mono text-sm font-semibold text-ink">#{decision.pr}</span> : null}
                  <span className="min-w-0 flex-1 basis-64 break-words text-sm text-body">
                    {decision.reason || "No reason recorded."}
                  </span>
                  <span className="text-xs text-muted">
                    {decision.ts ? `${formatFreezeInstant(decision.ts)} · ${formatRelativeTime(decision.ts)}` : "time not recorded"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {decision.actor
                    ? `By ${decision.actor}`
                    : decision.action === "rules_updated"
                      ? "Actor not recorded for this entry."
                      : "By the Governor"}
                  {decision.repo ? ` · ${decision.repo}` : ""}
                </p>
                {decision.settingsDiff && decision.settingsDiff.length > 0 ? (
                  <details className="mt-2 rounded-xl border border-line bg-panel-inset px-3 py-2">
                    <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-ink">
                      Settings changed ({decision.settingsDiff.length}) — before and after
                    </summary>
                    <ul className="divide-y divide-line">
                      {decision.settingsDiff.map((entry) => (
                        <li
                          key={entry.field}
                          className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[10rem_1fr_1fr] sm:gap-3"
                        >
                          <span className="text-sm font-medium text-ink">
                            {settingsFieldLabel(entry.field)}
                          </span>
                          <span className="min-w-0 break-words rounded-lg bg-danger-soft px-2.5 py-1.5 font-mono text-xs text-body">
                            <span className="font-sans font-semibold">Before: </span>
                            {formatSettingsValue(entry.before)}
                          </span>
                          <span className="min-w-0 break-words rounded-lg bg-success-soft px-2.5 py-1.5 font-mono text-xs text-body">
                            <span className="font-sans font-semibold">After: </span>
                            {formatSettingsValue(entry.after)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : decision.action === "rules_updated" ? (
                  <p className="mt-1 text-xs text-muted">
                    {decision.settingsDiff
                      ? "Saved with no effective change — every setting kept its previous value."
                      : "Before and after were not recorded for this entry; newer settings changes show the full diff here."}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Flaky-check engine</h3>
          <NotWired>Flaky-check detection is not reported by the board yet; failing checks name themselves on each pull-request row.</NotWired>
        </div>
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Slack notifications</h3>
          <NotWired>No Slack integration is wired yet.</NotWired>
        </div>
        <div className={LC_CARD}>
          <h3 className="font-semibold text-ink">Queue API</h3>
          <NotWired>No customer Queue API keys are issued yet; this console is the control surface.</NotWired>
        </div>
      </div>
    </section>
  );
}

function conflictWhy(why: string): string {
  if (why === "changed_by_both_sides") return "changed by both sides — needs a person";
  if (why === "no_overlap_with_batch") return "no overlap with the batch — retries after eject";
  return why || "no reason reported";
}

export function ConflictResolution({ board }: { board: LiveCenterBoardView }) {
  const conflicts = board.pullRequests.filter(
    (pr) => pr.mergeableState === "dirty" || pr.conflict !== null,
  );
  const shapes = [
    { name: "Lockfiles", detail: "package-lock, yarn.lock, Cargo.lock and friends — regenerated, then re-gated." },
    { name: "Changelogs", detail: "Append-only entries from both sides kept, in date order, then re-gated." },
    { name: "Generated files", detail: "Regenerated from source instead of hand-merged, then re-gated." },
  ];
  return (
    <section aria-label="Conflict resolution" className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-ink">Conflict resolution</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Mechanical shapes only — lockfiles, changelogs, generated files — always re-gated after
          resolution. Anything semantic goes to a person; the Governor never guesses at meaning.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {shapes.map((shape) => (
          <div key={shape.name} className={LC_CARD}>
            <h3 className="font-semibold text-ink">{shape.name}</h3>
            <p className="mt-2 text-sm text-muted">{shape.detail}</p>
            <NotWired>Automatic resolution is not wired yet — conflicts wait for the author today.</NotWired>
          </div>
        ))}
      </div>
      <div className={LC_PANEL}>
        <h3 className="font-semibold text-ink">Conflicts in the queue now</h3>
        {conflicts.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No queued pull request has merge conflicts on the latest board read.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {conflicts.map((pr) => (
              <li key={pr.number ?? pr.title} className="py-3">
                <a href={githubPrUrl(board.repoLabel, pr.number)} target="_blank" rel="noreferrer" className="break-words font-semibold text-ink underline-offset-2 hover:underline">
                  #{pr.number ?? "—"} {pr.title}
                </a>
                <span className="ml-2 rounded-full bg-danger-soft px-3 py-1 text-xs font-semibold text-danger">Conflicts</span>
                {pr.conflict ? (
                  <div className="mt-2 space-y-2">
                    <p className="text-sm text-body">
                      Strategy: <span className="font-semibold text-ink">{pr.conflict.strategy}</span>
                      {pr.conflict.admissionBlocker ? " · admission blocked" : ""}
                      {pr.conflict.autoResolution
                        ? " · automatic resolution reported"
                        : " · no automatic resolution — nothing here pretends to resolve it"}
                      {pr.conflict.reason ? ` · ${pr.conflict.reason}` : ""}
                    </p>
                    {pr.conflict.filesKnown ? (
                      <>
                        <p className="text-sm text-muted">
                          {pr.conflict.overlappingFiles ?? 0} overlapping file
                          {pr.conflict.overlappingFiles === 1 ? "" : "s"} of{" "}
                          {pr.conflict.perFile.length} changed:
                        </p>
                        <ul className="space-y-1">
                          {pr.conflict.perFile.map((file) => (
                            <li key={file.path} className="flex flex-wrap items-center gap-2 break-all text-sm text-body">
                              <span className="font-mono">{file.path}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                  file.strategy === "manual"
                                    ? "bg-danger-soft text-danger"
                                    : "bg-warning-soft text-warning"
                                }`}
                              >
                                {file.strategy === "manual"
                                  ? "Manual"
                                  : file.strategy === "retry_after_eject"
                                    ? "Retry after eject"
                                    : file.strategy}
                              </span>
                              <span className="text-muted">{conflictWhy(file.why)}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <p className="text-sm text-muted">
                        File overlap is unknown on this board read (a changed-file list was not
                        reported), so no per-file claim is made — this one waits for its author to
                        resolve and push.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-muted">
                    This board payload carried no per-file conflict strategy for this pull
                    request, so none is shown or guessed. It waits for its author to resolve and
                    push.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
