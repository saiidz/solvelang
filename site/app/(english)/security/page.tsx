import type { Metadata } from "next";
import Link from "next/link";
import { JetBrains_Mono, Manrope } from "next/font/google";
import legalContent from "../../legal-content.json";

// Design-unity typography, scoped to this page the same way the Live
// Center layout scopes it: Manrope for text, JetBrains Mono for mono.
// next/font self-hosts both at build time.
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/security/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Security — How SolveLang Handles Your Code and Data",
  description:
    "How SolveLang protects your code: fresh single-job runner machines destroyed after every job, merge governance that never checks out your code, least-privilege GitHub App access, embedded Stripe checkout, and honest boundaries — no certification we do not hold.",
  alternates: { canonical: "https://www.solve-lang.com/security/" },
};

const subprocessors = legalContent.subprocessors as [string, string, string][];

const glance = [
  { label: "Runner isolation", value: "Fresh machine per job, destroyed at job end" },
  { label: "Merge governance", value: "Metadata only — never a code checkout" },
  { label: "Payments", value: "Embedded Stripe checkout; card data never touches SolveLang" },
  { label: "Reports", value: "hello@solve-lang.com — acknowledged within 3 business days" },
] as const;

const sections = [
  {
    id: "runners",
    title: "Runner Minutes: one job, one fresh machine, then it is gone",
    body: [
      "Every GitHub Actions job runs on a fresh Linux machine created for that job alone and destroyed when the job ends. Nothing a job writes — files, credentials it used, modified tools, background processes — survives into the next job, because the next job gets a different machine.",
      "You choose which repositories the SolveLang GitHub App may serve when you install it, and repositories you add later are picked up automatically. You can pause serving at any time from your account — while paused, no new machines start — and your balance and its expiry are always visible in your account.",
    ],
  },
  {
    id: "merge-governance",
    title: "Merge Governance: your code never leaves your infrastructure",
    body: [
      "Process Solution is a control plane, not a code host. It works from webhooks, pull-request metadata, and test results — never a checkout. Your repositories, your code, and your own runners stay inside your infrastructure; SolveLang orchestrates the queue from metadata alone.",
      "Batches land only on a fully green combined tree — the exact tree that was tested is the tree that lands. Every merge and every block writes its reason to a decision audit log, and the queue can be halted by kill switch.",
    ],
  },
  {
    id: "github-app",
    title: "GitHub App access: least privilege, repositories you pick",
    body: [
      "SolveLang connects through a GitHub App installed on your account or organization. You pick the repositories it may serve and accept the permissions GitHub shows you at install time — the app is scoped to the minimum each product needs to do its job, and you can change the repository selection or uninstall at any time from GitHub.",
      "We do not ask for your GitHub password, and there are no personal access tokens to hand over: access is the app installation you control.",
    ],
  },
  {
    id: "verification-mcp",
    title: "Verification and MCP: read-only by design",
    body: [
      "SolveLang Verification grades pull requests and posts its receipt as a check run — report-only by default; a repository switches it to enforce mode in its own config. Findings are graded verified, failed, or unverified, and unverified is published as unverified, never upgraded.",
      "The SolveLang MCP server is read-only by design and never executes repository code. The hosted anonymous tier exposes only the 10 read-only tools, and an invalid presented credential is refused outright, never downgraded to anonymous access.",
    ],
  },
  {
    id: "payments",
    title: "Payments: embedded checkout, card data never touches SolveLang",
    body: [
      "Purchases happen only on SolveLang's own embedded payment pages — never through external checkout pages or payment links. Stripe securely processes payment details inside those pages, and SolveLang never receives your full card number.",
      "UPCOMINGSOUNDS S.R.L. is the operator and merchant for paid services; your statement may show that name.",
    ],
  },
  {
    id: "webhooks-admin",
    title: "Webhooks and admin access: fail closed",
    body: [
      "Incoming webhooks are signature-verified before they are acted on: an unsigned or invalidly signed delivery is refused, not processed. Stripe subscription webhook signature enforcement is enabled in production.",
      "The SolveLang admin console requires a password plus a TOTP second factor.",
    ],
  },
  {
    id: "trial",
    title: "Free minutes: capped by design",
    body: [
      "Connecting GitHub starts you with 300 free Standard minutes, no card required, valid 30 days. The grant is a fixed, capped amount — it does not renew, and prepaid packs never auto-renew either. Minutes meter per second from each job's own GitHub timestamps, with a 10-second minimum per job, so usage is bounded by the balance you can see.",
    ],
  },
] as const;

const headers = [
  ["Strict-Transport-Security", "max-age=63072000; includeSubDomains — browsers are told to use HTTPS only."],
  ["X-Content-Type-Options", "nosniff — browsers may not guess a different content type."],
  ["X-Frame-Options", "DENY — the site cannot be framed by another site."],
  ["Referrer-Policy", "strict-origin-when-cross-origin."],
  ["Permissions-Policy", "Camera, microphone, geolocation, USB, and display capture are disabled."],
  ["Content-Security-Policy", "Enforced: the browser blocks scripts, frames, and connections outside the allowlist (default-src 'self', object-src 'none', frame-ancestors 'none')."],
] as const;

const faq = [
  {
    q: "Does SolveLang store my source code?",
    a: "Merge Governance never checks out your code — it works from webhooks, pull-request metadata, and test results. Runner jobs execute on a fresh machine that is destroyed when the job ends, so job files do not persist on SolveLang machines after the job.",
  },
  {
    q: "Can SolveLang read my GitHub secrets?",
    a: "The GitHub App is scoped to the minimum each product needs, on the repositories you pick. Like any CI runner, a job you run can use the secrets your workflow gives it — that is your workflow's choice, and the machine holding them is destroyed at job end.",
  },
  {
    q: "Do you hold SOC 2 or ISO 27001?",
    a: "No, and this page does not claim otherwise. What we publish instead is the concrete behavior above — isolation, no-checkout governance, signature verification, embedded payments — plus our subprocessor list and a direct reporting route, so you can judge the controls themselves.",
  },
  {
    q: "How do I report a vulnerability?",
    a: "Email hello@solve-lang.com privately — please do not open a public issue for a security problem. Include the affected component and version, a description and impact, and reproduction steps if you have them. We aim to acknowledge within 3 business days and give an initial assessment within 7 business days, and we credit reporters on disclosure unless they prefer anonymity.",
  },
] as const;

export default function SecurityPage() {
  return (
    <main
      className={`${manrope.variable} ${jetbrainsMono.variable} min-h-screen bg-canvas text-ink`}
      style={
        {
          "--font-sans": "var(--font-manrope)",
          "--font-mono": "var(--font-jetbrains-mono)",
          fontFamily: "var(--font-manrope), Manrope, Arial, Helvetica, sans-serif",
        } as React.CSSProperties
      }
    >
      <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
        <header
          className="rounded-3xl p-8 text-white shadow-sm sm:p-12"
          style={{ backgroundImage: "linear-gradient(160deg,#071B36,#17335A)" }}
        >
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-white/70">SolveLang security</p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">Security you can check, not badges we do not hold.</h1>
          <p className="mt-5 max-w-3xl text-lg leading-8 text-white/85">
            Fresh single-job machines destroyed after every run. Merge governance that never checks out your code.
            Embedded payments where card data never touches SolveLang. Every claim on this page is behavior you can
            verify — and where a protection is not finished, we say so.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="mailto:hello@solve-lang.com"
              className="inline-flex rounded-xl px-5 py-3 font-semibold text-white"
              style={{ backgroundImage: "linear-gradient(135deg,#1768FF,#2F82FF)" }}
            >
              Report a vulnerability
            </a>
            <Link href="/subprocessors/" className="inline-flex rounded-xl border border-white/40 px-5 py-3 font-semibold text-white hover:bg-white/10">
              Subprocessors
            </Link>
            <Link href="/services/" className="inline-flex rounded-xl border border-white/40 px-5 py-3 font-semibold text-white hover:bg-white/10">
              Services
            </Link>
          </div>
        </header>

        <section aria-label="Security at a glance" className="mt-8 grid gap-5 sm:grid-cols-2">
          {glance.map((item) => (
            <article key={item.label} className="rounded-3xl border border-success bg-success-soft p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">{item.label}</p>
              <p className="mt-2 font-semibold leading-7">{item.value}</p>
            </article>
          ))}
        </section>

        {sections.map((section) => (
          <section key={section.id} aria-labelledby={`${section.id}-heading`} className="mt-8 rounded-3xl border border-line bg-panel p-7 shadow-sm sm:p-9">
            <h2 id={`${section.id}-heading`} className="text-2xl font-bold tracking-tight">{section.title}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="mt-4 max-w-3xl leading-7 text-body">{paragraph}</p>
            ))}
          </section>
        ))}

        <section aria-labelledby="headers-heading" className="mt-8 rounded-3xl border border-line bg-panel p-7 shadow-sm sm:p-9">
          <h2 id="headers-heading" className="text-2xl font-bold tracking-tight">This website&apos;s security headers</h2>
          <p className="mt-4 max-w-3xl leading-7 text-body">
            Served on solve-lang.com today — check them yourself with any header inspector:
          </p>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm leading-6">
              <thead>
                <tr className="border-b border-line-strong">
                  <th className="py-3 pr-4 font-semibold">Header</th>
                  <th className="py-3 font-semibold">What it does here</th>
                </tr>
              </thead>
              <tbody>
                {headers.map(([name, meaning]) => (
                  <tr key={name} className="border-b border-line align-top last:border-0">
                    <td className="py-3 pr-4 font-mono text-[0.85em] font-semibold">{name}</td>
                    <td className="py-3 text-body">{meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="subprocessors-heading" className="mt-8 rounded-3xl border border-line bg-panel p-7 shadow-sm sm:p-9">
          <h2 id="subprocessors-heading" className="text-2xl font-bold tracking-tight">Who processes data for SolveLang</h2>
          <p className="mt-4 max-w-3xl leading-7 text-body">
            The full, maintained list — with purpose and processing location for each company — is on the{" "}
            <Link href="/subprocessors/" className="font-semibold text-accent underline underline-offset-4">subprocessors page</Link>,
            and business customers get at least 30 days&apos; notice of an intended addition or replacement, as described in the{" "}
            <Link href="/data-processing/" className="font-semibold text-accent underline underline-offset-4">Data Processing Addendum</Link>.
            Today that list is:
          </p>
          <ul className="mt-5 space-y-3">
            {subprocessors.map(([name, purpose, location]) => (
              <li key={name} className="rounded-2xl border border-line bg-canvas p-4 text-sm leading-6">
                <strong>{name}</strong> — {purpose} <span className="text-muted">({location})</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="boundaries-heading" className="mt-8 rounded-3xl border border-danger bg-danger-soft p-7 sm:p-9">
          <h2 id="boundaries-heading" className="text-2xl font-bold tracking-tight">What we do not claim</h2>
          <p className="mt-4 max-w-3xl leading-7 text-body">
            SolveLang does not hold SOC 2 or ISO 27001 certification, publishes no uptime percentage or SLA on this
            page, and claims no third-party penetration test. If a questionnaire asks, the honest answer is the
            controls above, the subprocessor list, and a direct line to us — not a badge.
          </p>
        </section>

        <section aria-labelledby="faq-heading" className="mt-12">
          <h2 id="faq-heading" className="text-2xl font-bold tracking-tight">Security questions, answered straight</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {faq.map((item) => (
              <article key={item.q} className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
                <h3 className="text-lg font-semibold">{item.q}</h3>
                <p className="mt-2 text-sm leading-7 text-body">{item.a}</p>
              </article>
            ))}
          </div>
        </section>

        <footer className="mt-12 rounded-3xl border border-line bg-panel p-7 text-sm leading-7 text-body shadow-sm sm:p-9">
          <p>
            SolveLang is operated by <strong className="text-ink">UPCOMINGSOUNDS S.R.L.</strong>, Bucharest, Romania.
            Security reports and questions:{" "}
            <a href="mailto:hello@solve-lang.com" className="font-semibold text-accent underline underline-offset-4">hello@solve-lang.com</a>{" "}
            — private reports only, please; do not open a public issue for a security problem. The reporting policy is
            also in <span className="font-mono text-[0.9em]">SECURITY.md</span> in the public repository. See also{" "}
            <Link href="/privacy-policy/" className="font-semibold text-accent underline underline-offset-4">privacy policy</Link>,{" "}
            <Link href="/status/" className="font-semibold text-accent underline underline-offset-4">status</Link>, and{" "}
            <Link href="/support/" className="font-semibold text-accent underline underline-offset-4">support</Link>.
          </p>
        </footer>
      </div>
    </main>
  );
}
