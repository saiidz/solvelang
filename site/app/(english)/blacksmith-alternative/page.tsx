import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/blacksmith-alternative/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Blacksmith Alternative — $0.004/min and 3,000 Free Minutes Monthly",
  description: "Blacksmith bills Ubuntu x64 runners at $0.004/min with 3,000 free minutes a month. SolveLang Standard is the same $0.004/min metered per second, prepaid packs, no plan fee.",
  alternates: { canonical: "https://www.solve-lang.com/blacksmith-alternative/" },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Blacksmith Alternative</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Blacksmith alternative: same headline rate, different meter.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">Blacksmith is a serious runner service, and its 2 vCPU Linux headline rate is exactly SolveLang&apos;s: $0.004/min. Two things differ underneath that headline — Blacksmith publishes and bills by the minute, SolveLang meters by the second — and Blacksmith includes 3,000 free minutes every month where SolveLang starts you with 300 free minutes once.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What Blacksmith charges (Blacksmith&apos;s own pricing, read December 27, 2026)</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>Ubuntu x64, 2 vCPU: $0.004/min, published per minute — the same headline rate as SolveLang Standard.</li>
          <li>3,000 free min/mo included, no credit card required to start.</li>
          <li>Sizes scale from that base (4, 8, 16, 32 vCPU); Windows x64 is $0.008/min and Ubuntu ARM $0.0025/min on the same page.</li>
          <li>Add-ons are priced separately, for example Docker layer caching and sticky disks at $0.50/GB/mo.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What SolveLang charges</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>$0.004/min for Standard minutes, metered per second with a 10-second minimum — a 40-second job costs 40 seconds, not a rounded minute.</li>
          <li>No plan fee, no monthly allowance to use or lose. Minutes are prepaid packs: 5,000 for $20, 25,000 for $100, 100,000 for $400.</li>
          <li>300 free Standard minutes when you connect GitHub, no card, valid 30 days.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The same month, both ways</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Worked example, arithmetic shown: 10,000 minutes of 2 vCPU Linux jobs. Blacksmith: (10,000 − 3,000 free) × $0.004 = $28. SolveLang: 10,000 × $0.004 = $40 in prepaid packs. Now change the shape to short jobs — 10,000 jobs averaging 40 seconds is 6,667 actual minutes. Blacksmith bills those as 10,000 whole minutes, less the 3,000 free: still $28. SolveLang meters the seconds: 6,667 × $0.004 ≈ $26.67. Blacksmith&apos;s recurring free allowance is larger; the per-second meter wins exactly when your jobs are short. This page exists so both numbers are on the table when you decide.</p>

        <p className="mt-10 leading-7 text-muted">Price your own repository&apos;s real runs under both meters: <a href="/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=blacksmith-alternative" className="font-semibold text-accent">the free CI Bill Check</a>. Standard minutes are $0.004/min metered per second (10-second minimum): packs of 5,000 minutes for $20, 25,000 for $100 and 100,000 for $400. Connect GitHub and get 300 free Standard minutes, no card, valid 30 days.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Runner minutes pricing</a></li>
            <li><a href="/runner-pricing-compared/" className="font-semibold text-accent">Runner pricing compared</a></li>
            <li><a href="/github-actions-alternatives/" className="font-semibold text-accent">GitHub Actions alternatives</a></li>
            <li><a href="/depot-alternative/" className="font-semibold text-accent">Depot alternative</a></li>
            <li><a href="/beam-alternative/" className="font-semibold text-accent">Beam alternative</a></li>
            <li><a href="/starsling-alternative/" className="font-semibold text-accent">StarSling alternative</a></li>
            <li><a href="/warpbuild-alternative/" className="font-semibold text-accent">WarpBuild alternative</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
