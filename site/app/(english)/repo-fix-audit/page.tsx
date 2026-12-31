import type { Metadata } from "next";
import { AuditCheckout } from "../../repo-fix-audit/AuditCheckout";
import { AUDIT_FINDINGS_ONLY, AUDIT_FIX_CLASSES, AUDIT_TERMS } from "../../repo-fix-audit/audit";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/repo-fix-audit/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Repo Fix Audit — a graded report and one fix PR for $399 — SolveLang",
  description: "The SolveLang Repo Fix Audit: $399 once — a graded report of every recipe finding in one JavaScript/TypeScript repository, plus one fix PR applying the four deterministic autofix classes. Security, dependency and code-review findings are reported, never auto-fixed.",
  alternates: { canonical: "https://www.solve-lang.com/repo-fix-audit/" },
};

const TERMS_ROWS: ReadonlyArray<{ label: string; value: string }> = [
  { label: "Price", value: `$${AUDIT_TERMS.priceDollars}, paid once, in full today` },
  { label: "Deliverables", value: "A graded report of every finding, plus one fix PR" },
  { label: "Fixed in the PR", value: AUDIT_FIX_CLASSES.join(", ") },
  { label: "Findings only", value: AUDIT_FINDINGS_ONLY.join(", ") },
  { label: "Coverage", value: "JavaScript/TypeScript-shaped repositories" },
  { label: "After payment", value: "Kickoff email within one business day; you install the SolveLang Process Solution GitHub App on the repository" },
];

export default function RepoFixAuditPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 text-center lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Repo Fix Audit</p>
        <h1 className="mx-auto mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">One repository, graded end to end — with the safe fixes already applied.</h1>
        <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">The audit runs the SolveLang recipes engine over one repository and grades every finding — verified, failed, or unverified, with the evidence named. The four deterministic fix classes are applied in a single fix pull request; everything else is reported, never silently changed.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm text-muted"><span className="rounded-full border border-line bg-panel px-4 py-2">$399 once — paid in full today</span><span className="rounded-full border border-line bg-panel px-4 py-2">Graded report + one fix PR</span><span className="rounded-full border border-line bg-panel px-4 py-2">JavaScript/TypeScript repositories</span></div>
      </section>

      <div className="mx-auto max-w-6xl px-6 pb-20 lg:px-8">
        <section className="rounded-3xl border border-line bg-panel p-8 sm:p-10" aria-labelledby="audit-scope-heading">
          <h2 id="audit-scope-heading" className="text-3xl font-bold">What the audit does — and does not do</h2>
          <p className="mt-4 max-w-4xl leading-7 text-body">
            The scope is fixed and stated before you pay. The fix PR contains only the four deterministic
            autofix classes below. Security, dependency and code-review findings are reported with their
            evidence so your team can decide — the audit never auto-fixes them. Anything the engine could
            not grade is listed as unverified in the report, never silently passed.
          </p>
          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Fixed in the PR</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-body">
                {AUDIT_FIX_CLASSES.map((fixClass) => (
                  <li key={fixClass}>✓ {fixClass}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Findings only — never auto-fixed</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-body">
                {AUDIT_FINDINGS_ONLY.map((area) => (
                  <li key={area}>• {area}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <div className="mt-10 grid gap-8 lg:grid-cols-[0.78fr_1.22fr] lg:items-start">
          <aside className="rounded-[2rem] border border-accent bg-gradient-to-b from-accent-soft to-panel/5 p-7 shadow-2xl sm:p-9">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">{AUDIT_TERMS.name}</p>
            <h2 className="mt-3 text-3xl font-bold">The audit terms, in plain words</h2>
            <dl className="mt-8 space-y-4 border-t border-line pt-7">
              {TERMS_ROWS.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4">
                  <dt className="text-sm font-semibold text-muted">{row.label}</dt>
                  <dd className="text-right text-sm font-semibold leading-6 text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-8 border-t border-line pt-7 text-sm leading-6 text-muted">
              One payment, one repository, one report and one fix PR. If no fixable defect is found, the fix
              PR is empty and the report says so plainly — the graded report is the deliverable either way.
            </p>
          </aside>

          <AuditCheckout />
        </div>
      </div>
    </main>
  );
}
