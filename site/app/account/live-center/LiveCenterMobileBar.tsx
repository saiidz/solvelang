"use client";

// Mobile bottom action bar (below 768px): Freeze / Pause / Refresh
// within thumb reach, wired to the exact same page handlers as the
// header actions — the header row hides on small screens so each
// action keeps one home per viewport. Freeze holds this page on the
// current snapshot; Pause holds automatic refresh; Refresh reads the
// newest board now. The queue itself is controlled from the Queue
// dashboard controls, and the labels say so through their titles.

import { mobileActionLabels } from "@/app/account/core/live-center-dashboard";

const NAVY_STYLE = {
  backgroundImage: "linear-gradient(160deg,#071B36,#17335A)",
} as const;

export function LiveCenterMobileBar({
  pageFrozen,
  refreshPaused,
  refreshing,
  onToggleFreezePage,
  onTogglePauseRefresh,
  onRefresh,
}: {
  pageFrozen: boolean;
  refreshPaused: boolean;
  refreshing: boolean;
  onToggleFreezePage: () => void;
  onTogglePauseRefresh: () => void;
  onRefresh: () => void;
}) {
  const labels = mobileActionLabels({ pageFrozen, refreshPaused, refreshing });
  const buttonClass =
    "inline-flex min-h-12 flex-1 items-center justify-center rounded-xl px-2 py-2 text-sm font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <nav
      aria-label="Page actions"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 px-3 pt-2 min-[768px]:hidden"
      style={{ ...NAVY_STYLE, paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
    >
      <div className="mx-auto flex w-full max-w-xl gap-2">
        <button
          type="button"
          onClick={onToggleFreezePage}
          aria-pressed={pageFrozen}
          title="Freezes this page on the snapshot you are looking at now — nothing on the page changes until you unfreeze. The queue itself keeps running."
          className={buttonClass}
        >
          {labels.freeze}
        </button>
        <button
          type="button"
          onClick={onTogglePauseRefresh}
          aria-pressed={refreshPaused}
          title="Pauses the automatic refresh — the numbers stay as they are until you resume or press Refresh. The queue itself is not paused."
          className={buttonClass}
        >
          {labels.pause}
        </button>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          title="Fetches the newest board right now, instead of waiting for the next automatic refresh."
          className={buttonClass}
        >
          {labels.refresh}
        </button>
      </div>
    </nav>
  );
}
