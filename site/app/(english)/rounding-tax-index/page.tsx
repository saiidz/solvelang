import type { Metadata } from "next";
import Link from "next/link";
import dataset from "../../../data/rounding-tax-index.json";

export const metadata: Metadata = {
  title: "GitHub Actions Rounding Tax Index — Measured Per-Job Waste",
  description:
    "Reproducible 7-day measurement of GitHub Actions whole-minute rounding waste across public open-source repositories — real Linux job seconds priced under GitHub per-minute rounding ($0.006/min) vs SolveLang Standard per-second metering ($0.004/min, 10s minimum).",
  alternates: { canonical: "https://www.solve-lang.com/rounding-tax-index/" },
  openGraph: {
    title: "GitHub Actions Rounding Tax Index — Measured Per-Job Waste",
    description:
      "Real 7-day GitHub Actions job timestamps across public repositories: how much of each repo's billed Linux minutes never actually ran.",
    url: "https://www.solve-lang.com/rounding-tax-index/",
    type: "website",
    images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang Rounding Tax Index" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "GitHub Actions Rounding Tax Index — Measured Per-Job Waste",
    description:
      "Real 7-day GitHub Actions job timestamps across public repositories: how much of each repo's billed Linux minutes never actually ran.",
    images: ["/solvelang-social-preview.png"],
  },
};

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

function fmtMin(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function fmtUsd(n: number): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function RoundingTaxIndexPage() {
  const { repos, totals, capturedDate, windowDays, rates } = dataset;
  const highest = repos[0];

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
          GitHub rounds every Actions job up to a whole minute. We pulled {windowDays} days of real completed standard
          Linux jobs across {totals.repoCount} public repositories on {capturedDate} and measured the share of billed
          minutes that never ran — zero projections, every row reproducible from the GitHub API.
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
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
          <span className="rounded-full border border-line bg-panel px-4 py-2">Captured {capturedDate}</span>
          <span className="rounded-full border border-line bg-panel px-4 py-2">{windowDays}-day live API window</span>
          <span className="rounded-full border border-line bg-panel px-4 py-2">Standard Linux jobs only</span>
          <span className="rounded-full border border-line bg-panel px-4 py-2">100% reproducible CLI</span>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 pb-20 sm:px-6 lg:px-8">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Index headline totals">
          <div className="rounded-3xl border border-line bg-panel p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Measured Linux jobs</p>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              {fmtInt(totals.linuxJobs)}
            </p>
            <p className="mt-2 text-sm leading-6 text-body">
              Across {fmtInt(totals.runsScanned)} workflow runs in {totals.repoCount} repositories over {windowDays} days.
            </p>
          </div>

          <div className="rounded-3xl border border-line bg-panel p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Aggregate rounding tax</p>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-danger sm:text-4xl">
              {totals.roundingWastePct.toFixed(1)}%
            </p>
            <p className="mt-2 text-sm leading-6 text-body">
              {fmtMin(totals.roundingWasteMinutes)} of {fmtInt(totals.billedMinutes)} GitHub-billed minutes were
              never executed.
            </p>
          </div>

          <div className="rounded-3xl border border-line bg-panel p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Highest repo rounding tax</p>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-danger sm:text-4xl">
              {highest ? `${highest.roundingWastePct.toFixed(1)}%` : "—"}
            </p>
            <p className="mt-2 text-sm leading-6 text-body">
              {highest ? (
                <>
                  <span className="break-all font-mono text-ink">{highest.repo}</span> ({fmtInt(highest.linuxJobs)} Linux
                  jobs in {windowDays}d).
                </>
              ) : (
                "No rows."
              )}
            </p>
          </div>

          <div className="rounded-3xl border border-line bg-panel p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Per-second list savings</p>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-success sm:text-4xl">
              {totals.linuxSavingsPct.toFixed(1)}%
            </p>
            <p className="mt-2 text-sm leading-6 text-body">
              {fmtUsd(totals.githubLinuxUsd)} at GitHub list rate vs {fmtUsd(totals.solvelangLinuxUsd)} on SolveLang
              Standard.
            </p>
          </div>
        </section>

        <section
          className="mt-10 rounded-3xl border border-line bg-panel p-6 sm:p-8"
          aria-labelledby="index-leaderboard-heading"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="index-leaderboard-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Measured repositories — sorted by rounding waste
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
                Every row reflects completed standard 2-core Linux jobs only. Public repositories are free on GitHub
                standard runners; list-price dollar columns show what the same workload prices to in private
                repositories ($0.006/min rounded up vs $0.004/min per second, 10s minimum).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-accent-solid" aria-hidden="true" />
                Actual run time
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-danger" aria-hidden="true" />
                Rounding tax
              </span>
            </div>
          </div>

          {/* Mobile card layout (390px-safe, zero horizontal squeeze) */}
          <div className="mt-6 space-y-4 md:hidden">
            {repos.map((row) => {
              const actualShare = Math.max(0, Math.min(100, 100 - row.roundingWastePct));
              return (
                <article key={row.repo} className="rounded-2xl border border-line bg-panel-inset p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <a
                        href={`https://github.com/${row.repo}`}
                        className="break-all font-mono text-sm font-semibold text-accent underline"
                      >
                        {row.repo}
                      </a>
                      <p className="mt-0.5 text-xs text-muted">{row.category}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-danger-soft px-2.5 py-1 font-mono text-xs font-semibold text-danger">
                      {row.roundingWastePct.toFixed(1)}% waste
                    </span>
                  </div>

                  <div
                    className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-panel"
                    aria-label={`${row.repo}: ${actualShare.toFixed(1)}% actual work, ${row.roundingWastePct.toFixed(1)}% rounding waste`}
                  >
                    <div className="bg-accent-solid" style={{ width: `${actualShare}%` }} />
                    <div className="bg-danger" style={{ width: `${row.roundingWastePct}%` }} />
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-muted">Linux jobs ({windowDays}d)</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-ink">
                        {fmtInt(row.linuxJobs)}
                        {row.truncated ? " (capped)" : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Actual / Billed min</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-ink">
                        {fmtMin(row.actualMinutes)} / {fmtInt(row.billedMinutes)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">GitHub / SolveLang list</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-ink">
                        {fmtUsd(row.githubLinuxUsd)} / {fmtUsd(row.solvelangLinuxUsd)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Linux list savings</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-success">
                        {fmtUsd(row.linuxSavingsUsd)} ({row.linuxSavingsPct.toFixed(1)}%)
                      </dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>

          {/* Desktop data table */}
          <div className="mt-6 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-[0.12em] text-muted">
                  <th scope="col" className="py-3 pr-4 font-semibold">Repository</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">Linux jobs</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">Actual min</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">Billed min</th>
                  <th scope="col" className="py-3 pr-4 font-semibold">Rounding tax</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">GitHub list</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">SolveLang</th>
                  <th scope="col" className="py-3 text-right font-semibold">Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {repos.map((row) => {
                  const actualShare = Math.max(0, Math.min(100, 100 - row.roundingWastePct));
                  return (
                    <tr key={row.repo} className="align-middle">
                      <th scope="row" className="py-3.5 pr-4 font-normal">
                        <a
                          href={`https://github.com/${row.repo}`}
                          className="font-mono text-sm font-semibold text-accent underline"
                        >
                          {row.repo}
                        </a>
                        <div className="text-xs text-muted">
                          {row.category}
                          {row.truncated ? ` · capped at ${fmtInt(dataset.maxRunsPerRepo)} runs` : ""}
                        </div>
                      </th>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-ink">
                        {fmtInt(row.linuxJobs)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-body">
                        {fmtMin(row.actualMinutes)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-ink">
                        {fmtInt(row.billedMinutes)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-2 w-24 shrink-0 overflow-hidden rounded-full bg-panel-inset">
                            <div className="bg-accent-solid" style={{ width: `${actualShare}%` }} />
                            <div className="bg-danger" style={{ width: `${row.roundingWastePct}%` }} />
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-danger">
                            {row.roundingWastePct.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-body">
                        {fmtUsd(row.githubLinuxUsd)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-ink">
                        {fmtUsd(row.solvelangLinuxUsd)}
                      </td>
                      <td className="py-3.5 text-right font-mono font-semibold tabular-nums text-success">
                        {row.linuxSavingsPct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section
          className="mt-10 grid gap-6 lg:grid-cols-2"
          aria-labelledby="reproduce-heading"
        >
          <div className="min-w-0 rounded-3xl border border-line bg-panel p-6 sm:p-8">
            <h2 id="reproduce-heading" className="text-2xl font-semibold tracking-tight">
              Reproduce any row locally (private repos too)
            </h2>
            <p className="mt-3 text-sm leading-7 text-body">
              Every row above was generated by the open-source, zero-dependency{" "}
              <a
                href="https://github.com/saiidz/solvelang/tree/main/packages/ci-check"
                className="font-semibold text-accent underline"
              >
                packages/ci-check
              </a>{" "}
              CLI. It runs strictly on your machine, calls only <code className="font-mono text-ink">api.github.com</code>{" "}
              over read-only <code className="font-mono text-ink">GET</code> requests, and sends nothing to SolveLang
              servers — so you can audit private repositories safely using your local{" "}
              <code className="font-mono text-ink">gh auth</code> token.
            </p>
            <pre className="mt-4 max-w-full overflow-x-auto rounded-2xl border border-line bg-panel-inset p-4 font-mono text-xs leading-6 text-ink sm:text-sm">
              <code>{`git clone --depth 1 https://github.com/saiidz/solvelang.git
node solvelang/packages/ci-check/index.mjs ${highest ? highest.repo : "owner/repo"} --days ${windowDays}
node solvelang/packages/ci-check/index.mjs your-org/private-repo --days 30 --markdown`}</code>
            </pre>
            <p className="mt-3 text-xs leading-6 text-muted">
              No clone needed for public repositories: run the hosted{" "}
              <Link href="/ci-bill-check/" className="font-semibold text-accent underline">
                CI Bill Check
              </Link>{" "}
              directly in the browser.
            </p>
          </div>

          <div className="min-w-0 rounded-3xl border border-line bg-panel p-6 sm:p-8">
            <h2 className="text-2xl font-semibold tracking-tight">Methodology and honest caveats</h2>
            <ul className="mt-3 list-disc space-y-2.5 pl-5 text-sm leading-6 text-body">
              <li>
                <strong className="text-ink">Exact formula:</strong> {rates.provenance}
              </li>
              <li>
                <strong className="text-ink">Rounding tax definition:</strong>{" "}
                <code className="font-mono text-ink">(billed_minutes − actual_minutes) / billed_minutes</code> across
                completed standard 2-core Linux jobs with positive duration.
              </li>
              <li>
                <strong className="text-ink">Linux-only comparison:</strong> SolveLang runners are Linux-only today.
                Windows, macOS, self-hosted, larger/ARM/GPU runners, and skipped or zero-duration jobs are excluded
                from the SolveLang comparison — never guessed and never priced at Linux rates.
              </li>
              <li>
                <strong className="text-ink">Public-repo billing note:</strong> GitHub does not charge for standard
                hosted runners on public repositories. Dollar columns show list-price equivalents for the same job
                shapes in private repositories, before plan-included minutes or volume discounts.
              </li>
              <li>
                <strong className="text-ink">Snapshot window:</strong> Captured on {capturedDate} over the trailing{" "}
                {windowDays}-day window (capped at {fmtInt(dataset.maxRunsPerRepo)} runs per repo). Re-running later
                moves the rolling window and will produce fresh figures for that period.
              </li>
            </ul>
          </div>
        </section>

        <section className="mt-10 rounded-3xl border border-line bg-panel p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">Start with 300 free Standard minutes</h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-body">
            Standard Linux minutes are $0.004/min metered per second with a 10-second minimum on fresh single-job
            machines: prepaid packs of 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400. Connect GitHub
            once and get 300 free Standard minutes — no card required, valid 30 days.
          </p>
          <nav aria-label="Related pages" className="mt-6 border-t border-line pt-5">
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
              <li>
                <Link href="/ci-bill-check/" className="text-accent underline">
                  Free CI Bill Check
                </Link>
              </li>
              <li>
                <Link href="/runner-cost-calculator/" className="text-accent underline">
                  Runner cost calculator
                </Link>
              </li>
              <li>
                <Link href="/runner-pricing-compared/" className="text-accent underline">
                  Runner pricing compared
                </Link>
              </li>
              <li>
                <Link href="/minutes-cost/" className="text-accent underline">
                  GitHub Actions minutes cost
                </Link>
              </li>
              <li>
                <Link href="/pricing/" className="text-accent underline">
                  Pricing
                </Link>
              </li>
              <li>
                <Link href="/learn/" className="text-accent underline">
                  Learn guides
                </Link>
              </li>
            </ul>
          </nav>
        </section>
      </div>
    </main>
  );
}
