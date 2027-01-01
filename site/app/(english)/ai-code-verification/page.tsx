import type { Metadata } from "next";
import { JsonLd } from "../../components/JsonLd";
import { productJsonLd, verificationProduct } from "../../components/productJsonLd";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/ai-code-verification/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "AI Code Verification — Verify AI-Generated Changes Before Merge",
  description: "AI code verification means running real checks on the combined tree and grading every finding verified, failed, or unverified before merge — not another AI opinion on the diff. How it works, and the public evidence behind it.",
  alternates: { canonical: "https://www.solve-lang.com/ai-code-verification/" },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": "https://www.solve-lang.com/ai-code-verification/#faq",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is AI code verification?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Running a change's own checks against the combined tree before merge and grading every finding verified, failed, or unverified against the executed evidence, with the record kept in an auditable receipt.",
      },
    },
    {
      "@type": "Question",
      name: "How is it different from AI code review?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Review produces comments about the diff. Verification produces executed evidence about the combined tree. Reviewers — including the AI ones — do not run your test suite; verification does.",
      },
    },
    {
      "@type": "Question",
      name: "What does 'unverified' mean?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "The evidence could not settle the finding either way. It is reported as unverified — 19.7% of findings in the public backtest — instead of being silently passed or dressed up as verified.",
      },
    },
    {
      "@type": "Question",
      name: "Does it work for human-written code?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes; every PR is verified the same way. AI-generated volume is what makes manual checking stop scaling.",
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
  ],
};

export default function AiCodeVerificationPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <JsonLd id="ai-code-verification-faq-json-ld" data={faqJsonLd} />
      <JsonLd id="ai-code-verification-product-json-ld" data={productJsonLd(verificationProduct)} />
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang — AI Code Verification</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Don’t merge AI-generated code on trust.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">SolveLang verifies AI-generated code changes against the combined repository tree before merging. SolveLang independently runs checks and classifies findings as verified, failed, or unverified. SolveLang records verification evidence in an auditable receipt. That is what AI code verification means here: execution and grading, not a model’s opinion about a diff.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The problem</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">AI coding agents produce pull requests faster than humans can review them. A reviewer’s read — human or AI — is an opinion about the branch, while the failure that hurts is usually in the combination: the branch was green, main moved, and the merged tree broke. CI on the PR branch cannot see that. Verification exists to test the tree that actually lands and to say, in writing, what remains unverified.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">How verification works</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">For each pull request, the combined tree is built and the repository’s own checks run on SolveLang’s runner fleet. Findings are graded verified, failed, or unverified against the run evidence, and a check run plus a receipt comment are posted on the PR. Every run is written to an audit log. Report-only by default; enforce mode fails the check on failed evidence.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">The evidence, published</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">The public backtest graded 13 real PRs — 8 live by the deployed check on its proof repository, 5 through the receipt path, audited by hand: 117 graded findings; unverified share 19.7%; false “verified” labels 0; defective PRs caught 3 of 3; clean PRs falsely blocked 0 of 5. Read the <a href="/verification/proof/" className="font-semibold text-accent">public proof</a>, the <a href="/verification/backtest/" className="font-semibold text-accent">full backtest</a>, and the <a href="/verification/methodology/" className="font-semibold text-accent">methodology</a>.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Verification is not AI code review</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Reviewers read and comment — compare <a href="/vs/coderabbit/" className="font-semibold text-accent">verification vs CodeRabbit</a> and <a href="/vs/qodo/" className="font-semibold text-accent">verification vs Qodo</a>. Verification executes and grades. A team can run both; only one of them can tell you what the checks proved.</p>
        <section className="mt-12" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What is AI code verification?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Running a change’s own checks against the combined tree before merge and grading every finding verified, failed, or unverified against the executed evidence, with the record kept in an auditable receipt.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">How is it different from AI code review?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Review produces comments about the diff. Verification produces executed evidence about the combined tree. Reviewers — including the AI ones — do not run your test suite; verification does.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What does ‘unverified’ mean?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">The evidence could not settle the finding either way. It is reported as unverified — 19.7% of findings in the public backtest — instead of being silently passed or dressed up as verified.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Does it work for human-written code?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Yes; every PR is verified the same way. AI-generated volume is what makes manual checking stop scaling.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What does it cost?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Free for public repositories, no card; private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.</p>
            </article>
          </div>
        </section>
        <p className="mt-10 leading-7 text-muted">Verify your repository free: <a href="https://verify.solve-lang.com/install?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=ai-code-verification" className="font-semibold text-accent">install SolveLang Verification</a> — free for public repositories, report-only by default. Or read the public proof first: <a href="/verification/proof/" className="font-semibold text-accent">the graded proof page</a>.</p>
      </section>
    </main>
  );
}
