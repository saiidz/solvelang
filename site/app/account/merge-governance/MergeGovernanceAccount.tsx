"use client";

// Merge Governance in your account (Phase A): connect GitHub, pick
// the repositories to govern, Enable with one click, then work the
// queue from here — Queued / Merged / Dequeued views, pause and
// resume, batch size, and the gate checks in force. Every read and
// write goes through the tenant-scoped customer proxy
// (/customer/merge-governance/*); the tenant is this session's
// account, never anything the browser sends. After every write the
// board is re-read and rendered as reported — never a blind flip.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  CustomerApiError,
  customerApi,
  normalizeApiBase,
  type CustomerDashboard,
} from "@/app/account/core/customer-api";
import {
  buildAcceptRequest,
  buildEnableRequest,
  buildInviteRequest,
  buildModeRequest,
  batchSizeRules,
  browserTimeZone,
  freezeWindowLine,
  governanceState,
  pauseRules,
  queueSections,
  resumeRules,
  seatSummaryView,
  splitRepoFullName,
  type MgovSeatMode,
  type MgovSeatsView,
} from "@/app/account/core/merge-governance-account";
import {
  normalizeGitHubBindings,
  NOT_CONNECTED_BINDINGS,
  type GitHubBindingsRepository,
  type GitHubBindingsView,
} from "@/app/account/core/github-auto-run";
import { githubInstallStartUrl } from "@/app/account/core/github-install";
import {
  describeFreezeWindow,
  formatFreezeInstant,
  normalizeLiveCenterBoard,
  type LiveCenterBoardView,
} from "@/app/account/core/live-center";

const API_BASE = normalizeApiBase(process.env.NEXT_PUBLIC_API_ACCESS_BASE_URL);

type Screen = "loading" | "signed-out" | "ready";
type QueueTab = "queued" | "merged" | "dequeued";

type SelectedRepo = { owner: string; repo: string; fullName: string };

type DecisionRow = {
  ts?: string;
  action?: string;
  repo?: string;
  reason?: string;
  pr?: number;
};

const cardClass = "rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl";
const primaryButtonClass =
  "rounded-xl bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-200 disabled:opacity-60";
const ghostButtonClass =
  "rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/5 disabled:opacity-60";

function errorBox(error: unknown, fallback: string): { message: string; details: string[] } {
  if (error instanceof CustomerApiError) {
    return { message: error.message, details: error.details ?? [] };
  }
  return { message: fallback, details: [] };
}

export function MergeGovernanceAccount() {
  const startedRef = useRef(false);
  const [screen, setScreen] = useState<Screen>("loading");
  const [dashboard, setDashboard] = useState<CustomerDashboard | null>(null);
  const [bindings, setBindings] = useState<GitHubBindingsView | null>(null);
  const [seats, setSeats] = useState<MgovSeatsView | null>(null);
  const [inviteRaw, setInviteRaw] = useState("");
  const [acceptAccountRaw, setAcceptAccountRaw] = useState("");
  const [seatNotice, setSeatNotice] = useState("");
  const [selected, setSelected] = useState<SelectedRepo | null>(null);
  const [board, setBoard] = useState<LiveCenterBoardView | null>(null);
  const [boardError, setBoardError] = useState("");
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [tab, setTab] = useState<QueueTab>("queued");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<{ message: string; details: string[] } | null>(null);
  const [connectBusy, setConnectBusy] = useState(false);
  const [connectFailed, setConnectFailed] = useState(false);
  const [batchRaw, setBatchRaw] = useState("");

  async function loadBoard(repo: SelectedRepo) {
    setBoard(null);
    setBoardError("");
    setDecisions([]);
    try {
      const raw = await customerApi<unknown>(
        API_BASE,
        `/customer/merge-governance/board?owner=${encodeURIComponent(repo.owner)}&repo=${encodeURIComponent(repo.repo)}`,
        { method: "GET" },
      );
      const normalized = normalizeLiveCenterBoard(raw);
      setBoard(normalized);
      if (normalized.rules) setBatchRaw(String(normalized.rules.batchSize));
    } catch (caught) {
      setBoardError(
        caught instanceof CustomerApiError && caught.status === 503
          ? "Merge Governance is being switched on — your queue will appear here once it is live."
          : "Your queue could not be loaded just now. Nothing is wrong with your connection settings.",
      );
    }
    try {
      const rawDecisions = await customerApi<{ decisions?: DecisionRow[] }>(
        API_BASE,
        `/customer/merge-governance/decisions?repo=${encodeURIComponent(repo.fullName)}&limit=25`,
        { method: "GET" },
      );
      setDecisions(Array.isArray(rawDecisions?.decisions) ? rawDecisions.decisions : []);
    } catch {
      setDecisions([]);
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

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let active = true;
    (async () => {
      try {
        const account = await customerApi<CustomerDashboard>(API_BASE, "/customer/account", { method: "GET" });
        if (!active) return;
        setDashboard(account);
        setScreen("ready");
      } catch (caught) {
        if (!active) return;
        if (caught instanceof CustomerApiError && caught.status === 401) {
          setScreen("signed-out");
          return;
        }
        setScreen("signed-out");
        return;
      }
      try {
        const raw = await customerApi<unknown>(API_BASE, "/customer/github/bindings", { method: "GET" });
        if (active) setBindings(normalizeGitHubBindings(raw));
      } catch {
        if (active) setBindings(NOT_CONNECTED_BINDINGS);
      }
      try {
        const raw = await customerApi<unknown>(API_BASE, "/customer/subscriptions/merge-governance/seats", { method: "GET" });
        if (active) setSeats(seatSummaryView(raw));
      } catch {
        if (active) setSeats(null);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  async function enableRepository(repository: GitHubBindingsRepository) {
    if (!dashboard || busy) return;
    const request = buildEnableRequest(repository);
    const split = splitRepoFullName(repository.fullName);
    if (!request || !split) {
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
      const target: SelectedRepo = { owner: split.owner, repo: split.repo, fullName: repository.fullName };
      setSelected(target);
      await loadBoard(target);
    } catch (caught) {
      setActionError(errorBox(caught, "This repository could not be enabled just now."));
    } finally {
      setBusy(false);
    }
  }

  async function selectRepository(fullName: string) {
    const split = splitRepoFullName(fullName);
    if (!split) return;
    const target: SelectedRepo = { owner: split.owner, repo: split.repo, fullName };
    setSelected(target);
    setTab("queued");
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
      await loadBoard(selected);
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

  async function inviteSeat() {
    if (!dashboard || busy) return;
    const request = buildInviteRequest(inviteRaw);
    if (!request) {
      setActionError({ message: "Enter an email address or a GitHub username to invite.", details: [] });
      return;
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
      setInviteRaw("");
      await loadSeats();
    } catch (caught) {
      setActionError(errorBox(caught, "That invitation could not be sent just now."));
    } finally {
      setBusy(false);
    }
  }

  async function acceptInvite() {
    if (!dashboard || busy) return;
    const request = buildAcceptRequest(acceptAccountRaw);
    if (!request) {
      setActionError({ message: "Enter the purchaser's account ID (acct_…) to accept against.", details: [] });
      return;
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
      setAcceptAccountRaw("");
      await loadSeats();
    } catch (caught) {
      setActionError(errorBox(caught, "That invitation could not be accepted just now."));
    } finally {
      setBusy(false);
    }
  }

  async function saveBatchSize() {
    const parsed = Number.parseInt(batchRaw, 10);
    const rules = batchSizeRules(parsed);
    if (!rules) {
      setActionError({ message: `Batch size must be a whole number between 1 and 50.`, details: [] });
      return;
    }
    await writeRules(rules);
  }

  if (screen === "loading") {
    return (
      <main className="min-h-screen bg-slate-950 px-6 py-16 text-white">
        <div className="mx-auto max-w-6xl">
          <p className="text-slate-300">Loading Merge Governance…</p>
        </div>
      </main>
    );
  }

  if (screen === "signed-out") {
    return (
      <main className="min-h-screen bg-slate-950 px-6 py-16 text-white">
        <div className="mx-auto max-w-5xl">
          <section className={cardClass}>
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-cyan-300">Merge Governance</p>
            <h1 className="mt-3 text-4xl font-bold">Sign in to govern your merges</h1>
            <p className="mt-4 text-slate-300">
              Your queue, your settings, your seats — all inside your own account. Sign in to continue.
            </p>
            <Link
              href="/account/api-keys/"
              className="mt-8 flex w-full items-center justify-center rounded-xl bg-cyan-300 px-5 py-3 font-bold text-slate-950 hover:bg-cyan-200"
            >
              Sign in
            </Link>
          </section>
        </div>
      </main>
    );
  }

  const sections = board ? queueSections(board) : null;
  const state = board ? governanceState(board) : null;
  const tabButton = (id: QueueTab, label: string, count: number) => (
    <button
      key={id}
      type="button"
      aria-pressed={tab === id}
      onClick={() => setTab(id)}
      className={
        tab === id
          ? "rounded-xl bg-cyan-300 px-3 py-2 text-sm font-semibold text-slate-950"
          : "rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/5"
      }
    >
      {label} ({count})
    </button>
  );

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-12 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="border-b border-white/10 pb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-cyan-300">Merge Governance</p>
          <h1 className="mt-2 text-4xl font-bold">Your merge queue, governed</h1>
          <p className="mt-2 max-w-3xl text-slate-400">
            Connect GitHub, pick the repositories to govern, and press Enable — pull requests then enter your
            queue automatically under your own settings. No labels to add, no configuration files to edit.
          </p>
          {seats ? (
            <p className="mt-3 text-sm text-slate-300">
              Seats: {seats.purchasedSeats} purchased · {seats.activeSeats} active · {seats.availableSeats} available.{" "}
              <Link href="/account/merge-governance-checkout/" className="font-semibold text-cyan-300 underline">
                Manage seats and billing
              </Link>
            </p>
          ) : null}
        </header>

        {actionError ? (
          <div role="alert" className="mt-6 rounded-xl bg-red-400/10 p-4 text-sm text-red-200">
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

        <section className={`${cardClass} mt-8`}>
          <h2 className="text-2xl font-bold">Seats &amp; billing</h2>
          {seats ? (
            <>
              <p className="mt-3 text-slate-300">
                {seats.purchasedSeats} purchased · {seats.activeSeats} active · {seats.availableSeats} available.{" "}
                <Link href="/account/merge-governance-checkout/" className="font-semibold text-cyan-300 underline">
                  Buy or add seats
                </Link>
              </p>

              <p className="mt-6 text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">Billing mode</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={seats.mode === "manual"}
                  disabled={busy || seats.mode === "manual"}
                  onClick={() => void setSeatMode("manual")}
                  className={
                    seats.mode === "manual"
                      ? "rounded-xl bg-cyan-300 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-60"
                      : "rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-60"
                  }
                >
                  Manual
                </button>
                <button
                  type="button"
                  aria-pressed={seats.mode === "automatic"}
                  disabled={busy || seats.mode === "automatic"}
                  onClick={() => void setSeatMode("automatic")}
                  className={
                    seats.mode === "automatic"
                      ? "rounded-xl bg-cyan-300 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-60"
                      : "rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-60"
                  }
                >
                  Automatic
                </button>
              </div>
              <p className="mt-2 text-sm text-slate-400">
                {seats.mode === "manual"
                  ? "Manual: you buy seats first, then invite each developer. A seat activates when they accept — only against a purchased seat."
                  : "Automatic: the first time a developer connected through your GitHub access uses Merge Governance, a seat is added and billed automatically."}
              </p>

              <label htmlFor="mgov-seat-invite" className="mt-6 block text-sm font-semibold text-slate-200">
                Invite a developer
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  id="mgov-seat-invite"
                  value={inviteRaw}
                  onChange={(event) => setInviteRaw(event.target.value)}
                  placeholder="Email or GitHub username"
                  autoComplete="off"
                  className="min-w-64 flex-1 rounded-xl border border-white/15 bg-black/20 px-4 py-2 text-sm text-white outline-none focus:border-cyan-300"
                />
                <button type="button" disabled={busy} onClick={() => void inviteSeat()} className={primaryButtonClass}>
                  Invite
                </button>
              </div>
              <p className="mt-2 text-sm text-slate-400">
                In manual mode the invitation activates against a purchased seat when they accept.
              </p>

              {seats.members.length > 0 ? (
                <ul className="mt-5 space-y-2">
                  {seats.members.map((member) => (
                    <li
                      key={member.identity}
                      className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-black/10 px-4 py-3"
                    >
                      <span className="font-mono text-sm">{member.identity}</span>
                      <span
                        className={
                          member.state === "active"
                            ? "rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-200"
                            : "rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200"
                        }
                      >
                        {member.state === "active" ? "Active" : "Invited"}
                      </span>
                      <span className="text-sm text-slate-400">
                        {member.source === "automatic"
                          ? "Automatic — billed at subscription"
                          : member.source === "manual"
                            ? "Invited by you"
                            : ""}
                      </span>
                      <span className="ml-auto text-sm text-slate-400">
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
                <p className="mt-4 text-slate-400">No invitations or active seats yet.</p>
              )}
            </>
          ) : (
            <p className="mt-3 text-slate-300">
              Seat billing is not enabled on this account yet.{" "}
              <Link href="/account/merge-governance-checkout/" className="font-semibold text-cyan-300 underline">
                See plans and checkout
              </Link>
            </p>
          )}

          <div className="mt-8 border-t border-white/10 pt-6">
            <h3 className="text-lg font-bold">Invited by another account?</h3>
            <p className="mt-2 text-sm text-slate-400">
              Enter the purchaser&apos;s account ID. Your seat activates against their purchased seats under the
              email you signed in with.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                id="mgov-seat-accept"
                value={acceptAccountRaw}
                onChange={(event) => setAcceptAccountRaw(event.target.value)}
                placeholder="acct_…"
                aria-label="Purchaser account ID"
                autoComplete="off"
                className="min-w-64 flex-1 rounded-xl border border-white/15 bg-black/20 px-4 py-2 font-mono text-sm text-white outline-none focus:border-cyan-300"
              />
              <button type="button" disabled={busy} onClick={() => void acceptInvite()} className={primaryButtonClass}>
                Accept invitation
              </button>
            </div>
          </div>

          {seatNotice ? (
            <p role="status" className="mt-5 rounded-xl bg-emerald-400/10 p-4 text-sm text-emerald-200">
              {seatNotice}
            </p>
          ) : null}
        </section>

        <section className={`${cardClass} mt-8`}>
          <h2 className="text-2xl font-bold">Repositories</h2>
          {bindings === null ? (
            <p className="mt-4 text-slate-300">Loading your connected repositories…</p>
          ) : !bindings.connected ? (
            <>
              <p className="mt-4 text-slate-300">No GitHub account is connected yet.</p>
              <button
                type="button"
                disabled={connectBusy}
                onClick={() => void connectGitHub()}
                className={`${primaryButtonClass} mt-6`}
              >
                {connectBusy ? "Opening GitHub…" : "Connect GitHub"}
              </button>
              {connectFailed ? (
                <p className="mt-4 text-sm text-slate-300">
                  That link could not be opened just now. You can connect with the{" "}
                  <a href={githubInstallStartUrl(API_BASE)} className="font-semibold text-cyan-300 underline">
                    Install the SolveLang app
                  </a>{" "}
                  button instead — it does the same job.
                </p>
              ) : null}
            </>
          ) : (
            <>
              {bindings.accounts.map((account) => (
                <p key={account.login} className="mt-4 text-slate-300">
                  Connected GitHub account: <span className="font-bold text-white">{account.login}</span>
                </p>
              ))}
              {bindings.repositories.length === 0 ? (
                <p className="mt-4 text-slate-300">
                  Your GitHub account is connected, but no repositories are available to govern yet. Install the
                  SolveLang app on the repositories you want governed, then come back here.
                </p>
              ) : (
                <ul className="mt-6 space-y-3">
                  {bindings.repositories.map((repository) => {
                    const request = buildEnableRequest(repository);
                    const isSelected = selected?.fullName === repository.fullName;
                    return (
                      <li key={repository.fullName} className="rounded-2xl border border-white/10 bg-black/10 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => void selectRepository(repository.fullName)}
                            className="font-mono font-bold text-left hover:underline"
                          >
                            {repository.fullName}
                          </button>
                          <div className="flex items-center gap-2">
                            {isSelected && board ? (
                              <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                                Governed
                              </span>
                            ) : null}
                            {request ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void enableRepository(repository)}
                                className={primaryButtonClass}
                              >
                                {busy && isSelected ? "Enabling…" : "Enable"}
                              </button>
                            ) : (
                              <span className="text-sm text-slate-400">Connect through a GitHub installation to enable</span>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 text-sm text-slate-300">
                          {isSelected
                            ? "Governed — its queue and settings are below."
                            : "Press Enable and its pull requests enter your queue automatically."}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </section>

        {selected ? (
          <section className={`${cardClass} mt-8`}>
            <h2 className="text-2xl font-bold">Queue for {selected.fullName}</h2>
            {boardError ? (
              <p className="mt-4 rounded-xl bg-amber-400/10 p-4 text-sm text-amber-100">{boardError}</p>
            ) : !board || !sections || !state ? (
              <p className="mt-4 text-slate-300">Loading your queue…</p>
            ) : (
              <>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/10 p-5">
                  <p className="text-sm text-slate-200">
                    {state.kind === "paused" ? (
                      <>Merges are <strong className="text-white">paused</strong> — nothing merges until SolveLang resumes them.</>
                    ) : state.kind === "frozen" ? (
                      <>Merges are <strong className="text-white">frozen</strong> until {formatFreezeInstant(state.frozenUntil)} — no batches are planned while the freeze is in force.</>
                    ) : (
                      <>Merges are <strong className="text-white">active</strong> — ready pull requests merge in batches of {board.rules?.batchSize ?? "—"}.</>
                    )}
                  </p>
                  {state.kind === "active" ? (
                    <button type="button" disabled={busy} onClick={() => void writeRules(pauseRules(browserTimeZone()))} className={ghostButtonClass}>
                      Pause merges
                    </button>
                  ) : state.kind === "frozen" ? (
                    <button type="button" disabled={busy} onClick={() => void writeRules(resumeRules())} className={primaryButtonClass}>
                      Resume merges
                    </button>
                  ) : null}
                </div>

                <div className="mt-6 grid gap-6 md:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-black/10 p-5">
                    <h3 className="font-semibold">Batch size</h3>
                    <p className="mt-1 text-sm text-slate-400">How many pull requests may merge in one batch.</p>
                    <div className="mt-3 flex items-center gap-2">
                      <input
                        aria-label="Batch size"
                        inputMode="numeric"
                        value={batchRaw}
                        onChange={(event) => setBatchRaw(event.target.value)}
                        className="w-24 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-cyan-300"
                      />
                      <button type="button" disabled={busy} onClick={() => void saveBatchSize()} className={primaryButtonClass}>
                        Save
                      </button>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/10 p-5">
                    <h3 className="font-semibold">Gate checks</h3>
                    {board.rules?.requiredChecks && board.rules.requiredChecks.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
                        {board.rules.requiredChecks.map((check) => (
                          <li key={check} className="font-mono">{check}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm text-slate-300">
                        Discovered from your branch protection — a pull request merges only when its required checks are green.
                      </p>
                    )}
                    <h3 className="mt-4 font-semibold">Scheduled freezes</h3>
                    {board.rules && board.rules.freezeWindows.length > 0 ? (
                      <ul className="mt-2 space-y-1 text-sm text-slate-300">
                        {board.rules.freezeWindows.map((window, index) => (
                          <li key={`${window.startHHMM}-${window.endHHMM}-${index}`}>{freezeWindowLine(window)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm text-slate-300">No freezes are scheduled. Merges run whenever the queue is ready.</p>
                    )}
                  </div>
                </div>

                <div className="mt-8 flex flex-wrap gap-2">
                  {tabButton("queued", "Queued", sections.queued.length)}
                  {tabButton("merged", "Merged", sections.merged.length)}
                  {tabButton("dequeued", "Dequeued", sections.dequeued.length)}
                </div>

                {tab === "queued" ? (
                  sections.queued.length === 0 ? (
                    <p className="mt-4 text-slate-300">Nothing is queued right now. Pull requests enter this queue automatically as they open.</p>
                  ) : (
                    <ul className="mt-4 space-y-2">
                      {sections.queued.map((pr) => (
                        <li key={`${pr.number ?? pr.title}-${pr.headSha}`} className="rounded-xl border border-white/10 bg-black/10 px-4 py-3 text-sm">
                          <span className="font-semibold">{pr.number !== null ? `#${pr.number} ` : ""}{pr.title}</span>
                          <span className="text-slate-400"> — {pr.stage} · {pr.passed} passed · {pr.failed} failed · {pr.pending} pending</span>
                        </li>
                      ))}
                    </ul>
                  )
                ) : tab === "merged" ? (
                  sections.merged.length === 0 ? (
                    <p className="mt-4 text-slate-300">No merges recorded yet.</p>
                  ) : (
                    <ul className="mt-4 space-y-2">
                      {sections.merged.map((entry) => (
                        <li key={`${entry.number ?? entry.title}-${entry.at}`} className="rounded-xl border border-white/10 bg-black/10 px-4 py-3 text-sm">
                          <span className="font-semibold">{entry.number !== null ? `#${entry.number} ` : ""}{entry.title}</span>
                          <span className="text-slate-400"> — merged {formatFreezeInstant(entry.at)}</span>
                        </li>
                      ))}
                    </ul>
                  )
                ) : sections.dequeued.length === 0 ? (
                  <p className="mt-4 text-slate-300">Nothing has been dequeued.</p>
                ) : (
                  <ul className="mt-4 space-y-2">
                    {sections.dequeued.map((entry) => (
                      <li key={`${entry.number ?? entry.title}-${entry.at}`} className="rounded-xl border border-white/10 bg-black/10 px-4 py-3 text-sm">
                        <span className="font-semibold">{entry.number !== null ? `#${entry.number} ` : ""}{entry.title}</span>
                        <span className="text-slate-400"> — dequeued{entry.reason ? `: ${entry.reason}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {decisions.length > 0 ? (
                  <div className="mt-8 border-t border-white/10 pt-5">
                    <h3 className="font-semibold">Latest decisions</h3>
                    <ul className="mt-3 space-y-2 text-sm text-slate-300">
                      {decisions.slice(0, 10).map((decision, index) => (
                        <li key={`${decision.ts ?? ""}-${index}`}>
                          <span className="font-semibold text-white">{decision.action ?? "decision"}</span>
                          {decision.reason ? ` — ${decision.reason}` : ""}
                          {decision.ts ? <span className="text-slate-500"> · {formatFreezeInstant(decision.ts)}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
          </section>
        ) : null}
      </div>
    </main>
  );
}


