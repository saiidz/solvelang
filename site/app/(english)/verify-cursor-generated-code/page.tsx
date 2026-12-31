import type { Metadata } from "next";
import { JsonLd } from "../../components/JsonLd";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/verify-cursor-generated-code/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Verify Cursor-Generated Code Before It Merges",
  description: "Cursor agents generate code at volume. SolveLang Verification runs your repository's own checks on the combined tree for every generated pull request and grades each finding verified, failed, or unverified — evidence, not another review opinion.",
  alternates: { canonical: "https://www.solve-lang.com/verify-cursor-generated-code/" },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": "https://www.solve-lang.com/verify-cursor-generated-code/#faq",
  mainEntity: [
    {
      "@type": "Question",
      name: "Do I need to change how my team uses Cursor?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Verification installs on the repository and runs on pull requests.",
      },
    },
    {
      "@type": "Question",
      name: "What does the receipt show?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Checks run on the combined tree, findings graded verified / failed / unverified, and the evidence behind each grade.",
      },
    },
    {
      "@type": "Question",
      name: "Can it block merges?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Only in enforce mode, which you enable per repository; report-only is the default.",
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
      name: "What if the evidence can't settle a finding?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "It is graded unverified and shown that way — in the public backtest that share was 19.7%, published rather than hidden.",
      },
    },
  ],
};

export default function VerifyCursorGeneratedCodePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <JsonLd id="verify-cursor-generated-code-faq-json-ld" data={faqJsonLd} />
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Verification for Cursor</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Cursor generates the code. Verify the change, not the confidence.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">Generated code reads fluently whether it is right or wrong, and it arrives faster than reviewers can execute anything themselves. Verification answers the only question that matters at merge time — what did the checks prove on the tree that lands — and writes down what it could not prove.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><strong>1. Install.</strong> Install the GitHub App on the repositories Cursor opens PRs against — verification starts in report-only mode.</p>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><strong>2. Every PR is checked.</strong> On every generated pull request, the combined tree is built and your repository’s own checks run on SolveLang’s runner fleet.</p>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><strong>3. Read the receipt.</strong> A check run and a receipt comment land on the PR: findings graded verified, failed, or unverified, each tied to run evidence.</p>
        <p className="mt-4 max-w-3xl leading-7 text-muted"><strong>4. Enforce when it earns it.</strong> When the grades earn it, switch a repository to enforce and let failed evidence fail the check.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Works alongside your editor flow</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Verification lives on the pull request, not in the editor — Cursor keeps generating, GitHub carries the PR, and the check + receipt appear where the merge decision happens. For agent context inside the editor, the published MCP server (0.5.0) exposes repository context to MCP-capable agents: <code className="font-mono text-[0.95em]">npx -y --package @solvelang/mcp-server@0.5.0 solvelang-mcp</code>; the 0.5.0 release also adds the verify-this-change tool, <code className="font-mono text-[0.95em]">solvelang_verify_change</code>.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The evidence standard</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">The public backtest graded 13 real PRs: 117 graded findings, an unverified share of 19.7% published rather than hidden, zero false “verified” labels, defective PRs caught 3 of 3, and clean PRs falsely blocked 0 of 5. Read it at <a href="/verification/backtest/" className="font-semibold text-accent">the verification backtest</a> and <a href="/verification/proof/" className="font-semibold text-accent">the public proof page</a>.</p>
        <section className="mt-12" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Do I need to change how my team uses Cursor?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">No. Verification installs on the repository and runs on pull requests.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What does the receipt show?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Checks run on the combined tree, findings graded verified / failed / unverified, and the evidence behind each grade.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Can it block merges?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Only in enforce mode, which you enable per repository; report-only is the default.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What does it cost?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Free for public repositories, no card; private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What if the evidence can’t settle a finding?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">It is graded unverified and shown that way — in the public backtest that share was 19.7%, published rather than hidden.</p>
            </article>
          </div>
        </section>
        <p className="mt-10 leading-7 text-muted">Verify your repository free: <a href="https://verify.solve-lang.com/install?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=verify-cursor-generated-code" className="font-semibold text-accent">install SolveLang Verification</a> — free for public repositories, report-only by default. Or read the public proof first: <a href="/verification/proof/" className="font-semibold text-accent">the graded proof page</a>.</p>
      </section>
    </main>
  );
}
