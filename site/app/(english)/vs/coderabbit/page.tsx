import type { Metadata } from "next";
import { JsonLd } from "../../../components/JsonLd";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/vs/coderabbit/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "SolveLang Verification vs CodeRabbit — Review vs Verification",
  description: "CodeRabbit reviews the diff with AI and comments. SolveLang Verification runs your own checks against the combined tree and grades every finding verified, failed, or unverified. Both, side by side, from each product's own pages.",
  alternates: { canonical: "https://www.solve-lang.com/vs/coderabbit/" },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": "https://www.solve-lang.com/vs/coderabbit/#faq",
  mainEntity: [
    {
      "@type": "Question",
      name: "Is SolveLang Verification a replacement for CodeRabbit?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. CodeRabbit comments on diffs; Verification executes checks and grades findings. They answer different questions and can run on the same PR.",
      },
    },
    {
      "@type": "Question",
      name: "Does CodeRabbit run my tests?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Its docs describe linters and SAST in sandboxes and a separate beta product that runs the app itself; your own test suite is not executed, and the combined tree is not tested.",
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
      name: "What evidence does a verification receipt show?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "The checks that ran on the combined tree, each finding's grade (verified, failed, or unverified), and the run record behind it; every run is also written to an audit log.",
      },
    },
    {
      "@type": "Question",
      name: "How long does installation take?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Install the GitHub App and pick repositories; verification starts in report-only mode, so nothing can block a merge until you switch a repository to enforce.",
      },
    },
  ],
};

const rows = [
  { question: "Core action", coderabbit: "Reads the diff and comments", solvelang: "Runs your checks and grades the results" },
  { question: "Runs your own test suite", coderabbit: "No", solvelang: "Yes, on the combined tree" },
  { question: "Tests the tree as it lands", coderabbit: "No (PR branch)", solvelang: "Yes" },
  { question: "Finding labels", coderabbit: "Severity", solvelang: "Verified / failed / unverified, with evidence" },
  { question: "Audit record", coderabbit: "Enterprise tier", solvelang: "Written for every run" },
  { question: "Public repositories", coderabbit: "Free forever", solvelang: "Free" },
  { question: "Price shape", coderabbit: "$24/dev/mo annual (Essentials) + $0.25/file overage", solvelang: "Free for public repos; private repos: $900 pilot, then $100-$400/mo tiers" },
];

export default function VsCodeRabbitPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <JsonLd id="vs-coderabbit-faq-json-ld" data={faqJsonLd} />
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Verification vs CodeRabbit</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">CodeRabbit reviews the diff. SolveLang verifies the change.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">CodeRabbit is an AI code reviewer: it reads a pull request and comments on it. SolveLang Verification is a different kind of tool: it executes your repository’s own checks against the combined tree the pull request lands as, and grades every finding against the evidence those runs produce. This page puts the two side by side, from each product’s own published pages, read November 26, 2026.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What CodeRabbit does</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">CodeRabbit reviews the pull request with AI: one updating summary comment, inline annotations with severity, and one-click fixes. Its documentation says 50+ linters and SAST tools run in sandboxed environments. Its separate Verify product (beta, web apps only) starts the app in a sandbox and clicks through it. CodeRabbit does not run your test suite, and it tests the PR branch, not the combined tree. Findings carry severity, not a verified/failed grade.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">What SolveLang Verification does</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">SolveLang Verification installs as a GitHub App. On each pull request it builds the combined tree — the tree as it will land — runs the repository’s own checks on SolveLang’s runner fleet, and posts a check run plus a receipt comment. Every finding is graded verified, failed, or unverified, with the run evidence behind the grade. Report-only by default; enforce mode fails the check on failed evidence. Every run is written to an audit log.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Side by side</h2>
        <div className="mt-6 max-w-4xl overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm leading-6">
            <caption className="pb-3 text-left font-semibold text-ink">CodeRabbit and SolveLang Verification, from each product’s own published pages, read November 26, 2026</caption>
            <thead>
              <tr className="border-b border-line text-ink">
                <th scope="col" className="py-2 pr-4 font-semibold">Question</th>
                <th scope="col" className="py-2 pr-4 font-semibold">CodeRabbit</th>
                <th scope="col" className="py-2 font-semibold">SolveLang Verification</th>
              </tr>
            </thead>
            <tbody className="text-muted">
              {rows.map((row) => (
                <tr key={row.question} className="border-b border-line">
                  <th scope="row" className="py-2 pr-4 font-semibold text-ink">{row.question}</th>
                  <td className="py-2 pr-4">{row.coderabbit}</td>
                  <td className="py-2">{row.solvelang}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Which one fits</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">If you want fast AI commentary on every diff across GitHub, GitLab, Azure DevOps and Bitbucket, CodeRabbit is the mature reviewer. If the question your team actually asks before merging is “did the checks pass on the tree that lands, and what is still unverified?”, that is the question verification answers. The two are not substitutes; some teams will run both.</p>
        <section className="mt-12" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Is SolveLang Verification a replacement for CodeRabbit?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">No. CodeRabbit comments on diffs; Verification executes checks and grades findings. They answer different questions and can run on the same PR.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Does CodeRabbit run my tests?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">No. Its docs describe linters/SAST in sandboxes and a separate beta product that runs the app itself; your own test suite is not executed, and the combined tree is not tested.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What does SolveLang Verification cost?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Free for public repositories, no card. Private repositories run on the $900 pilot (up to 200 PR checks), then Starter $100/mo, Team $200/mo, or Scale $400/mo.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What evidence does a verification receipt show?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">The checks that ran on the combined tree, each finding’s grade (verified, failed, or unverified), and the run record behind it; every run is also written to an audit log.</p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">How long does installation take?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">Install the GitHub App and pick repositories; verification starts in report-only mode, so nothing can block a merge until you switch a repository to enforce.</p>
            </article>
          </div>
        </section>
        <p className="mt-10 leading-7 text-muted">Verify your repository free: <a href="https://verify.solve-lang.com/install?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=vs-coderabbit" className="font-semibold text-accent">install SolveLang Verification</a> — free for public repositories, report-only by default. Or read the public proof first: <a href="/verification/proof/" className="font-semibold text-accent">the graded proof page</a>.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Verification pricing</a></li>
            <li><a href="/ai-code-verification/" className="font-semibold text-accent">What AI code verification means</a></li>
            <li><a href="/vs/qodo/" className="font-semibold text-accent">Verification vs Qodo</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
