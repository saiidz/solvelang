import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/starsling-alternative/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "StarSling Alternative — $0.004/min Billed by the Second",
  description: "StarSling bills 2 vCPU runners at $0.004/min by the second — the same headline rate and meter as SolveLang Standard. Usage billing vs prepaid packs, dated side by side.",
  alternates: { canonical: "https://www.solve-lang.com/starsling-alternative/" },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang StarSling Alternative</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">StarSling alternative: same rate, same meter — different billing shape.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">StarSling bills GitHub Actions runners by the second at the same $0.004/min headline as SolveLang Standard, with no one-minute minimum. This is the closest comparison on this site: identical rate, identical meter. What differs is how you pay — StarSling meters usage against your account, SolveLang sells prepaid packs — and the size of the free start.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What StarSling charges (StarSling&apos;s own pricing, read December 27, 2026)</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>Pay by the second, no one-minute minimum: 2 vCPU / 8 GB at $0.004/min, the 4 vCPU default at $0.008/min, scaling to 64 vCPU at $0.128/min.</li>
          <li>2,000 free 2-vCPU-equivalent minutes for your first month (worth $8 of compute), no credit card required to start; usage-based billing after that, Enterprise by negotiation.</li>
          <li>Runners are AMD EPYC machines on Ubuntu 24.04 or 26.04; paid plans state a 99.99% runner-availability SLA.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What SolveLang charges</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>$0.004/min for Standard minutes, metered per second with a 10-second minimum — a 40-second job costs 40 seconds, not a rounded minute.</li>
          <li>Prepaid packs, paid in full up front: 5,000 for $20, 25,000 for $100, 100,000 for $400. Minutes expire 12 months after purchase and never auto-renew; your balance and its expiry are always visible in your account.</li>
          <li>300 free Standard minutes when you connect GitHub, no card, valid 30 days. Every minute carries Job Protection: billed only for jobs a SolveLang machine actually ran, exactly once.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The same month, both ways</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Worked example, arithmetic shown: 10,000 minutes of 2 vCPU Linux jobs in an ongoing month. StarSling: 10,000 × $0.004 = $40. SolveLang: 10,000 × $0.004 = $40 — the meters agree to the cent. In your first month, if both free allowances are fully used at 2 vCPU: StarSling meters (10,000 − 2,000) × $0.004 = $32; SolveLang draws the 300 free minutes first, then (10,000 − 300) × $0.004 = $38.80 from packs. StarSling&apos;s opening allowance is larger. SolveLang&apos;s counterweight is shape, not rate: a prepaid pack is a fixed ceiling that cannot auto-renew or surprise you, and it meters under Job Protection&apos;s exactly-once reconciliation.</p>

        <p className="mt-10 leading-7 text-muted">Price your own repository&apos;s real runs under both meters: <a href="/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=starsling-alternative" className="font-semibold text-accent">the free CI Bill Check</a>. Standard minutes are $0.004/min metered per second (10-second minimum): packs of 5,000 minutes for $20, 25,000 for $100 and 100,000 for $400. Connect GitHub and get 300 free Standard minutes, no card, valid 30 days.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Runner minutes pricing</a></li>
            <li><a href="/runner-pricing-compared/" className="font-semibold text-accent">Runner pricing compared</a></li>
            <li><a href="/github-actions-alternatives/" className="font-semibold text-accent">GitHub Actions alternatives</a></li>
            <li><a href="/depot-alternative/" className="font-semibold text-accent">Depot alternative</a></li>
            <li><a href="/blacksmith-alternative/" className="font-semibold text-accent">Blacksmith alternative</a></li>
            <li><a href="/beam-alternative/" className="font-semibold text-accent">Beam alternative</a></li>
            <li><a href="/warpbuild-alternative/" className="font-semibold text-accent">WarpBuild alternative</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
