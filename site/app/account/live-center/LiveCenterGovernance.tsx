"use client";

// Merge Governance inside the Live Center (owner order Dec 21, 2026:
// one home, not its own page). These panels carry every capability
// the standalone Merge Governance page had — connect GitHub, pick a
// repository, Enable with one click, pause/resume merges, batch
// size, gate checks, scheduled freezes, latest decisions, and the
// seats & billing panel — in the Live Center's own design language.
// The board component owns every read and write; these panels only
// render what they are given and report clicks back. After every
// write the board is re-read and rendered as reported — never a
// blind flip.

import Link from "next/link";
import { useState } from "react";
import type {
  GitHubBindingsRepository,
  GitHubBindingsView,
} from "@/app/account/core/github-auto-run";
import { githubInstallStartUrl } from "@/app/account/core/github-install";
import {
  formatFreezeInstant,
  type LiveCenterBoardView,
} from "@/app/account/core/live-center";
import {
  batchSizeRules,
  browserTimeZone,
  buildEnableRequest,
  freezeWindowLine,
  governanceState,
  pauseRules,
  repositoryPanelStartsExpanded,
  resumeRules,
  type MgovDecisionRow,
  type MgovSeatMode,
  type MgovSeatsView,
  type MgovSelectedRepo,
} from "@/app/account/core/merge-governance-account";
import { LC_BTN, LC_PANEL } from "@/app/account/live-center/LiveCenterPrRows";

const PRIMARY_BTN =
  "inline-block rounded-xl bg-accent-solid px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60";
const INPUT =
  "rounded-xl border border-line bg-panel-inset px-4 py-2 text-sm text-ink outline-none focus:border-accent";

export function RepositoryPanel({
  apiBase,
  bindings,
  selected,
  busy,
  connectBusy,
  connectFailed,
  boardPaused = false,
  onConnect,
  onSelect,
  onEnable,
}: {
  apiBase: string;
  bindings: GitHubBindingsView | null;
  selected: MgovSelectedRepo | null;
  busy: boolean;
  connectBusy: boolean;
  connectFailed: boolean;
  boardPaused?: boolean;
  onConnect: () => void;
  onSelect: (fullName: string) => void;
  onEnable: (repository: GitHubBindingsRepository) => void;
}) {
  // Null means "use the first-run default": expanded until a
  // repository is enabled, then the slim bar. Once the customer
  // presses Show/Hide, their choice wins for this page view.
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null);
  const expanded = expandedOverride ?? repositoryPanelStartsExpanded(bindings, selected);
  const selectedRepository =
    bindings?.repositories.find((repository) => repository.fullName === selected?.fullName) ?? null;

  const stateBadges = (repository: GitHubBindingsRepository | null) => {
    if (!repository) return null;
    return (
      <>
        {repository.governanceEnabled ? (
          <span className="rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success">
            Governed
          </span>
        ) : (
          <span className="rounded-full bg-panel-alt px-3 py-1 text-xs font-semibold text-muted">
            Not enabled
          </span>
        )}
        {repository.paused || (boardPaused && repository.fullName === selected?.fullName) ? (
          <span className="rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-warning">
            Paused
          </span>
        ) : null}
      </>
    );
  };

  return (
    <section
      aria-label="Repositories"
      className="mt-5 rounded-3xl border border-line bg-panel px-4 py-3 sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Repository</p>
          {/* Slim bar always carries the repo name + Governed/Paused
              state (owner order Dec 21, 2026) — never a nameless bar. */}
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="min-w-0 break-all font-mono font-bold text-ink">
              {selected?.fullName ?? "No repository selected"}
            </span>
            {stateBadges(selectedRepository)}
          </div>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="live-center-repositories"
          onClick={() => setExpandedOverride(!expanded)}
          className={LC_BTN}
        >
          {expanded ? "Hide repositories" : "Show repositories"}
        </button>
      </div>

      {expanded ? (
        <div id="live-center-repositories" className="mt-4 border-t border-line pt-4">
          {bindings === null ? (
            <p className="text-sm text-muted">Loading your connected repositories…</p>
          ) : !bindings.connected ? (
            <>
              <p className="text-sm text-body">No GitHub account is connected yet.</p>
              <p className="mt-1 max-w-3xl text-sm text-muted">
                Connect GitHub, pick the repositories to govern, and press Enable — pull requests
                then enter your queue automatically under your own settings. No labels to add, no
                configuration files to edit.
              </p>
              <button type="button" disabled={connectBusy} onClick={onConnect} className={`${PRIMARY_BTN} mt-4`}>
                {connectBusy ? "Opening GitHub…" : "Connect GitHub"}
              </button>
              {connectFailed ? (
                <p className="mt-3 text-sm text-body">
                  That link could not be opened just now. You can connect with the{" "}
                  <a href={githubInstallStartUrl(apiBase)} className="font-semibold text-accent underline">
                    Install the SolveLang app
                  </a>{" "}
                  button instead — it does the same job.
                </p>
              ) : null}
            </>
          ) : (
            <>
              {bindings.accounts.map((account) => (
                <p key={account.login} className="text-sm text-body">
                  Connected GitHub account: <span className="font-bold text-ink">{account.login}</span>
                </p>
              ))}
              {bindings.repositories.length === 0 ? (
                <p className="mt-2 text-sm text-body">
                  Your GitHub account is connected, but no repositories are available to govern yet.
                  Install the SolveLang app on the repositories you want governed, then come back
                  here.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {bindings.repositories.map((repository) => {
                    const request = buildEnableRequest(repository);
                    const isSelected = selected?.fullName === repository.fullName;
                    return (
                      <li
                        key={repository.fullName}
                        className={`rounded-2xl border p-4 ${isSelected ? "border-accent bg-accent-soft" : "border-line bg-panel-inset"}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => onSelect(repository.fullName)}
                            aria-pressed={isSelected}
                            className="text-left font-mono font-bold text-ink hover:underline"
                          >
                            {repository.fullName}
                          </button>
                          <div className="flex flex-wrap items-center gap-2">
                            {stateBadges(repository)}
                            {!repository.governanceEnabled && request ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onEnable(repository)}
                                className={PRIMARY_BTN}
                              >
                                {busy && isSelected ? "Enabling…" : "Enable"}
                              </button>
                            ) : !repository.governanceEnabled ? (
                              <span className="text-sm text-muted">
                                Connect through a GitHub installation to enable
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <p className="mt-1 text-sm text-muted">
                          {isSelected
                            ? "Showing this repository in the tabs below."
                            : repository.governanceEnabled
                              ? repository.paused
                                ? "Governed and paused — select it to resume merges or change its settings."
                                : "Governed — select it to see its queue, statistics, and controls."
                              : "Press Enable and its pull requests enter your queue automatically."}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

export function QueueControls({
  board,
  decisions,
  busy,
  onWriteRules,
  onInvalidBatch,
  variant = "full",
}: {
  board: LiveCenterBoardView;
  decisions: MgovDecisionRow[];
  busy: boolean;
  onWriteRules: (rules: Record<string, unknown>) => void;
  onInvalidBatch: () => void;
  variant?: "full" | "overview";
}) {
  const state = governanceState(board);
  // Seeded from the reported rules; the parent remounts this panel
  // (key on repository + reported batch size) after a save, so the
  // input always shows what the board reports, never a blind flip.
  const [batchRaw, setBatchRaw] = useState(
    board.rules ? String(board.rules.batchSize) : "",
  );

  function saveBatchSize() {
    const rules = batchSizeRules(Number.parseInt(batchRaw, 10));
    if (!rules) {
      onInvalidBatch();
      return;
    }
    onWriteRules(rules);
  }

  const statePanel = (
    <div className={LC_PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-body">
          {state.kind === "paused" ? (
            <>
              Merges are <strong className="text-ink">paused</strong> — nothing merges until
              SolveLang resumes them.
            </>
          ) : state.kind === "frozen" ? (
            <>
              Merges are <strong className="text-ink">frozen</strong> until{" "}
              {formatFreezeInstant(state.frozenUntil)} — no batches are planned while the
              freeze is in force.
            </>
          ) : (
            <>
              Merges are <strong className="text-ink">active</strong> — ready pull requests
              merge in batches of {board.rules?.batchSize ?? "—"}.
            </>
          )}
        </p>
        {state.kind === "active" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onWriteRules(pauseRules(browserTimeZone()))}
            className={PRIMARY_BTN}
          >
            Pause merges
          </button>
        ) : state.kind === "frozen" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onWriteRules(resumeRules())}
            className={PRIMARY_BTN}
          >
            Resume merges
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-muted">
        Pause merges stops the queue itself. The Pause and Freeze buttons in the header only
        stop this page from refreshing — they never touch the queue.
      </p>
    </div>
  );

  const batchPanel = (
    <div className={LC_PANEL}>
      <h3 className="font-semibold text-ink">Batch size</h3>
      <p className="mt-1 text-sm text-muted">
        How many pull requests may merge in one batch.
      </p>
      <div className="mt-3 flex items-center gap-2">
        <input
          aria-label="Batch size"
          inputMode="numeric"
          value={batchRaw}
          onChange={(event) => setBatchRaw(event.target.value)}
          className={`${INPUT} w-24`}
        />
        <button type="button" disabled={busy} onClick={saveBatchSize} className={PRIMARY_BTN}>
          Save
        </button>
      </div>
    </div>
  );

  if (variant === "overview") {
    return (
      <div aria-label="One-click queue controls" className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-accent">
          One-click queue controls
        </h3>
        {statePanel}
        {batchPanel}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {statePanel}

      <div className="grid gap-4 md:grid-cols-2">
        {batchPanel}
        <div className={LC_PANEL}>
          <h3 className="font-semibold text-ink">Gate checks</h3>
          {board.rules?.requiredChecks && board.rules.requiredChecks.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-body">
              {board.rules.requiredChecks.map((check) => (
                <li key={check} className="font-mono">
                  {check}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-body">
              Discovered from your branch protection — a pull request merges only when its
              required checks are green.
            </p>
          )}
          <h3 className="mt-4 font-semibold text-ink">Scheduled freezes</h3>
          {board.rules && board.rules.freezeWindows.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-body">
              {board.rules.freezeWindows.map((window, index) => (
                <li key={`${window.startHHMM}-${window.endHHMM}-${index}`}>
                  {freezeWindowLine(window)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-body">
              No freezes are scheduled. Merges run whenever the queue is ready.
            </p>
          )}
        </div>
      </div>

      {decisions.length > 0 ? (
        <div className={LC_PANEL}>
          <h3 className="font-semibold text-ink">Latest decisions</h3>
          <ul className="mt-3 space-y-2 text-sm text-body">
            {decisions.slice(0, 10).map((decision, index) => (
              <li key={`${decision.ts ?? ""}-${index}`}>
                <span className="font-semibold text-ink">{decision.action ?? "decision"}</span>
                {decision.reason ? ` — ${decision.reason}` : ""}
                {decision.ts ? (
                  <span className="text-muted"> · {formatFreezeInstant(decision.ts)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function SeatsPanel({
  seats,
  busy,
  seatNotice,
  onMode,
  onInvite,
  onAccept,
}: {
  seats: MgovSeatsView | null;
  busy: boolean;
  seatNotice: string;
  onMode: (mode: MgovSeatMode) => void;
  onInvite: (raw: string) => Promise<boolean>;
  onAccept: (raw: string) => Promise<boolean>;
}) {
  const [inviteRaw, setInviteRaw] = useState("");
  const [acceptAccountRaw, setAcceptAccountRaw] = useState("");

  return (
    <section aria-label="Seats and billing" className={LC_PANEL}>
      <h2 className="text-lg font-bold text-ink">Seats &amp; billing</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
        Published Merge Governance seat plans: Indie $19 per developer/mo · Regular $20 per
        developer/mo ($240/yr) · Plus $50 per developer/mo ($600/yr). Checkout shows the exact
        plan and total before payment; adding seats to an existing subscription prorates that
        subscription&apos;s plan.
      </p>
      {seats ? (
        <>
          <p className="mt-2 text-sm text-body">
            {seats.purchasedSeats} purchased · {seats.activeSeats} active · {seats.availableSeats}{" "}
            available.{" "}
            <Link
              href="/account/merge-governance-checkout/"
              className="font-semibold text-accent underline"
            >
              Buy or add seats
            </Link>
          </p>

          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Billing mode
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["manual", "automatic"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={seats.mode === mode}
                disabled={busy || seats.mode === mode}
                onClick={() => onMode(mode)}
                className={
                  seats.mode === mode
                    ? "rounded-xl bg-accent-solid px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    : `${LC_BTN} disabled:opacity-60`
                }
              >
                {mode === "manual" ? "Manual" : "Automatic"}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">
            {seats.mode === "manual"
              ? "Manual: you buy seats first, then invite each developer. A seat activates when they accept — only against a purchased seat."
              : "Automatic: the first time a developer connected through your GitHub access uses Merge Governance, a seat is added and billed automatically."}
          </p>

          <label htmlFor="mgov-seat-invite" className="mt-6 block text-sm font-semibold text-ink">
            Invite a developer
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="mgov-seat-invite"
              value={inviteRaw}
              onChange={(event) => setInviteRaw(event.target.value)}
              placeholder="Email or GitHub username"
              autoComplete="off"
              className={`${INPUT} min-w-64 flex-1`}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void onInvite(inviteRaw).then((ok) => {
                  if (ok) setInviteRaw("");
                });
              }}
              className={PRIMARY_BTN}
            >
              Invite
            </button>
          </div>
          <p className="mt-2 text-sm text-muted">
            In manual mode the invitation activates against a purchased seat when they accept.
          </p>

          {seats.members.length > 0 ? (
            <ul className="mt-5 space-y-2">
              {seats.members.map((member) => (
                <li
                  key={member.identity}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel-inset px-4 py-3"
                >
                  <span className="font-mono text-sm text-ink">{member.identity}</span>
                  <span
                    className={
                      member.state === "active"
                        ? "rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success"
                        : "rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-warning"
                    }
                  >
                    {member.state === "active" ? "Active" : "Invited"}
                  </span>
                  <span className="text-sm text-muted">
                    {member.source === "automatic"
                      ? "Automatic — billed at subscription"
                      : member.source === "manual"
                        ? "Invited by you"
                        : ""}
                  </span>
                  <span className="ml-auto text-sm text-muted">
                    {member.state === "active"
                      ? member.activatedAt
                        ? `active ${member.activatedAt.slice(0, 10)}`
                        : ""
                      : member.invitedAt
                        ? `invited ${member.invitedAt.slice(0, 10)}`
                        : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">No invitations or active seats yet.</p>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm text-body">
          Seat billing is not enabled on this account yet.{" "}
          <Link
            href="/account/merge-governance-checkout/"
            className="font-semibold text-accent underline"
          >
            See plans and checkout
          </Link>
        </p>
      )}

      <div className="mt-8 border-t border-line pt-6">
        <h3 className="font-bold text-ink">Invited by another account?</h3>
        <p className="mt-2 text-sm text-muted">
          Enter the purchaser&apos;s account ID. Your seat activates against their purchased seats
          under the email you signed in with.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            id="mgov-seat-accept"
            value={acceptAccountRaw}
            onChange={(event) => setAcceptAccountRaw(event.target.value)}
            placeholder="acct_…"
            aria-label="Purchaser account ID"
            autoComplete="off"
            className={`${INPUT} min-w-64 flex-1 font-mono`}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void onAccept(acceptAccountRaw).then((ok) => {
                if (ok) setAcceptAccountRaw("");
              });
            }}
            className={PRIMARY_BTN}
          >
            Accept invitation
          </button>
        </div>
      </div>

      {seatNotice ? (
        <p role="status" className="mt-5 rounded-xl bg-success-soft p-4 text-sm text-success">
          {seatNotice}
        </p>
      ) : null}
    </section>
  );
}
