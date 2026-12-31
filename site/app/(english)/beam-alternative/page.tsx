import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/beam-alternative/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Beam Alternative — $0.003/min Billed by the Second",
  description: "Beam bills 2 vCPU GitHub Actions runners at $0.003/min by the second — a lower headline than SolveLang's $0.004/min. SolveLang is prepaid per-second packs with 300 free minutes; both meters, dated.",
  alternates: { canonical: "https://www.solve-lang.com/beam-alternative/" },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Beam Alternative</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Beam alternative: their headline rate is lower. Read the rest.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">Beam runs GitHub Actions jobs on fresh Ubuntu VMs and bills by the second, like SolveLang — but its published 2 vCPU rate is $0.003/min against SolveLang Standard&apos;s $0.004/min. If headline rate is your only criterion, Beam is the cheaper runner. The rest of this page is what differs once the rate is on the table: how you pay, what a minute costs when a job dies mid-run, and what you can try before spending anything.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What Beam charges (Beam&apos;s own runner docs, read December 27, 2026)</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>2 vCPU / 8 GiB: $0.003/min. Sizes scale by the second: 4 vCPU $0.006/min, 8 vCPU $0.012/min, 16 vCPU $0.024/min, 32 vCPU $0.048/min (Performance tier rates).</li>
          <li>Beam bills runner compute by the second while the VM is running; each size includes 50 GiB of writable disk.</li>
          <li>Each job starts on a fresh Ubuntu 24.04 VM following GitHub&apos;s runner image, and the VM is deleted when the job ends.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What SolveLang charges</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>$0.004/min for Standard minutes, metered per second with a 10-second minimum — a 40-second job costs 40 seconds, not a rounded minute.</li>
          <li>Prepaid packs, paid in full up front: 5,000 for $20, 25,000 for $100, 100,000 for $400. Minutes expire 12 months after purchase and never auto-renew; there is no meter running against a card.</li>
          <li>300 free Standard minutes when you connect GitHub, no card, valid 30 days — billed under Job Protection: only for jobs a SolveLang machine actually ran, exactly once, with a reconciliation pass behind every finished job.</li>
        </ul>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The same month, both ways</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Worked example, arithmetic shown: 10,000 minutes of 2 vCPU Linux jobs. Beam: 10,000 × $0.003 = $30. SolveLang: 10,000 × $0.004 = $40, bought as prepaid packs. On headline rate alone Beam wins this example, and this page will not pretend otherwise. What the $40 buys instead is a fixed, prepaid ceiling — the pack is the whole charge, minutes never auto-renew — plus exactly-once Job Protection billing. If neither matters to you, Beam&apos;s rate is lower and you should take it.</p>

        <p className="mt-10 leading-7 text-muted">Price your own repository&apos;s real runs under both meters: <a href="/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=beam-alternative" className="font-semibold text-accent">the free CI Bill Check</a>. Standard minutes are $0.004/min metered per second (10-second minimum): packs of 5,000 minutes for $20, 25,000 for $100 and 100,000 for $400. Connect GitHub and get 300 free Standard minutes, no card, valid 30 days.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Runner minutes pricing</a></li>
            <li><a href="/runner-pricing-compared/" className="font-semibold text-accent">Runner pricing compared</a></li>
            <li><a href="/github-actions-alternatives/" className="font-semibold text-accent">GitHub Actions alternatives</a></li>
            <li><a href="/depot-alternative/" className="font-semibold text-accent">Depot alternative</a></li>
            <li><a href="/blacksmith-alternative/" className="font-semibold text-accent">Blacksmith alternative</a></li>
            <li><a href="/starsling-alternative/" className="font-semibold text-accent">StarSling alternative</a></li>
            <li><a href="/warpbuild-alternative/" className="font-semibold text-accent">WarpBuild alternative</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
