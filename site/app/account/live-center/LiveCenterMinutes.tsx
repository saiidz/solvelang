"use client";

// The Minutes tab: runner-minute balances and usage. The numbers
// live in the separate runners service; until it is connected, this
// tab shows the honest not-configured state and explains what will
// live here. It never invents a balance.
//
// For the owner's session the service answers with a per-tenant
// breakdown instead of one combined summary; the tab then renders
// one labelled section per account (paused accounts marked) so no
// balance can ever be mistaken for another account's.

import type { LiveCenterMinutesSection, LiveCenterMinutesView } from "@/app/account/core/live-center";
import { LC_BTN, LC_PANEL, LcEmpty } from "@/app/account/live-center/LiveCenterPrRows";

function minutesText(value: number | null): string {
  return value === null ? "—" : `${value.toLocaleString("en-US")} min`;
}

function MinutesSectionBlocks({
  section,
  buyPath,
}: {
  section: LiveCenterMinutesSection;
  buyPath: string;
}) {
  return (
    <section aria-label="Runner minutes" className="space-y-4">
      <p className="max-w-3xl text-sm text-muted">
        Your runner minutes: the time your own machines spend running checks. Spot minutes are
        spent first because they cost less; on-demand minutes cover the work that cannot wait for
        a spot machine. One credit is one minute on a standard machine — bigger machines draw
        proportionally more.
      </p>

      {minutes.tenants.length > 0 ? (
        <>
          <p className="max-w-3xl text-sm text-muted">
            You are seeing every account in the runner-minutes ledger — one section per account
            below. Balances are never combined across accounts, and each section names the
            account it belongs to, including whether that account is paused.
          </p>
          {minutes.tenants.map((tenant) => (
            <div key={tenant.tenantId} className="space-y-4 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-base font-semibold text-ink">{tenant.label}</h3>
                <span className="text-xs text-muted">{tenant.tenantId}</span>
                <span className="inline-block rounded-full border border-line bg-panel px-2 py-0.5 text-[11px] text-body">
                  {tenant.paused ? "Paused" : "Active"}
                </span>
              </div>
              <MinutesSectionBlocks section={tenant} buyPath={minutes.buyPath} />
            </div>
          ))}
        </>
      ) : (
        <MinutesSectionBlocks section={minutes} buyPath={minutes.buyPath} />
      )}

      <p>
        <a href={minutes.buyPath} className={LC_BTN}>
          Buy a minutes pack or top up — opens the checkout page
        </a>
      </p>
    </section>
  );
}
