import type { Metadata } from "next";
import { JsonLd } from "../../components/JsonLd";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/github-ai-pr-verification/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "GitHub AI PR Verification — Checks That Run Before Merge",
  description: "Install SolveLang Verification on GitHub and every pull request — agent-authored or human — gets a check run and a graded receipt: findings verified, failed, or unverified against checks executed on the combined tree.",
  alternates: { canonical: "https://www.solve-lang.com/github-ai-pr-verification/" },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": "https://www.solve-lang.com/github-ai-pr-verification/#faq",
  mainEntity: [
    {
      "@type": "Question",
      name: "What permissions does the app need?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Only what verification needs: it posts check runs and receipt comments and reads the pull request's contents to build the combined tree. The exact permission list lives on the install page.",
      },
    },
    {
      "@type": "Question",
      name: "Does it work with branch protection?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes: in enforce mode the verification check concludes success or failure, and branch protection can require it.",
      },
    },
    {
      "@type": "Question",
      name: "What appears on the PR?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "A check run and a receipt comment: checks executed, findings with grades, and the unverified share.",
      },
    },
    {
      "@type": "Question",
      name: "Is it free?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Free for public repositories, no card. Private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.",
      },
    },
    {
      "@type": "Question",
      name: "Where can I see a real receipt?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "The public proof page publishes graded runs from the proof repository.",
      },
    },
  ],
};

export default function GitHubAiPrVerificationPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <JsonLd id="github-ai-pr-verification-faq-json-ld" data={faqJsonLd} />
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Verification on GitHub</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Every GitHub PR, verified against the tree it lands as.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">SolveLang verifies AI-generated code changes against the combined repository tree before merging. On GitHub that means: install the app, and each pull request gets the combined tree built, your own checks run, and every finding classified as verified, failed, or unverified — recorded in an auditable receipt on the PR itself.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Install in minutes</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Install the <a href="https://verify.solve-lang.com/install" className="font-semibold text-accent">SolveLang Verification GitHub App</a> and pick repositories. Report-only mode starts immediately: a check run and a receipt comment on every PR, with nothing blocked.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">From report-only to a merge gate</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">When a repository’s receipts earn trust, enable enforce mode: the check concludes failure on failed evidence, and branch protection can require it like any other check. Dismissals are recorded, and later runs show dismissed findings with their grades unchanged.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The audit trail</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Every run is written to an audit log. The public proof — 13 PRs, 117 graded findings, zero false “verified” labels — is at <a href="/verification/proof/" className="font-semibold text-accent">the proof page</a>, with the full numbers at <a href="/verification/backtest/" className="font-semibold text-accent">the backtest</a>.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Built for agent volume</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><a href="/verify-claude-code-changes/" className="font-semibold text-accent">Claude Code</a> and <a href="/verify-cursor-generated-code/" className="font-semibold text-accent">Cursor</a> workflows produce PRs faster than review scales; verification is the same for every author.</p>
        <section className="mt-12" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What permissions does the app need?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Only what verification needs: it posts check runs and receipt comments and reads the pull request’s contents to build the combined tree. The exact permission list lives on the install page.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Does it work with branch protection?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Yes: in enforce mode the verification check concludes success or failure, and branch protection can require it.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What appears on the PR?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">A check run and a receipt comment: checks executed, findings with grades, and the unverified share.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Is it free?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Free for public repositories, no card. Private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Where can I see a real receipt?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">The public proof page publishes graded runs from the proof repository: <a href="/verification/proof/" className="font-semibold text-accent">the public proof</a>.</p>
            </article>
          </div>
        </section>
        <p className="mt-10 leading-7 text-muted">Verify your repository free: <a href="https://verify.solve-lang.com/install?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=github-ai-pr-verification" className="font-semibold text-accent">install SolveLang Verification</a> — free for public repositories, report-only by default. Or read the public proof first: <a href="/verification/proof/" className="font-semibold text-accent">the graded proof page</a>.</p>
      </section>
    </main>
  );
}
