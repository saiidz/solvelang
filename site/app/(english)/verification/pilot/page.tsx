import type { Metadata } from "next";
import Link from "next/link";
import { combinedTotals, liveTotals } from "../../../verification/demo-data";
import { PilotCheckout } from "../../../verification/pilot/PilotCheckout";
import { PILOT_POST_PILOT_PLANS, PILOT_TERMS } from "../../../verification/pilot/pilot";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/verification/pilot/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Verification Pilot — 14 days, every PR graded — SolveLang",
  description: "The SolveLang Verification Pilot: $900 total — $450 deposit today, $450 on delivery of the week-1 summary — 14 days from activation, every PR in one repository verified report-only, up to 200 PR checks, a graded receipt per PR, and written summaries on day 7 and day 14.",
  alternates: { canonical: "https://www.solve-lang.com/verification/pilot/" },
};

const TERMS_ROWS: ReadonlyArray<{ label: string; value: string }> = [
  { label: "Total price", value: `$${PILOT_TERMS.totalDollars}` },
  { label: "Due today", value: `$${PILOT_TERMS.depositDollars} deposit` },
  { label: "Balance", value: `$${PILOT_TERMS.balanceDollars}, due on delivery of the week-1 summary` },
  { label: "Duration", value: `${PILOT_TERMS.durationDays} days from activation` },
  { label: "Scope", value: `Every pull request in one repository, verified report-only, up to ${PILOT_TERMS.maxPrChecks} PR checks` },
  { label: "Per PR", value: "A graded receipt for every pull request" },
  { label: "Summaries", value: "Written summaries on day 7 and day 14" },
  { label: "Credit", value: `The full $${PILOT_TERMS.totalDollars} is credited against subscription fees if you subscribe within ${PILOT_TERMS.creditWindowDaysAfterPilotEnd} days of the pilot end` },
];

export default function VerificationPilotPage() {
  const combined = combinedTotals();
  const live = liveTotals();
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 text-center lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Verification — pilot</p>
        <h1 className="mx-auto mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Fourteen days. Every pull request in one repository, graded.</h1>
        <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">The pilot runs SolveLang Verification on your own repository, report-only, and gives you a graded receipt for every pull request plus written summaries on day 7 and day 14 — so the decision to subscribe rests on your own evidence, not on ours.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm text-muted"><span className="rounded-full border border-line bg-panel px-4 py-2">$900 total — $450 today</span><span className="rounded-full border border-line bg-panel px-4 py-2">14 days from activation</span><span className="rounded-full border border-line bg-panel px-4 py-2">Report-only — nothing is blocked</span></div>
      </section>

      <div className="mx-auto max-w-6xl px-6 pb-20 lg:px-8">
        <section className="rounded-3xl border border-line bg-panel p-8 sm:p-10" aria-labelledby="pilot-proves-heading">
          <h2 id="pilot-proves-heading" className="text-3xl font-bold">What the pilot proves</h2>
          <p className="mt-4 max-w-4xl leading-7 text-body">
            The pilot proves, on your repository, what the published backtest showed on ours: the grading catches
            defective pull requests, never labels a finding “verified” on evidence that does not support it, and
            records the rest unverified instead of guessing. In the backtest, {combined.prs} real pull requests were
            graded — {combined.gradedItems} graded findings, {combined.falseVerifiedLabels} false “verified” labels,
            and {live.defectiveCaught} of {live.defectiveTotal} defective PRs caught. The full record, including the
            unverified share, is on the <Link className="font-semibold text-ink underline" href="/verification/proof/">public proof page</Link>.
          </p>
          <ul className="mt-6 space-y-3 text-sm leading-6 text-body">
            <li>✓ Every pull request gets a graded receipt: verified, failed, or unverified — with the evidence named.</li>
            <li>✓ Report-only for the whole pilot: the check reports, it never blocks a merge.</li>
            <li>✓ Day-7 and day-14 written summaries: catches, false-block candidates, and the unverified share.</li>
          </ul>
        </section>

        <div className="mt-10 grid gap-8 lg:grid-cols-[0.78fr_1.22fr] lg:items-start">
          <aside className="rounded-[2rem] border border-accent bg-gradient-to-b from-accent-soft to-panel/5 p-7 shadow-2xl sm:p-9">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">{PILOT_TERMS.name}</p>
            <h2 className="mt-3 text-3xl font-bold">The pilot terms, in plain words</h2>
            <dl className="mt-8 space-y-4 border-t border-line pt-7">
              {TERMS_ROWS.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4">
                  <dt className="text-sm font-semibold text-muted">{row.label}</dt>
                  <dd className="text-right text-sm font-semibold leading-6 text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-8 border-t border-line pt-7">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-muted">After the pilot</p>
              <ul className="mt-4 space-y-2 text-sm text-body">
                {PILOT_POST_PILOT_PLANS.map((plan) => (
                  <li key={plan.name} className="flex items-center justify-between gap-4">
                    <span>{plan.name}</span>
                    <span className="font-semibold text-ink">${plan.monthlyDollars}/mo</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm leading-6 text-muted">Subscription prices for after the pilot, stated as information — the pilot itself is the $900 above, nothing more.</p>
            </div>
          </aside>

          <PilotCheckout />
        </div>
      </div>
    </main>
  );
}
