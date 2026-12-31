import type { Metadata } from "next";
import { RunnerCostCalculatorApp } from "../../runner-cost-calculator/RunnerCostCalculatorApp";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/runner-cost-calculator/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Runner Cost Calculator: GitHub Per-Minute vs Per-Second",
  description: "A free calculator that prices one month of Linux GitHub Actions jobs two ways - GitHub's per-minute rounding on the January 2026 rate card versus SolveLang Standard's per-second metering - from your monthly minutes and job-length distribution. Method published on the page, no signup.",
  alternates: { canonical: "https://www.solve-lang.com/runner-cost-calculator/" },
};

export default function RunnerCostCalculatorPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 text-center lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Runner Cost Calculator</p>
        <h1 className="mx-auto mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">What your job lengths do to the runner bill.</h1>
        <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">Two teams can burn the same minutes and pay different bills, because GitHub rounds every job up to a whole minute and SolveLang Standard meters per second. State your month - actual minutes, average job length, and how much of it is short jobs - and this calculator prices it under both meters, with the method in the open.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm text-muted"><span className="rounded-full border border-line bg-panel px-4 py-2">Free</span><span className="rounded-full border border-line bg-panel px-4 py-2">No signup</span><span className="rounded-full border border-line bg-panel px-4 py-2">Method published</span><span className="rounded-full border border-line bg-panel px-4 py-2">Shareable link</span></div>
      </section>
      <RunnerCostCalculatorApp />
      <section className="mx-auto max-w-6xl px-6 pb-12 lg:px-8" aria-labelledby="calc-method-heading">
        <h2 id="calc-method-heading" className="text-3xl font-semibold tracking-tight sm:text-4xl">The method, published</h2>
        <p className="mt-5 max-w-3xl text-lg leading-8 text-muted">Every figure on this page comes from these steps and nothing else:</p>
        <ol className="mt-6 max-w-3xl list-decimal space-y-3 pl-6 leading-7 text-muted">
          <li><strong className="text-ink">Jobs in the month</strong> = actual job minutes × 60 ÷ average job length in seconds.</li>
          <li><strong className="text-ink">Two buckets.</strong> The jobs split by your short-job share: the short bucket at its stated average, and the rest at a derived average - (overall average − share × short average) ÷ (1 − share) - chosen so the buckets reproduce your stated average exactly. If that derived average cannot exceed the short average, the distribution is impossible and the calculator shows no figures.</li>
          <li><strong className="text-ink">GitHub&apos;s meter.</strong> Every job&apos;s seconds are rounded up to the next whole minute, then priced at the January 2026 rate card: Linux (2-core) $0.006/min, Linux (4-core) $0.012/min - GitHub&apos;s pricing reference, read November 28, 2026, and published in full on <a href="/minutes-cost/" className="font-semibold text-accent">the minutes-cost page</a>.</li>
          <li><strong className="text-ink">SolveLang&apos;s meter.</strong> Every job&apos;s seconds are billed as-is, with a 10-second minimum per job, at Standard&apos;s $0.004/min. Jobs under 10 seconds therefore bill 10 seconds - the minimum is counted in the open, in the result.</li>
          <li><strong className="text-ink">Scope.</strong> Figures price usage at the card, before any plan-included compute dollars, discounts, or taxes, and compare billing models over the same job seconds - not runner performance. SolveLang runners are Linux-only today, so this calculator is Linux-only; Windows and macOS jobs are priced by the <a href="/ci-bill-check/" className="font-semibold text-accent">CI Bill Check</a> on your bill&apos;s own minutes.</li>
        </ol>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Questions, answered</h2>
        <div className="mt-6 max-w-3xl space-y-6 leading-7 text-muted">
          <div>
            <h3 className="font-semibold text-ink">Why does job length change the bill at all?</h3>
            <p className="mt-2">Because rounding is per job, not per month. A 30-second job bills as a full minute on GitHub - double its work - while a 61-second job bills as two minutes. The shorter and more numerous your jobs, the larger the share of the bill that is rounding. Per-second metering removes the rounding term; what remains is the rate difference, $0.006 against $0.004 on a 2-core Linux job.</p>
          </div>
          <div>
            <h3 className="font-semibold text-ink">I don&apos;t know my distribution. What then?</h3>
            <p className="mt-2">Measure it instead of stating it: the free <a href="/ci-bill-check/" className="font-semibold text-accent">CI Bill Check</a> reads a public repository&apos;s 10 most recent completed runs - real job seconds - and prices that sample under both meters, no signup. The calculator is for the months you can already describe; the check is for the ones you cannot.</p>
          </div>
          <div>
            <h3 className="font-semibold text-ink">Does the 10-second minimum ever make per-second billing worse?</h3>
            <p className="mt-2">Only against itself: a 4-second job bills 10 seconds on SolveLang, still a sixth of the whole minute GitHub bills for the same job. The calculator counts the minimum in the SolveLang figure and names the minutes it added, so the comparison never hides it.</p>
          </div>
          <div>
            <h3 className="font-semibold text-ink">What does a month on SolveLang Standard cost in packs?</h3>
            <p className="mt-2">Standard minutes come in packs of 5,000 for $20, 25,000 for $100 and 100,000 for $400, and connecting GitHub starts with 300 free minutes, no card. The full shelf is on <a href="/pricing/" className="font-semibold text-accent">the pricing page</a>; how the two meters compare across providers is on <a href="/runner-pricing-compared/" className="font-semibold text-accent">the runner pricing comparison</a>.</p>
          </div>
        </div>
        <p className="mt-10 leading-7 text-muted">Prefer measured over modelled? <a href="/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=runner-cost-calculator" className="font-semibold text-accent">Run the free CI Bill Check on your repository&apos;s real runs</a>.</p>
      </section>
    </main>
  );
}
