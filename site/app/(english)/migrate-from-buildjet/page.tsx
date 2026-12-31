import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/migrate-from-buildjet/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Migrate from BuildJet — Same $0.004 Rate, Metered per Second",
  description: "BuildJet for GitHub Actions stopped running jobs on March 31, 2026. Move buildjet-* labels to SolveLang Standard at the same $0.004/min headline rate, metered per second instead of rounded up.",
  alternates: { canonical: "https://www.solve-lang.com/migrate-from-buildjet/" },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Migrate from BuildJet</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Migrate from BuildJet: keep the rate, lose the rounding.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">BuildJet for GitHub Actions shut down in 2026: new signups stopped on February 6 and it stopped running jobs on March 31, per BuildJet&apos;s own announcement, read December 24, 2026. If a workflow still carries a <code className="text-accent">buildjet-*</code> label, that job has no runner. This page is the cutover, with the prices stated exactly as each side published them.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What BuildJet charged (BuildJet&apos;s own pages, read December 24, 2026)</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>2 vCPU / 8 GB (<code className="text-accent">buildjet-2vcpu-ubuntu-2204</code>): $0.004/min. 4 vCPU: $0.008/min. 8 vCPU: $0.016/min. 16 vCPU: $0.032/min.</li>
          <li>Billing rounded usage up to the nearest whole minute, per BuildJet&apos;s billing page — a 40-second job billed as a full minute.</li>
          <li>BuildJet Cache gave each repository 20 GB of free cache storage per week, and BuildJet states it is interoperable with <code className="text-accent">actions/cache</code>.</li>
          <li>BuildJet&apos;s own migration advice was GitHub-hosted runners (<code className="text-accent">ubuntu-latest</code>, or <code className="text-accent">ubuntu-24.04-arm</code> for ARM).</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What SolveLang charges</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>Standard minutes: $0.004/min — the same headline rate as BuildJet&apos;s 2 vCPU runner — metered per second with a 10-second minimum, so a 40-second job costs 40 seconds.</li>
          <li>No plan fee. Prepaid packs: 5,000 minutes for $20, 25,000 for $100, 100,000 for $400. Minutes expire 12 months after purchase and never auto-renew; at a zero balance no machines launch, so you cannot be charged beyond what you bought.</li>
          <li>300 free Standard minutes when you connect GitHub, no card, valid 30 days.</li>
          <li>Honest limit: SolveLang pools are Linux. ARM, Windows and macOS jobs need another home — GitHub-hosted labels, as BuildJet itself suggested.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The cutover, step by step</h2>
        <ol className="mt-4 max-w-3xl list-decimal space-y-2 pl-6 leading-7 text-muted">
          <li>Inventory every <code className="text-accent">buildjet-</code> label and every <code className="text-accent">buildjet/cache</code> step in <code className="text-accent">.github/workflows/</code>.</li>
          <li>Connect the repository in your SolveLang account and claim the 300 free Standard minutes.</li>
          <li>Swap the label on one job first and run it, before touching the rest:</li>
        </ol>
        <pre className="mt-4 max-w-3xl whitespace-pre-wrap break-all rounded-xl bg-canvas p-4 text-sm leading-6 text-accent">{`jobs:
  test:
    # was: runs-on: buildjet-2vcpu-ubuntu-2204
    runs-on: [self-hosted, solvelang-runners-standard]`}</pre>
        <ol start={4} className="mt-4 max-w-3xl list-decimal space-y-2 pl-6 leading-7 text-muted">
          <li>Swap <code className="text-accent">buildjet/cache@v4</code> for <code className="text-accent">actions/cache</code> with the same path and key — BuildJet states the two are interoperable.</li>
          <li>For jobs that used 8–16 vCPU BuildJet runners, use the High-Power pool label <code className="text-accent">[self-hosted, solvelang-runners-high-power]</code> (16-vCPU-class Linux, separate balance) or split the job; Standard is 2-vCPU-class.</li>
          <li>Uninstall the BuildJet GitHub App once no workflow references it, so nothing queues against a dead label again.</li>
        </ol>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The same month, both ways</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Worked example, arithmetic shown: 10,000 minutes of 2 vCPU Linux jobs. At BuildJet&apos;s published rate that was 10,000 × $0.004 = $40, plus whatever whole-minute rounding added job by job. On SolveLang it is 10,000 × $0.004 = $40 at most — less whenever jobs end mid-minute, because metering is per second. The headline rate does not change; the rounding does. Sources: <a href="https://buildjet.com/for-github-actions/blog/we-are-shutting-down" className="font-semibold text-accent">BuildJet shutdown announcement</a>, <a href="https://buildjet.com/for-github-actions/docs/about/pricing" className="font-semibold text-accent">BuildJet pricing</a> and <a href="https://buildjet.com/for-github-actions/docs/about/billing" className="font-semibold text-accent">BuildJet billing</a>, all read December 24, 2026.</p>
        <p className="mt-10 leading-7 text-muted">Price your own repository&apos;s real runs first: <a href="/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=migrate-from-buildjet" className="font-semibold text-accent">the free CI Bill Check</a>. Standard minutes are $0.004/min metered per second (10-second minimum): packs of 5,000 minutes for $20, 25,000 for $100 and 100,000 for $400. Connect GitHub and get 300 free Standard minutes, no card, valid 30 days.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Runner minutes pricing</a></li>
            <li><a href="/migrate-from-cirrus-ci/" className="font-semibold text-accent">Migrate from Cirrus CI</a></li>
            <li><a href="/runner-pricing-compared/" className="font-semibold text-accent">Runner pricing compared</a></li>
            <li><a href="/github-actions-alternatives/" className="font-semibold text-accent">GitHub Actions alternatives</a></li>
            <li><a href="/docs/runner-minutes/" className="font-semibold text-accent">Runner minutes guide</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
