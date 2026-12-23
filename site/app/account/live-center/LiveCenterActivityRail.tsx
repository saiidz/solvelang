"use client";

// Right-rail activity for the queue dashboard: the latest Governor
// decisions beside the queue on wide screens (1280px and up), stacked
// below it on narrower ones. Same decisions payload the full Activity
// log reads — newest first, actor action and reason verbatim, honest
// empty state, never back-filled.

import {
  formatFreezeInstant,
  formatRelativeTime,
} from "@/app/account/core/live-center";
import {
  activityTone,
  latestActivity,
} from "@/app/account/core/live-center-dashboard";
import type { MgovDecisionRow } from "@/app/account/core/merge-governance-account";
import { LC_BTN } from "@/app/account/live-center/LiveCenterPrRows";

const TONE_DOT = {
  success: "bg-success",
  danger: "bg-danger",
  info: "bg-accent",
} as const;

const TONE_PILL = {
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  info: "bg-accent-soft text-accent",
} as const;

export function LiveCenterActivityRail({
  decisions,
  onOpenActivity,
}: {
  decisions: MgovDecisionRow[];
  onOpenActivity?: () => void;
}) {
  const latest = latestActivity(decisions, 8);
  return (
    <aside
      aria-label="Recent activity"
      className="min-w-0 rounded-3xl border border-line bg-panel p-4 sm:p-5 min-[1280px]:sticky min-[1280px]:top-4 min-[1280px]:self-start"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Activity</p>
          <h2 className="mt-1 text-base font-bold text-ink">Latest decisions</h2>
        </div>
        <span
          className="rounded-full bg-accent-soft px-3 py-1 font-mono text-xs font-semibold text-accent"
          title={`${decisions.length} decisions recorded for this repository`}
          aria-label={`${decisions.length} decisions recorded`}
        >
          {decisions.length}
        </span>
      </div>

      {latest.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-muted">
          No decisions recorded yet for this repository. Entries appear here as the Governor
          acts — nothing is back-filled.
        </p>
      ) : (
        <ol className="relative mt-4 space-y-4 border-l border-line pl-5">
          {latest.map((decision, index) => {
            const tone = activityTone(decision.action);
            return (
              <li key={`${decision.ts ?? ""}-${decision.action ?? ""}-${index}`} className="relative">
                <span
                  aria-hidden="true"
                  className={`absolute -left-[25px] top-1.5 inline-block h-2.5 w-2.5 rounded-full ring-4 ring-panel ${TONE_DOT[tone]}`}
                />
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE_PILL[tone]}`}>
                    {decision.action ?? "decision"}
                  </span>
                  {decision.pr ? (
                    <span className="font-mono text-sm font-semibold text-ink">#{decision.pr}</span>
                  ) : null}
                  <span className="text-xs text-muted">
                    {decision.ts
                      ? `${formatRelativeTime(decision.ts)} · ${formatFreezeInstant(decision.ts)}`
                      : "time not recorded"}
                  </span>
                </div>
                <p className="mt-1 break-words text-sm leading-relaxed text-body">
                  {decision.reason || "No reason recorded."}
                </p>
              </li>
            );
          })}
        </ol>
      )}

      {onOpenActivity ? (
        <button type="button" onClick={onOpenActivity} className={`${LC_BTN} mt-4 min-h-11 w-full`}>
          Open full activity log
        </button>
      ) : null}
    </aside>
  );
}
