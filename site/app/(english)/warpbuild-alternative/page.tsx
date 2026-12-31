import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/warpbuild-alternative/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "WarpBuild Alternative — $0.004/min Billed per Minute",
  description: "WarpBuild bills Linux x86-64 runners at $0.004/min per minute. SolveLang Standard is the same $0.004/min metered per second in prepaid packs — short jobs bill seconds, not rounded minutes.",
  alternates: { canonical: "https://www.solve-lang.com/warpbuild-alternative/" },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang WarpBuild Alternative</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">WarpBuild alternative: same $0.004 headline, different meter.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">WarpBuild is a serious runner service whose Linux x86-64 headline rate is exactly SolveLang Standard&apos;s: $0.004/min. WarpBuild bills those minutes per minute; SolveLang meters per second in prepaid packs. At whole-minute jobs the two bills are identical — the meter is the whole argument, so this page puts both shapes of month side by side.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What WarpBuild charges (WarpBuild&apos;s own pricing, read December 27, 2026)</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>GitHub Actions runners billed per minute: Linux x86-64, 2 vCPU / 8 GB at $0.004/min; 4 vCPU $0.008/min, scaling to 32 vCPU at $0.064/min.</li>
          <li>Linux arm64 starts at $0.003/min for 2 vCPU; Windows and macOS runners are priced on the same page.</li>
          <li>You can sign up without a credit card and add a payment method when you reach the free usage limit (the limit amount is not published on their pricing page as read).</li>
          <li>Cache and storage add-ons are priced separately, for example cache storage at $0.20 per GB-month.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What SolveLang charges</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>$0.004/min for Standard minutes, metered per second with a 10-second minimum — a 40-second job costs 40 seconds, not a rounded minute.</li>
          <li>No plan fee. Minutes are prepaid packs: 5,000 for $20, 25,000 for $100, 100,000 for $400 — paid in full up front, expiring 12 months after purchase, never auto-renewing.</li>
          <li>300 free Standard minutes when you connect GitHub, no card, valid 30 days.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The same month, both ways</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Worked example, arithmetic shown: 10,000 minutes of 2 vCPU Linux jobs. WarpBuild: 10,000 × $0.004 = $40. SolveLang: 10,000 × $0.004 = $40 in prepaid packs. Identical — until the jobs get short. Change the shape to 10,000 jobs averaging 40 seconds (6,667 actual minutes): WarpBuild bills per minute, so 10,000 billed minutes = $40; SolveLang meters the seconds, 6,667 × $0.004 ≈ $26.67. The per-second meter is worth $13.33 in that month and $0 in the whole-minute month. Measure your own job lengths before you choose either meter.</p>

        <p className="mt-10 leading-7 text-muted">Price your own repository&apos;s real runs under both meters: <a href="/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=warpbuild-alternative" className="font-semibold text-accent">the free CI Bill Check</a>. Standard minutes are $0.004/min metered per second (10-second minimum): packs of 5,000 minutes for $20, 25,000 for $100 and 100,000 for $400. Connect GitHub and get 300 free Standard minutes, no card, valid 30 days.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Runner minutes pricing</a></li>
            <li><a href="/runner-pricing-compared/" className="font-semibold text-accent">Runner pricing compared</a></li>
            <li><a href="/github-actions-alternatives/" className="font-semibold text-accent">GitHub Actions alternatives</a></li>
            <li><a href="/depot-alternative/" className="font-semibold text-accent">Depot alternative</a></li>
            <li><a href="/blacksmith-alternative/" className="font-semibold text-accent">Blacksmith alternative</a></li>
            <li><a href="/beam-alternative/" className="font-semibold text-accent">Beam alternative</a></li>
            <li><a href="/starsling-alternative/" className="font-semibold text-accent">StarSling alternative</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
