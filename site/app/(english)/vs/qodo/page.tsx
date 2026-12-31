import type { Metadata } from "next";
import { JsonLd } from "../../../components/JsonLd";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/vs/qodo/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "SolveLang Verification vs Qodo — Analysis vs Execution",
  description: "Qodo Merge analyzes pull requests and comments. SolveLang Verification executes your own checks against the combined tree and grades every finding verified, failed, or unverified. Both, side by side, from each product's own pages.",
  alternates: { canonical: "https://www.solve-lang.com/vs/qodo/" },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": "https://www.solve-lang.com/vs/qodo/#faq",
  mainEntity: [
    {
      "@type": "Question",
      name: "Does Qodo run my test suite?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Qodo Merge is documented as analysis; its Evidence tab shows code references, not execution results.",
      },
    },
    {
      "@type": "Question",
      name: "How is Qodo priced?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Pooled credits at $0.015 per credit (its pricing page), in packs from $30/month; credits expire monthly, and there is no permanent free tier — a 14-day trial instead.",
      },
    },
    {
      "@type": "Question",
      name: "What does SolveLang Verification cost?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Free for public repositories, no card. Private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.",
      },
    },
    {
      "@type": "Question",
      name: "Can verification block a bad merge?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "In enforce mode, the check concludes failure when evidence fails, so branch protection can require it. Report-only mode — the default — never blocks.",
      },
    },
    {
      "@type": "Question",
      name: "Where is the proof?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "A public backtest of 13 real PRs: 117 graded findings, 19.7% unverified, zero false verified labels — published on the verification backtest page.",
      },
    },
  ],
};

const rows = [
  { question: "Core action", qodo: "Analyzes the diff and comments", solvelang: "Runs your checks and grades the results" },
  { question: "Executes your tests/build to check a finding", qodo: "No", solvelang: "Yes, on the combined tree" },
  { question: "“Evidence” means", qodo: "Code references and context", solvelang: "Executed run results behind each grade" },
  { question: "Finding labels", qodo: "Category + severity", solvelang: "Verified / failed / unverified" },
  { question: "Can it block a merge", qodo: "No blocking documented", solvelang: "Enforce mode fails the check on failed evidence" },
  { question: "Price shape", qodo: "Credits at $0.015/credit, packs from $30/mo, credits expire monthly; no permanent free tier", solvelang: "Free for public repos; private repos: $900 pilot, then $100-$400/mo tiers" },
];

export default function VsQodoPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <JsonLd id="vs-qodo-faq-json-ld" data={faqJsonLd} />
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Verification vs Qodo</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Qodo analyzes the change. SolveLang runs it.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">Qodo Merge reviews pull requests by analysis: it reads the change and comments, with an “Evidence” tab that shows code references. SolveLang Verification takes the other path: it runs your repository’s own checks against the combined tree and grades every finding on what the runs actually showed. Facts below are from each product’s own published pages, read November 26, 2026.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What Qodo Merge does</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Qodo Merge posts a summary and inline comments on the pull request. Findings are counted by category — Bugs, Rule violations, Requirement gaps, Cross-repo conflicts — with severity, under a rules system; its approval workflows are labeled “Research Preview” in its own docs. The documentation describes analysis only: the repository’s tests and build are never executed to check a finding, and no merge blocking is documented. Its per-finding “Evidence” tab shows code references and context, not execution results.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What SolveLang Verification does</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Verification installs as a GitHub App and works on the pull request itself. The combined tree — the tree as it will land — is built, the repository’s own checks run on SolveLang’s runner fleet, and a check run plus a receipt comment are posted on the PR. Findings are graded verified, failed, or unverified against executed evidence, and every run is written to an audit log. It starts report-only; enforce mode is a per-repository switch that fails the check when evidence fails.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Side by side</h2>
        <div className="mt-6 max-w-4xl overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm leading-6">
            <caption className="pb-3 text-left font-semibold text-ink">Qodo Merge and SolveLang Verification, from each product’s own published pages, read November 26, 2026</caption>
            <thead>
              <tr className="border-b border-line text-ink">
                <th scope="col" className="py-2 pr-4 font-semibold">Question</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Qodo Merge</th>
                <th scope="col" className="py-2 font-semibold">SolveLang Verification</th>
              </tr>
            </thead>
            <tbody className="text-muted">
              {rows.map((row) => (
                <tr key={row.question} className="border-b border-line">
                  <th scope="row" className="py-2 pr-4 font-semibold text-ink">{row.question}</th>
                  <td className="py-2 pr-4">{row.qodo}</td>
                  <td className="py-2">{row.solvelang}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Which one fits</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Qodo suits teams that want a rules-driven AI reviewer across GitHub, GitLab, Bitbucket and Azure DevOps. Verification suits the moment before merge, when the question is not “what does the diff look like?” but “what did the checks prove, and what remains unverified?”</p>
        <section className="mt-12" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Does Qodo run my test suite?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">No. Qodo Merge is documented as analysis; its Evidence tab shows code references, not execution results.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">How is Qodo priced?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Pooled credits at $0.015 per credit (its pricing page), in packs from $30/month; credits expire monthly, and there is no permanent free tier — a 14-day trial instead.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What does SolveLang Verification cost?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Free for public repositories, no card. Private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Can verification block a bad merge?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">In enforce mode, the check concludes failure when evidence fails, so branch protection can require it. Report-only mode — the default — never blocks.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Where is the proof?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">A public backtest of 13 real PRs: 117 graded findings, 19.7% unverified, zero false “verified” labels — <a href="/verification/backtest/" className="font-semibold text-accent">the verification backtest</a>.</p>
            </article>
          </div>
        </section>
        <p className="mt-10 leading-7 text-muted">Verify your repository free: <a href="https://verify.solve-lang.com/install?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=vs-qodo" className="font-semibold text-accent">install SolveLang Verification</a> — free for public repositories, report-only by default. Or read the public proof first: <a href="/verification/proof/" className="font-semibold text-accent">the graded proof page</a>.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Verification pricing</a></li>
            <li><a href="/ai-code-verification/" className="font-semibold text-accent">What AI code verification means</a></li>
            <li><a href="/vs/coderabbit/" className="font-semibold text-accent">Verification vs CodeRabbit</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
