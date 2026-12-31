import type { Metadata } from "next";
import { JsonLd } from "../../components/JsonLd";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/verify-claude-code-changes/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Verify Claude Code Changes Before They Merge",
  description: "Claude Code can open pull requests faster than a team can review them. SolveLang Verification runs your own checks on the combined tree for every agent-authored PR and grades each finding verified, failed, or unverified — report-only by default.",
  alternates: { canonical: "https://www.solve-lang.com/verify-claude-code-changes/" },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": "https://www.solve-lang.com/verify-claude-code-changes/#faq",
  mainEntity: [
    {
      "@type": "Question",
      name: "Does verification slow Claude Code down?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. It runs on the pull request, on SolveLang's fleet — the agent's workflow is unchanged.",
      },
    },
    {
      "@type": "Question",
      name: "What happens in report-only mode?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "The check and receipt are posted; nothing is blocked. Enforce mode is a per-repository switch you flip when ready.",
      },
    },
    {
      "@type": "Question",
      name: "Can it tell agent PRs from human PRs?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "It verifies every PR the same way; the receipt records the run regardless of author.",
      },
    },
    {
      "@type": "Question",
      name: "What does it cost?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Free for public repositories, no card; private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.",
      },
    },
    {
      "@type": "Question",
      name: "Which MCP version should I install?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "0.5.0 is the current published release: npx -y --package @solvelang/mcp-server@0.5.0 solvelang-mcp. It includes the verify-this-change tool, solvelang_verify_change.",
      },
    },
  ],
};

export default function VerifyClaudeCodeChangesPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <JsonLd id="verify-claude-code-changes-faq-json-ld" data={faqJsonLd} />
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Verification for Claude Code</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Claude Code writes the pull request. Verify it before it lands.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">An agent that writes code all day produces more pull requests than reviewers can read closely. The risk is not that the code looks wrong — it is that nobody ran the checks on the tree the change actually lands as. Verification closes that gap with execution, not another opinion.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><strong>1. Install.</strong> Install the GitHub App and choose repositories — verification starts in report-only mode.</p>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><strong>2. Every PR is checked.</strong> On every pull request — human- or agent-authored — the combined tree is built and your own checks run on SolveLang’s runner fleet.</p>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><strong>3. Read the receipt.</strong> A check run and a receipt comment land on the PR: findings graded verified, failed, or unverified, each tied to run evidence.</p>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><strong>4. Enforce when it earns it.</strong> When the grades earn it, switch a repository to enforce and let failed evidence fail the check.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Give the agent context, too</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">The published SolveLang MCP server gives Claude Code structured repository context — install the current release: <code className="font-mono text-[0.95em]">npx -y --package @solvelang/mcp-server@0.5.0 solvelang-mcp</code>. The 0.5.0 release adds a verify-this-change tool (<code className="font-mono text-[0.95em]">solvelang_verify_change</code>) — and verification from the GitHub App runs on every PR automatically either way.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What the receipt proves</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">The receipt shows the checks that ran, the findings and their grades, and the unverified share. Ours is published for our own proof repositories at <a href="/verification/proof/" className="font-semibold text-accent">the public proof page</a> (Nov 2026): 13 PRs, 117 findings, 19.7% unverified, zero false “verified” labels.</p>
        <section className="mt-12" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Does verification slow Claude Code down?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">No. It runs on the pull request, on SolveLang’s fleet — the agent’s workflow is unchanged.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What happens in report-only mode?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">The check and receipt are posted; nothing is blocked. Enforce mode is a per-repository switch you flip when ready.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Can it tell agent PRs from human PRs?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">It verifies every PR the same way; the receipt records the run regardless of author.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What does it cost?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Free for public repositories, no card; private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Which MCP version should I install?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">0.5.0 is the current published release: <code className="font-mono text-[0.95em]">npx -y --package @solvelang/mcp-server@0.5.0 solvelang-mcp</code>. It includes the verify-this-change tool, <code className="font-mono text-[0.95em]">solvelang_verify_change</code>.</p>
            </article>
          </div>
        </section>
        <p className="mt-10 leading-7 text-muted">Verify your repository free: <a href="https://verify.solve-lang.com/install?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=verify-claude-code-changes" className="font-semibold text-accent">install SolveLang Verification</a> — free for public repositories, report-only by default. Or read the public proof first: <a href="/verification/proof/" className="font-semibold text-accent">the graded proof page</a>.</p>
      </section>
    </main>
  );
}
