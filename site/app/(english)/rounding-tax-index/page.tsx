import type { Metadata } from "next";
import Link from "next/link";
import dataset from "../../../data/rounding-tax-index.json";

export const metadata: Metadata = {
  title: "GitHub Actions Rounding Tax Index — Measured Per-Job Waste",
  description:
    "Measured whole-minute rounding waste across 75 most-starred public repositories: 3,403 estimated jobs, 21.5% pooled waste, median repo 34.0% (n=43). Methodology and caveats published.",
  alternates: { canonical: "https://www.solve-lang.com/rounding-tax-index/" },
  openGraph: {
    title: "GitHub Actions Rounding Tax Index — Measured Per-Job Waste",
    description:
      "75 most-starred public repos, 3,403 estimated jobs: 21.5% of billed minutes never ran (pooled); the median repo wasted 34.0%.",
    url: "https://www.solve-lang.com/rounding-tax-index/",
    type: "website",
    images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang Rounding Tax Index" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "GitHub Actions Rounding Tax Index — Measured Per-Job Waste",
    description:
      "75 most-starred public repos, 3,403 estimated jobs: 21.5% pooled rounding waste; median repo 34.0% (n=43).",
    images: ["/solvelang-social-preview.png"],
  },
};

const fmtInt = (n: number) => n.toLocaleString("en-US");
const fmtMin = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function RoundingTaxIndexPage() {
  const { repos, totals, capturedDate, windowDays, maxRunsPerRepo } = dataset;
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-5 pb-12 pt-12 text-center sm:px-6 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">
          SolveLang Research · Receipts Only
        </p>
        <h1 className="mx-auto mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">
          The GitHub Actions Rounding Tax Index.
        </h1>
        <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">
          GitHub rounds every Actions job up to a whole minute. On {capturedDate} we measured the{" "}
          {totals.repoCount} most-starred recently-pushed public repositories — selection fixed before any
          job data was fetched — over a {windowDays}-day window, capped at {maxRunsPerRepo} completed runs
          per repo: {fmtInt(totals.runsScanned)} runs, {fmtInt(totals.estimatedJobs)} estimated jobs.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=rounding-tax-index"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-solid px-5 py-3 text-sm font-semibold text-on-accent"
          >
            Check your own repo free
          </Link>
          <Link
            href="/pricing/"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-panel px-5 py-3 text-sm font-semibold text-ink"
          >
            See Runner Minutes pricing
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 pb-20 sm:px-6 lg:px-8">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Index headline totals">
          <div className="rounded-3xl border border-line bg-panel p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Pooled rounding waste</p>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-danger sm:text-4xl">
              {totals.pooledWastePct.toFixed(1)}%
            </p>
            <p className="mt-2 text-sm leading-6 text-body">
              {fmtInt(totals.billedMinutes)} billed vs {fmtMin(totals.actualMinutes)} actual minutes across{" "}
              {fmtInt(totals.estimatedJobs)} estimated jobs. Billed-weighted: long jobs dominate.
            </p>
          </div>
          <div className="rounded-3xl border border-line bg-panel p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Median repo waste</p>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-danger sm:text-4xl">
              {totals.medianRepoWastePct.toFixed(1)}%
            </p>
            <p className="mt-2 text-sm leading-6 text-body">
              Across the {totals.medianRepoN} repos with at least 20 non-zero-second jobs. A different
              statistic from the pooled figure — both are published, neither is cherry-picked.
            </p>
          </div>
          <div className="rounded-3xl border border-line bg-panel p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Median job</p>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              {totals.medianNonzeroJobSeconds}s
            </p>
            <p className="mt-2 text-sm leading-6 text-body">
              {totals.nonzeroJobsUnder60sPct}% of non-zero jobs ran under 60 seconds — and each was billed a
              full minute.
            </p>
          </div>
          <div className="rounded-3xl border border-line bg-panel p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Linux-only comparison</p>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-success sm:text-4xl">
              {totals.linuxNonzero.savingsPct.toFixed(1)}%
            </p>
            <p className="mt-2 text-sm leading-6 text-body">
              Lower list cost on {fmtInt(totals.linuxNonzero.jobs)} non-zero Linux jobs (${totals.linuxNonzero.githubUsd.toFixed(2)}{" "}
              GitHub list vs ${totals.linuxNonzero.solvelangUsd.toFixed(2)} SolveLang Standard per-second).
              Linux waste alone: {totals.linuxNonzero.wastePct.toFixed(1)}%.
            </p>
          </div>
        </section>

        <section className="mt-10 rounded-3xl border border-line bg-panel p-6 sm:p-8" aria-labelledby="leaderboard">
          <h2 id="leaderboard" className="text-2xl font-semibold tracking-tight sm:text-3xl">
            The {totals.medianRepoN} measured repos — sorted by rounding waste
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Repos with at least 20 non-zero-second estimated jobs. Of the {totals.repoCount} selected,{" "}
            {totals.reposWithEstimatedJobs} had estimated jobs; the rest stay in the selection count.
            Excluded and counted, never guessed: {fmtInt(totals.excludedJobs)} jobs (unknown runner,
            larger/ARM/GPU, self-hosted).
          </p>
          <div className="mt-6 space-y-3 md:hidden">
            {repos.map((row) => (
              <article key={row.repo} className="rounded-2xl border border-line bg-panel-inset p-4">
                <div className="flex items-start justify-between gap-3">
                  <a href={`https://github.com/${row.repo}`} className="min-w-0 break-all font-mono text-sm font-semibold text-accent underline">
                    {row.repo}
                  </a>
                  <span className="shrink-0 rounded-full bg-danger-soft px-2.5 py-1 font-mono text-xs font-semibold text-danger">
                    {row.roundingWastePct.toFixed(1)}% waste
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs text-muted">
                  {fmtInt(row.nonzeroJobs)} jobs · {fmtMin(row.actualMinutes)} actual / {fmtInt(row.billedMinutes)} billed min
                </p>
              </article>
            ))}
          </div>
          <div className="mt-6 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-[0.12em] text-muted">
                  <th scope="col" className="py-3 pr-4 font-semibold">Repository</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">Jobs</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">Actual min</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">Billed min</th>
                  <th scope="col" className="py-3 text-right font-semibold">Rounding waste</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {repos.map((row) => (
                  <tr key={row.repo}>
                    <th scope="row" className="py-3 pr-4 font-normal">
                      <a href={`https://github.com/${row.repo}`} className="break-all font-mono text-sm font-semibold text-accent underline">
                        {row.repo}
                      </a>
                    </th>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{fmtInt(row.nonzeroJobs)}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{fmtMin(row.actualMinutes)}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{fmtInt(row.billedMinutes)}</td>
                    <td className="py-3 text-right font-mono font-semibold tabular-nums text-danger">
                      {row.roundingWastePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="min-w-0 rounded-3xl border border-line bg-panel p-6 sm:p-8">
            <h2 className="text-2xl font-semibold tracking-tight">Reproduce it on your own repo</h2>
            <p className="mt-3 text-sm leading-7 text-body">
              The per-job math is the open-source, zero-dependency{" "}
              <a href="https://github.com/saiidz/solvelang/tree/main/packages/ci-check" className="font-semibold text-accent underline">
                packages/ci-check
              </a>{" "}
              CLI: read-only <code className="font-mono text-ink">GET</code> requests to{" "}
              <code className="font-mono text-ink">api.github.com</code> only, nothing sent to SolveLang
              servers. SolveLang runners are Linux-only today, so the CLI prices Linux jobs against
              SolveLang and reports Windows/macOS at GitHub rates with no comparison.
            </p>
            <pre className="mt-4 max-w-full overflow-x-auto rounded-2xl border border-line bg-panel-inset p-4 font-mono text-xs leading-6 text-ink sm:text-sm">
              <code>{`git clone --depth 1 https://github.com/saiidz/solvelang.git
node solvelang/packages/ci-check/index.mjs your-org/your-repo --days 30`}</code>
            </pre>
          </div>
          <div className="min-w-0 rounded-3xl border border-line bg-panel p-6 sm:p-8">
            <h2 className="text-2xl font-semibold tracking-tight">Methodology and honest caveats</h2>
            <ul className="mt-3 list-disc space-y-2.5 pl-5 text-sm leading-6 text-body">
              <li><strong className="text-ink">Selection:</strong> {dataset.selection}. No repo added or dropped after seeing results.</li>
              <li><strong className="text-ink">Cap:</strong> most recent {maxRunsPerRepo} completed runs per repo in the {windowDays}-day window — same per-job math as the CLI, smaller sample, disclosed.</li>
              <li><strong className="text-ink">Most-starred ≠ typical:</strong> this sample includes docs and awesome-list repos with tiny jobs, which inflates per-repo waste versus a typical product repo. Do not generalize beyond it without saying so.</li>
              <li><strong className="text-ink">Public minutes are generally free:</strong> GitHub does not charge for standard runners on public repositories. Dollar figures are list-price equivalents for private repos, before plan-included minutes or discounts.</li>
              <li><strong className="text-ink">Pooled vs median:</strong> 21.5% pooled is billed-weighted (long jobs dominate); 34.0% is the median repo. Quoting either without naming which is misleading.</li>
              <li><strong className="text-ink">Rates:</strong> {dataset.rates.provenance}</li>
            </ul>
          </div>
        </section>

        <section className="mt-10 rounded-3xl border border-line bg-panel p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">Start with 300 free Standard minutes</h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-body">
            Standard Linux minutes are $0.004/min metered per second with a 10-second minimum: prepaid
            packs of 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400. Connect GitHub once and
            get 300 free Standard minutes — no card required, valid 30 days.
          </p>
          <nav aria-label="Related pages" className="mt-6 border-t border-line pt-5">
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
              <li><Link href="/ci-bill-check/" className="text-accent underline">Free CI Bill Check</Link></li>
              <li><Link href="/runner-cost-calculator/" className="text-accent underline">Runner cost calculator</Link></li>
              <li><Link href="/pricing/" className="text-accent underline">Pricing</Link></li>
            </ul>
          </nav>
        </section>
      </div>
    </main>
  );
}
