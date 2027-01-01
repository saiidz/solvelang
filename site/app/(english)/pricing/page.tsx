import type { Metadata } from "next";
import Link from "next/link";
import { billingAvailability } from "../../product-capabilities";
import { JsonLd } from "../../components/JsonLd";
import { allProductsJsonLd } from "../../components/productJsonLd";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/pricing/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "GitHub Actions Runner Pricing — Per-Second Minutes from $0.004/min",
  description:
    "Every SolveLang price on one page: per-second runner minutes, AI PR verification, merge governance, Team Context seats, API plans, and the Repo Fix Audit.",
  alternates: { canonical: "https://www.solve-lang.com/pricing/" },
};

const tracks = [
  {
    name: "Runner Minutes",
    blurb:
      "GitHub Actions runner minutes metered per second from each job's own start and finish — no per-minute round-up. Buy a pack once, connect GitHub, and queued jobs run on fresh SolveLang-provisioned Linux machines.",
    lines: [
      "300 free Standard minutes to start (trial, once per GitHub account)",
      "Standard — $0.004/min: 5,000 minutes for $20 · 25,000 for $100 · 100,000 for $400",
      "High-Power and Premium ladders are published on the services page",
    ],
    href: "/services/",
    cta: "See the full runner shelf",
  },
  {
    name: "Verification",
    blurb:
      "AI PR verification that re-checks claims against the real tree and posts proof — free for public repositories. Private repositories run through the pilot, then a monthly tier.",
    lines: [
      "Public repositories — free",
      "Pilot — $900 one-time, up to 200 PR checks",
      "Starter — $100/mo · Team — $200/mo · Scale — $400/mo",
    ],
    href: "/ai-code-verification/",
    cta: "See how verification works",
  },
  {
    name: "Merge Governance",
    blurb:
      "Process Solution merge governance: binding rules, kill switches, and an audit trail for every merge, priced per developer.",
    lines: [
      "Indie — $19 per developer/mo",
      "Regular — $20 per developer/mo ($240/yr)",
      "Plus — $50 per developer/mo ($600/yr)",
    ],
    href: "/process-solution/",
    cta: "See merge governance",
  },
  {
    name: "Team Context",
    blurb:
      "Hosted Solve Context for your team: shared, versioned context that AI coding tools read before they write code.",
    lines: ["$8 per active seat/mo"],
    href: "/services/",
    cta: "See Team Context",
  },
  {
    name: "API Access",
    blurb:
      "Monthly weighted-credit API plans for the SolveLang API and repository-audit integrations. Every plan has a hard monthly limit and renews monthly until canceled.",
    lines: [
      "Developer — $49/mo · 1,000 credits · 2 API keys",
      "Pro — $199/mo · 10,000 credits · 3 API keys",
      "Business — $699/mo · 50,000 credits · 5 API keys",
    ],
    href: "/api-pricing/",
    cta: "Compare API plans",
  },
  {
    name: "Services",
    blurb: "Fixed-scope work, priced up front.",
    lines: [
      "Repo Fix Audit — $399 one-time: a full audit of your repository with a written findings report",
      "PR Clear — preview: not bookable yet, and it carries no price until it is",
    ],
    href: "/repo-fix-audit/",
    cta: "See the Repo Fix Audit",
  },
] as const;

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-canvas px-6 py-16 text-ink">
      <JsonLd id="pricing-products-json-ld" data={allProductsJsonLd} />
      <section className="mx-auto max-w-4xl">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">SolveLang pricing</p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight">Every price, on one page</h1>
        <p className="mt-5 leading-7 text-body">
          Start with the three hero products — Runner Minutes, Verification, and Merge Governance. Everything else
          SolveLang sells is under Also available below, at the same published prices.
        </p>
        <p className="mt-4 leading-7 text-body">
          Not sure what CI costs you today? <Link className="font-semibold text-accent" href="/ci-bill-check/">Check your CI bill free</Link>, then claim 300 free runner minutes.
        </p>
        <p className="mt-4 leading-7 text-body">{billingAvailability}</p>
      </section>
      <section className="mx-auto mt-12 grid max-w-4xl gap-6" aria-label="Hero products">
        {tracks.slice(0, 3).map((track) => (
          <article key={track.name} className="rounded-3xl border bg-panel p-8">
            <h2 className="text-2xl font-bold tracking-tight">{track.name}</h2>
            <p className="mt-3 leading-7 text-body">{track.blurb}</p>
            <ul className="mt-4 space-y-2 leading-7 text-body">
              {track.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <Link
              className="mt-6 inline-flex rounded-xl bg-canvas px-5 py-3 font-semibold text-ink hover:bg-panel-alt"
              href={track.href}
            >
              {track.cta}
            </Link>
          </article>
        ))}
      </section>
      <section className="mx-auto mt-12 max-w-4xl" aria-label="Also available">
        <h2 className="text-2xl font-bold tracking-tight">Also available</h2>
        <p className="mt-3 leading-7 text-body">Same products, same prices, compact rows — each links to its own page.</p>
        <div className="mt-6 grid gap-3">
          {tracks.slice(3).map((track) => (
            <article key={track.name} className="flex flex-col gap-2 rounded-3xl border bg-panel p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-bold tracking-tight">{track.name}</h3>
                <p className="mt-1 leading-6 text-body">{track.lines.join(" · ")}</p>
              </div>
              <Link className="shrink-0 font-semibold text-accent" href={track.href}>{track.cta} →</Link>
            </article>
          ))}
        </div>
      </section>
      <section className="mx-auto mt-12 max-w-4xl rounded-3xl border bg-panel p-8">
        <h2 className="text-2xl font-bold tracking-tight">Compare before you buy</h2>
        <p className="mt-3 leading-7 text-body">
          Every comparison below is dated, sourced from each provider&apos;s own published pages, and states where
          the other option wins.
        </p>
        <ul className="mt-4 grid gap-2 leading-7 sm:grid-cols-2">
          <li><Link className="font-semibold text-accent" href="/merge-queue-alternatives/">Merge queue alternatives, compared</Link></li>
          <li><Link className="font-semibold text-accent" href="/vs/mergify/">SolveLang vs Mergify</Link></li>
          <li><Link className="font-semibold text-accent" href="/vs/coderabbit/">Verification vs CodeRabbit</Link></li>
          <li><Link className="font-semibold text-accent" href="/vs/qodo/">Verification vs Qodo</Link></li>
          <li><Link className="font-semibold text-accent" href="/runner-pricing-compared/">Runner pricing compared</Link></li>
          <li><Link className="font-semibold text-accent" href="/github-actions-alternatives/">GitHub Actions alternatives</Link></li>
          <li><Link className="font-semibold text-accent" href="/depot-alternative/">Depot alternative</Link></li>
          <li><Link className="font-semibold text-accent" href="/namespace-pricing/">Namespace pricing, explained</Link></li>
          <li><Link className="font-semibold text-accent" href="/runson-alternative/">RunsOn alternative</Link></li>
          <li><Link className="font-semibold text-accent" href="/blacksmith-alternative/">Blacksmith alternative</Link></li>
          <li><Link className="font-semibold text-accent" href="/beam-alternative/">Beam alternative</Link></li>
          <li><Link className="font-semibold text-accent" href="/starsling-alternative/">StarSling alternative</Link></li>
          <li><Link className="font-semibold text-accent" href="/warpbuild-alternative/">WarpBuild alternative</Link></li>
          <li><Link className="font-semibold text-accent" href="/learn/">Learn guides</Link></li>
        </ul>
      </section>
      <section className="mx-auto mt-12 max-w-4xl">
        <p className="text-sm leading-6 text-muted">
          Prices are in USD. Runner-minutes prices include tax. Paid priority and provider-backed execution remain
          separate gates. API plans are listed in full on the <Link href="/api-pricing/">API pricing page</Link>.
        </p>
      </section>
    </main>
  );
}
