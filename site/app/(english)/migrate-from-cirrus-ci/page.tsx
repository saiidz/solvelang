import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/migrate-from-cirrus-ci/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Migrate from Cirrus CI — .cirrus.yml to GitHub Actions, Priced",
  description: "Cirrus CI shut down June 1, 2026 when Cirrus Labs joined OpenAI. Translate .cirrus.yml Linux tasks to GitHub Actions on SolveLang per-second minutes, with macOS and FreeBSD limits stated plainly.",
  alternates: { canonical: "https://www.solve-lang.com/migrate-from-cirrus-ci/" },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Migrate from Cirrus CI</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Migrate from Cirrus CI: the Linux half is a rewrite, not a label swap.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">Cirrus Labs announced on April 7, 2026 that it was joining OpenAI, that Cirrus Runners would stop accepting new customers, and that Cirrus CI would shut down effective June 1, 2026 — read on cirruslabs.org, December 24, 2026. Cirrus CI was a platform, not a runner label: a <code className="text-accent">.cirrus.yml</code> task graph has to become GitHub Actions workflows. This page maps that translation and prices the Linux half.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What Cirrus CI charged (last published model)</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>Compute credits at $1 each, billed per second of CPU time: Linux and FreeBSD at 3 credits per 1,000 vCPU-minutes, Windows at 4, Apple Silicon at 15 — from the Cirrus CI documentation.</li>
          <li>That made a 2 vCPU Linux minute $0.006 (2 × $0.003), before any seat or plan terms that applied to private organization repositories.</li>
          <li>Public repositories had a free monthly credit allowance; it ended with the service on June 1, 2026.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What SolveLang charges, and what it does not run</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>Standard Linux minutes: $0.004/min for 2-vCPU-class machines, metered per second with a 10-second minimum. Prepaid packs: 5,000 for $20, 25,000 for $100, 100,000 for $400. No plan fee, no seat fee.</li>
          <li>300 free Standard minutes when you connect GitHub, no card, valid 30 days — enough to prove the translated workflow before buying anything.</li>
          <li>Honest limits: SolveLang pools are Linux only. Cirrus macOS, Windows and FreeBSD tasks have no SolveLang equivalent today; those jobs belong on GitHub-hosted runners or a platform that still sells those operating systems. Price the macOS half separately before committing — it is usually where the invoice lives.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The translation, concept by concept</h2>
        <div className="mt-6 max-w-4xl overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm leading-6">
            <caption className="pb-3 text-left font-semibold text-ink">Cirrus CI concepts and their GitHub Actions equivalents on SolveLang runners</caption>
            <thead>
              <tr className="border-b border-line text-ink">
                <th scope="col" className="py-2 pr-4 font-semibold">In .cirrus.yml</th>
                <th scope="col" className="py-2 font-semibold">In .github/workflows/</th>
              </tr>
            </thead>
            <tbody className="text-muted">
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">task</th><td className="py-2">job, with <code className="text-accent">runs-on: [self-hosted, solvelang-runners-standard]</code> for Linux</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">container / image</th><td className="py-2">job <code className="text-accent">container:</code> image, or setup actions on the runner image</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">script / install_script</th><td className="py-2">steps with <code className="text-accent">run:</code> commands, in order</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">depends_on</th><td className="py-2"><code className="text-accent">needs:</code> between jobs</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">matrix</th><td className="py-2"><code className="text-accent">strategy.matrix</code></td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">cache</th><td className="py-2"><code className="text-accent">actions/cache</code> with an explicit path and key</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">artifacts</th><td className="py-2"><code className="text-accent">actions/upload-artifact</code></td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">only_if / trigger conditions</th><td className="py-2">workflow <code className="text-accent">on:</code> triggers plus job <code className="text-accent">if:</code> conditions</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">macOS / Windows / FreeBSD task</th><td className="py-2">No SolveLang equivalent — GitHub-hosted or another platform</td></tr>
            </tbody>
          </table>
        </div>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The same Linux month, both ways</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Worked example, arithmetic shown: 10,000 minutes of 2 vCPU Linux work. At Cirrus CI&apos;s last published credit rate that was 10,000 × 2 × $0.003 = $60. On SolveLang Standard it is 10,000 × $0.004 = $40 at most, and less whenever jobs end mid-minute, because metering is per second. That comparison covers Linux only; it says nothing about macOS, where SolveLang has no runner to sell you. Sources: <a href="https://cirruslabs.org/" className="font-semibold text-accent">Cirrus Labs announcement</a> and the <a href="https://github.com/cirruslabs/cirrus-ci-docs" className="font-semibold text-accent">Cirrus CI documentation repository</a>, read December 24, 2026.</p>
        <p className="mt-10 leading-7 text-muted">Start with one translated Linux task on the free minutes, then price the rest: <a href="/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=migrate-from-cirrus-ci" className="font-semibold text-accent">the free CI Bill Check</a>. Standard minutes are $0.004/min metered per second (10-second minimum): packs of 5,000 minutes for $20, 25,000 for $100 and 100,000 for $400. Connect GitHub and get 300 free Standard minutes, no card, valid 30 days.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Runner minutes pricing</a></li>
            <li><a href="/migrate-from-buildjet/" className="font-semibold text-accent">Migrate from BuildJet</a></li>
            <li><a href="/runner-pricing-compared/" className="font-semibold text-accent">Runner pricing compared</a></li>
            <li><a href="/github-actions-alternatives/" className="font-semibold text-accent">GitHub Actions alternatives</a></li>
            <li><a href="/docs/runner-minutes/" className="font-semibold text-accent">Runner minutes guide</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
