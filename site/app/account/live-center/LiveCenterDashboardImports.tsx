"use client";

// Queue-dashboard first-screen imports: the needs-attention strip
// (only rendered when something actually needs a person) and the
// batch panel (forming state, live countdown to the board's own
// reported freeze/resume instants, and an ETA that is always labeled
// with the recorded number it came from — or honestly absent).
// Design-unity: Manrope/JetBrains via the Live Center layout, navy
// and blue brand surfaces, green/red only as status semantics, both
// themes through the shared tokens.

import { useEffect, useState } from "react";
import {
  formatDurationMs,
  formatFreezeInstant,
  type LiveCenterBoardView,
} from "@/app/account/core/live-center";
import {
  batchPanelState,
  countdownMs,
  formatCountdown,
  needsAttentionItems,
} from "@/app/account/core/live-center-dashboard";
import type { MgovSeatCounts } from "@/app/account/core/merge-governance-account";
import { githubPrUrl } from "@/app/account/live-center/LiveCenterPrRows";

const NAVY_STYLE = {
  backgroundImage: "linear-gradient(160deg,#071B36,#17335A)",
} as const;
const BLUE_STYLE = {
  backgroundImage: "linear-gradient(135deg,#1768FF,#2F82FF)",
} as const;

// Ticking clock for countdowns: one-second steps while a countdown
// target exists, no timer at all otherwise. Text only — no motion —
// so reduced-motion visitors lose nothing.
function useNow(active: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

export function NeedsAttentionStrip({
  board,
  seats,
}: {
  board: LiveCenterBoardView;
  seats?: MgovSeatCounts | null;
}) {
  const items = needsAttentionItems(board, seats);
  if (items.length === 0) return null;
  const hasDanger = items.some((item) => item.severity === "danger");
  return (
    <section
      aria-label="Needs attention"
      className={`rounded-3xl border bg-panel p-4 sm:p-5 ${hasDanger ? "border-danger" : "border-line"}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          aria-hidden="true"
          className={`lc-pulse-dot inline-block h-2.5 w-2.5 rounded-full ${hasDanger ? "bg-danger" : "bg-accent"}`}
        />
        <h2 className="text-base font-bold text-ink">Needs attention</h2>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            hasDanger ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent"
          }`}
        >
          {items.length} item{items.length === 1 ? "" : "s"}
        </span>
      </div>
      <ul className="mt-3 divide-y divide-line">
        {items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3">
            <span
              aria-hidden="true"
              className={`inline-block h-2.5 w-2.5 shrink-0 translate-y-0.5 rounded-full ${
                item.severity === "danger" ? "bg-danger" : "bg-accent"
              }`}
            />
            <div className="min-w-0 flex-1 basis-64">
              <p className="font-semibold text-ink">
                {item.prNumber !== null ? (
                  <a
                    href={githubPrUrl(board.repoLabel, item.prNumber)}
                    target="_blank"
                    rel="noreferrer"
                    className="underline-offset-2 hover:underline"
                  >
                    {item.title}
                  </a>
                ) : (
                  item.title
                )}
              </p>
              <p className="mt-0.5 break-words text-sm leading-relaxed text-muted">{item.detail}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                item.severity === "danger"
                  ? "bg-danger-soft text-danger"
                  : "bg-accent-soft text-accent"
              }`}
            >
              {item.severity === "danger" ? "Action needed" : "Queue held"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BatchPanel({ board }: { board: LiveCenterBoardView }) {
  const state = batchPanelState(board);
  const now = useNow(state.countdown !== null);
  const live = batchPanelState(board, now);
  const countdown = live.countdown ? countdownMs(live.countdown.targetIso, now) : null;
  const fillPct =
    live.batchSize > 0 ? Math.min(100, Math.round((live.members.length / live.batchSize) * 100)) : 0;

  return (
    <section aria-label="Current batch" className="rounded-3xl border border-line bg-panel-inset p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Current batch</p>
          <h3 className="mt-1 text-base font-bold text-ink">{live.headline}</h3>
          <p className="mt-1 max-w-2xl break-words text-sm leading-relaxed text-muted">{live.detail}</p>
        </div>
        {live.countdown ? (
          <div className="rounded-3xl px-4 py-3 text-white" style={NAVY_STYLE}>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">
              {live.countdown.label}
            </p>
            <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums" aria-live="off" suppressHydrationWarning>
              {formatCountdown(countdown)}
            </p>
            <p className="text-xs text-white/70">
              {formatFreezeInstant(live.countdown.targetIso)} your time
            </p>
          </div>
        ) : null}
      </div>

      {live.batchSize > 0 ? (
        <div className="mt-4">
          <div
            className="h-2.5 overflow-hidden rounded-full bg-line-strong"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={live.batchSize}
            aria-valuenow={live.members.length}
            aria-label={`Batch slots filled: ${live.members.length} of ${live.batchSize}`}
          >
            <div className="h-full rounded-full" style={{ ...BLUE_STYLE, width: `${fillPct}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {live.members.length > 0 ? (
              live.members.map((member) => (
                <a
                  key={member.number ?? member.title}
                  href={githubPrUrl(board.repoLabel, member.number)}
                  target="_blank"
                  rel="noreferrer"
                  title={member.title}
                  className="rounded-full bg-accent-soft px-3 py-1 font-mono text-xs font-semibold text-accent underline-offset-2 hover:underline"
                >
                  #{member.number ?? "?"}
                </a>
              ))
            ) : (
              <span className="text-xs text-muted">No pull requests in the batch yet.</span>
            )}
            <span className="ml-1 font-mono text-xs text-muted">
              {live.members.length}/{live.batchSize} slots
            </span>
          </div>
        </div>
      ) : null}

      <p className="mt-3 text-sm text-body">
        {live.etaMs !== null ? (
          <>
            <span className="font-semibold text-ink">
              Estimated batch cycle: {formatDurationMs(live.etaMs)}
            </span>{" "}
            <span className="text-muted">— {live.etaBasis}</span>
          </>
        ) : (
          <span className="text-muted">{live.etaBasis}</span>
        )}
      </p>
    </section>
  );
}
