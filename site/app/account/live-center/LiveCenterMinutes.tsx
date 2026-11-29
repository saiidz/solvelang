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
  const lanesTotal =
    section.lanes !== null
      ? (section.lanes.spotMinutes ?? 0) + (section.lanes.onDemandMinutes ?? 0)
      : 0;
  return (
    <>
      {section.recommendation ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning bg-warning-soft p-4 sm:p-5">
          <p className="min-w-0 flex-1 basis-64 text-sm text-warning">{section.recommendation.text}</p>
          <a href={buyPath} className={LC_BTN}>
            {section.recommendation.actionLabel} — opens the checkout page
          </a>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {section.balances.map((balance) => (
          <div key={balance.kind || balance.label} className={LC_PANEL}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{balance.label}</p>
            <p className="mt-1 text-3xl font-semibold text-ink">
              {minutesText(balance.minutesLeft)}
              <span className="ml-2 text-sm font-normal text-muted">left</span>
            </p>
            {balance.packMinutes !== null ? (
              <p className="mt-1 text-sm text-muted">
                of {balance.packMinutes.toLocaleString("en-US")} minutes in the current pack
              </p>
            ) : null}
            {balance.rateText ? <p className="mt-1 text-sm text-muted">{balance.rateText}</p> : null}
            {balance.lowBalance ? (
              <p className="mt-2 rounded-lg border border-warning bg-warning-soft px-2.5 py-1.5 text-sm text-warning">
                Running low — top up soon so queued checks are not held back.
              </p>
            ) : null}
            {balance.note ? <p className="mt-2 text-xs text-muted">{balance.note}</p> : null}
          </div>
        ))}
      </div>

      {section.lanes ? (
        <div className={LC_PANEL}>
          <h3 className="font-semibold text-ink">Where the minutes went — {section.lanes.windowLabel}</h3>
          {lanesTotal > 0 ? (
            <div
              aria-hidden="true"
              className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-panel-alt"
            >
              <span
                className="bg-success"
                style={{ width: `${(((section.lanes.spotMinutes ?? 0) / lanesTotal) * 100).toFixed(1)}%` }}
              />
              <span
                className="bg-accent"
                style={{ width: `${(((section.lanes.onDemandMinutes ?? 0) / lanesTotal) * 100).toFixed(1)}%` }}
              />
            </div>
          ) : null}
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-body">
            <span>
              <span aria-hidden="true" className="text-success">●</span> Spot:{" "}
              {minutesText(section.lanes.spotMinutes)} — cheaper machines that can be reclaimed
            </span>
            <span>
              <span aria-hidden="true" className="text-accent">●</span> On-demand:{" "}
              {minutesText(section.lanes.onDemandMinutes)} — guaranteed machines, used when spot
              capacity is not there
            </span>
            {section.lanes.creditsDrawn !== null ? (
              <span>Credits drawn in this window: {section.lanes.creditsDrawn.toLocaleString("en-US")}</span>
            ) : null}
          </p>
        </div>
      ) : null}

      {section.byRepository.length > 0 ? (
        <div className={LC_PANEL}>
          <h3 className="font-semibold text-ink">Usage by repository</h3>
          <ul className="mt-2 divide-y divide-line">
            {section.byRepository.map((row) => (
              <li key={row.repo} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2.5 text-sm">
                <span className="min-w-0 flex-1 basis-48 break-words font-medium text-body">{row.repo}</span>
                <span className="text-body">{minutesText(row.minutes)}</span>
                <span className="text-muted">
                  {row.jobs === null ? "" : `${row.jobs} job${row.jobs === 1 ? "" : "s"}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {section.recentJobs.length > 0 ? (
        <div className={LC_PANEL}>
          <h3 className="font-semibold text-ink">Recent jobs</h3>
          <ul className="mt-2 divide-y divide-line">
            {section.recentJobs.map((job, index) => (
              <li key={`${job.name}-${index}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="min-w-0 flex-1 basis-48 break-words font-medium text-body">{job.name}</span>
                <span className="text-muted">{job.repo}</span>
                <span className="text-muted">{job.machine}</span>
                <span
                  className="inline-block rounded-full border border-line bg-panel px-2 py-0.5 text-[11px] text-body"
                  title={
                    job.lane === "spot"
                      ? "Ran on a spot machine — cheaper, and can be reclaimed by the provider."
                      : "Ran on an on-demand machine — guaranteed capacity."
                  }
                >
                  {job.lane === "spot" ? "Spot" : job.lane === "on_demand" ? "On-demand" : job.lane}
                </span>
                <span className="text-body">{job.durationText}</span>
                <span className="text-muted">
                  {job.creditsDrawn === null ? "" : `${job.creditsDrawn} credits`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {section.cache ? (
        <div className={LC_PANEL}>
          <h3 className="font-semibold text-ink">Build cache</h3>
          <p className="mt-1 text-sm text-body">
            {section.cache.gbStored === null ? "—" : `${section.cache.gbStored} GB`} stored
            {section.cache.monthCostText ? ` · about ${section.cache.monthCostText} this month` : ""}
          </p>
          {section.cache.note ? (
            <p className="mt-1 text-sm text-muted">{section.cache.note}</p>
          ) : null}
          <p className="mt-1 text-xs text-muted">
            The cache keeps downloaded dependencies on your runners so repeat jobs start faster.
            It is billed by stored size, separately from minutes.
          </p>
        </div>
      ) : null}
    </>
  );
}

export function LiveCenterMinutes({ minutes }: { minutes: LiveCenterMinutesView }) {
  if (!minutes.configured) {
    return (
      <section aria-label="Runner minutes" className="space-y-4">
        <LcEmpty title="Runner minutes will live here — balances, usage by repository, and top-ups">
          <p>
            This tab is wired to the runner-minutes service, which tracks the minutes your
            self-hosted runners spend on checks. That service is not connected yet, so there are
            no balances to show — and this page will not guess any.
          </p>
          <p className="mt-2">
            When it connects, you will see: how many minutes are left in each pack, which
            repositories used them, the jobs they were spent on, and a recommendation when a
            balance runs low. Minutes are bought in packs on SolveLang&rsquo;s own checkout page —
            buying works today; the balances appear here once the service is connected.
          </p>
          <p className="mt-3">
            <a href={minutes.buyPath} className={LC_BTN}>
              Buy a minutes pack — opens the checkout page
            </a>
          </p>
        </LcEmpty>
      </section>
    );
  }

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
