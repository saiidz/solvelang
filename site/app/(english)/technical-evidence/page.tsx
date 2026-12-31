import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/technical-evidence/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Technical Evidence",
  description: "SolveLang technical evidence: receipts scoreboard (117 findings, 0 false verified labels, November 28, 2026), the anti-noise specification, MCP v0.5.0 scope, and requirement-by-requirement completion status.",
  alternates: { canonical: "https://www.solve-lang.com/technical-evidence/" },
};

const code = "break-all rounded bg-panel-alt/70 px-1.5 py-0.5 font-mono text-[0.9em] text-ink";
const ext = "font-semibold text-accent underline";
const th = "border border-line px-4 py-3 text-left align-top font-semibold";
const td = "border border-line px-4 py-3 align-top";

export default function TechnicalEvidencePage() {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <section className="mx-auto max-w-4xl px-6 py-14 sm:py-20">
        <nav aria-label="Documentation navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-accent">
          <Link href="/">SolveLang</Link>
          <Link href="/solve-context/">Solve Context</Link>
          <Link href="/mcp-setup/">MCP setup</Link>
        </nav>
        <header className="mt-10 border-b border-line pb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">SolveLang documentation</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">SolveLang full-project completion evidence</h1>
        </header>

        <div className="mt-10 space-y-4 leading-7 text-body">
          <p>Repository source status was re-audited on 2026-09-22 at main <code className={code}>59ab9ff271850454a2029495c2faf34cb93a10c7</code> after #945. Production/runtime and native-platform observations below were checked on 2026-09-20 through main <code className={code}>632b6ff82f2f54babe46e4e11e672675e4ca838e</code> (#938–#942); each external observation is separately identified and keeps its own collection date. The goal includes the existing roadmap and requested Studio account persistence. It excludes the separately deferred Solve Runners/Solblend product and does not invent a 1.0 language/platform promise. Completion requires evidence, not a percentage estimate or a count of merged PRs.</p>
        </div>

        <section aria-labelledby="receipts-scoreboard" className="mt-12">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Public proof · November 28, 2026</p>
          <h2 id="receipts-scoreboard" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Receipts scoreboard</h2>
          <p className="mt-4 leading-7 text-body">Thirteen real pull requests graded by the same machinery a customer installs: 8 live by the deployed check on its proof repository and 5 through the receipt path, audited by hand. The unverified share is published rather than hidden, and a false &ldquo;verified&rdquo; label is counted as a defect.</p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="min-w-0 rounded-2xl border border-line bg-panel p-4 sm:p-5">
              <p className="text-3xl font-semibold tracking-tight text-accent">13</p>
              <p className="mt-2 text-sm leading-6 text-body">real PRs graded</p>
            </div>
            <div className="min-w-0 rounded-2xl border border-line bg-panel p-4 sm:p-5">
              <p className="text-3xl font-semibold tracking-tight text-accent">117</p>
              <p className="mt-2 text-sm leading-6 text-body">graded findings</p>
            </div>
            <div className="min-w-0 rounded-2xl border border-line bg-panel p-4 sm:p-5">
              <p className="text-3xl font-semibold tracking-tight text-accent">19.7%</p>
              <p className="mt-2 text-sm leading-6 text-body">unverified, published</p>
            </div>
            <div className="min-w-0 rounded-2xl border border-line bg-panel p-4 sm:p-5">
              <p className="text-3xl font-semibold tracking-tight text-accent">0</p>
              <p className="mt-2 text-sm leading-6 text-body">false &ldquo;verified&rdquo; labels</p>
            </div>
          </div>
          <p className="mt-5 leading-7 text-body">Defective PRs caught: 3 of 3. Clean PRs falsely blocked: 0 of 5. Scope: the dated public-proof dataset behind the <Link className={ext} href="/verification/proof/">proof page</Link>, with the <Link className={ext} href="/verification/backtest/">full backtest</Link> and <Link className={ext} href="/verification/methodology/">methodology</Link> published alongside it. These are November 2026 proof numbers, not a live counter.</p>
        </section>

        <section aria-labelledby="anti-noise-specification" className="mt-12 rounded-2xl border border-line bg-panel p-5 sm:p-6">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Specification — not a shipped-backend claim</p>
          <h2 id="anti-noise-specification" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Anti-noise specification</h2>
          <p className="mt-4 leading-7 text-body">This section states the anti-noise rules the receipts above are graded against. It does not claim a separate anti-noise backend is shipped; no such backend claim is made on this page.</p>
          <ul className="mt-4 list-disc space-y-3 pl-6 leading-7 text-body">
            <li><strong className="text-ink">Grade every finding.</strong> Each finding is verified, failed, or unverified. The unverified share is published — never hidden, and never dressed up as verified.</li>
            <li><strong className="text-ink">Zero tolerance for false &ldquo;verified&rdquo;.</strong> The scoreboard above is 0 false &ldquo;verified&rdquo; labels across 117 findings. A false verified label is a defect, not noise to average away.</li>
            <li><strong className="text-ink">Only blocking evidence blocks.</strong> Defective PRs caught and clean PRs falsely blocked are both published (3 of 3 and 0 of 5 above), so noise that blocks clean work stays visible.</li>
            <li><strong className="text-ink">Report-only by default.</strong> Enforce mode is a repository&rsquo;s own config choice, and every run is written to an audit log with its receipt.</li>
          </ul>
        </section>

        <div className="mt-10 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm leading-6 text-body">
            <thead>
              <tr className="bg-panel-alt text-ink">
                <th className={th}>Requirement</th>
                <th className={th}>Evidence/status</th>
                <th className={th}>Remaining acceptance</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={td}>Remove beta positioning</td>
                <td className={td}>Confirmed: #938 merged; six public resources returned 200 with zero beta labels</td>
                <td className={td}>None for this copy change</td>
              </tr>
              <tr>
                <td className={td}>GitHub About description</td>
                <td className={td}>Confirmed saved in the authenticated repository UI</td>
                <td className={td}>None</td>
              </tr>
              <tr>
                <td className={td}>Main governance</td>
                <td className={td}>Confirmed: ruleset 18206723, four strict checks, PR required, threads resolved, no bypass</td>
                <td className={td}>Human approval count is zero by configured policy</td>
              </tr>
              <tr>
                <td className={td}>MCP v0.5.0 publication (current; v0.3.0 was the historical release audited 2026-09-22)</td>
                <td className={td}>Published on npm and GitHub, verified 2026-11-30. Scope: <code className={code}>@solvelang/mcp-server@0.5.0</code> distributes the tagged release source; later main changes require a separate versioned release.</td>
                <td className={td}>Does not prove managed-workspace marketplace installation or public Plugin Directory listing; both remain unverified</td>
              </tr>
              <tr>
                <td className={td}>Studio account saving</td>
                <td className={td}>Merged #939 at <code className={code}>8ef4829228e89c1c04ab3f2e0565dc6357b5fce7</code>; 515 API tests, full Studio suite, five CI workflows passed</td>
                <td className={td}>Backend deployed in run 35531150309 with configuration preserved; all six authenticated account-isolation, conflict, switching, offline, export and removal checks remain required before frontend enablement</td>
              </tr>
              <tr>
                <td className={td}>Safe API maintenance deployment</td>
                <td className={td}>Merged #940 adds bounded changes, parameter preservation and rollback; 521 API tests pass with #942</td>
                <td className={td}>Plan 35530924473 and deployment 35531150309 passed; all parameters/health flags preserved; unauthenticated Studio GET returns 401</td>
              </tr>
              <tr>
                <td className={td}>Admin Gateway rollout guard</td>
                <td className={td}>PR <a className={ext} href="https://github.com/saiidz/solvelang/pull/945">#945</a> exact head <code className={code}>c709b3a8325404d2f88d83138a1b331c4e8f04fd</code> passed API Access CI and all four required contexts; merged as <code className={code}>59ab9ff271850454a2029495c2faf34cb93a10c7</code>. The four required main checks and API Access CI also passed on that merge commit. The manual workflow now preserves the captured billing flag; it was not dispatched.</td>
                <td className={td}>Future manual dispatch still requires a separate production approval; this repository change is not deployment evidence</td>
              </tr>
              <tr>
                <td className={td}>Solve Context independent corpus</td>
                <td className={td}>Chalk/node-fetch/Preact and heldout protocol exist after #922–#924</td>
                <td className={td}>Blinded outcomes and actual Claude/Codex provider-token/latency/task-quality matrix</td>
              </tr>
              <tr>
                <td className={td}>Managed Codex marketplace install</td>
                <td className={td}>Repository packaging/import contract exists</td>
                <td className={td}>Actual managed-workspace installation and tool invocation evidence</td>
              </tr>
              <tr>
                <td className={td}>Public Plugin Directory</td>
                <td className={td}>Unverified</td>
                <td className={td}>Submission/review/listing evidence</td>
              </tr>
              <tr>
                <td className={td}>Production API health</td>
                <td className={td}>Confirmed public <code className={code}>/health</code>: API, customer accounts, TOTP and subscription billing enabled</td>
                <td className={td}>Health flags do not establish payment outcomes</td>
              </tr>
              <tr>
                <td className={td}>API subscription payment canary</td>
                <td className={td}>Unverified; live Stripe search found no subscriptions with Developer/Pro/Business plan metadata</td>
                <td className={td}>Explicitly scoped successful payment, webhook/account entitlement, cancellation/refund/recovery evidence</td>
              </tr>
              <tr>
                <td className={td}>Connected support #896</td>
                <td className={td}>Repository implementation and monitoring exist</td>
                <td className={td}>Deployment, scoped credentials, bounded new-message task/reply and stop/recovery proof</td>
              </tr>
              <tr>
                <td className={td}>PostHog #833</td>
                <td className={td}>Repository transport/lifecycle contracts exist</td>
                <td className={td}>Concrete credential/lifecycle backend, project scope and one bounded live canary</td>
              </tr>
              <tr>
                <td className={td}>Paid priority/provider execution</td>
                <td className={td}>Repository qualification only</td>
                <td className={td}>Verified deployment, provider credentials, alarms and recovery acceptance</td>
              </tr>
              <tr>
                <td className={td}>Native macOS ARM64 / Windows x64 qualification</td>
                <td className={td}>Merged #941; both native jobs passed at <code className={code}>ed0dbcc82467fb690d2d8dd4420a964001b44846</code>, run 35530427540</td>
                <td className={td}>A new public native release/tag, signing and notarization are not implied</td>
              </tr>
              <tr>
                <td className={td}>Final security and production smoke</td>
                <td className={td}>Focused changed-boundary review completed; #942 main CI and deployment passed; #943 exact PR head <code className={code}>63b45066fe1e837a158333cb0dfee17d0c6ae31b</code> passed all five workflows (MCP CI, Rust, Release Candidate CI, CI, WASM artifact security)</td>
                <td className={td}>Remaining authenticated Studio, payment and provider acceptance</td>
              </tr>
            </tbody>
          </table>
        </div>

        <section aria-labelledby="directly-inspected-sources" className="mt-12">
          <h2 id="directly-inspected-sources" className="text-2xl font-semibold tracking-tight">Directly inspected sources</h2>
          <div className="mt-4 leading-7 text-body">
            <ul className="list-disc space-y-2 pl-6">
              <li><a className={ext} href="https://github.com/saiidz/solvelang/pull/938">PR #938</a></li>
              <li><a className={ext} href="https://github.com/saiidz/solvelang/pull/943">PR #943</a>, exact PR-head workflows <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35531758510">MCP CI</a>, <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35531758506">Rust</a>, <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35531758515">Release Candidate CI</a>, <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35531758509">CI</a>, and <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35531758514">WASM artifact security</a></li>
              <li><a className={ext} href="https://github.com/saiidz/solvelang/pull/939">PR #939</a></li>
              <li><a className={ext} href="https://github.com/saiidz/solvelang/pull/945">PR #945</a>, exact head <code className={code}>c709b3a8325404d2f88d83138a1b331c4e8f04fd</code>; main checks on merge <code className={code}>59ab9ff271850454a2029495c2faf34cb93a10c7</code>: <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35809781929">API Access CI</a>, <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35809781905">CI</a>, <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35809781907">Rust</a>, and <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35809781899">WASM artifact security</a>.</li>
              <li><a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35530924473">Validated production plan</a> and <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35531150309">successful deployment</a>, both at main <code className={code}>632b6ff82f2f54babe46e4e11e672675e4ca838e</code>.</li>
              <li><a className={ext} href="https://github.com/saiidz/solvelang/pull/941">Native qualification #941</a> and <a className={ext} href="https://github.com/saiidz/solvelang/actions/runs/35530427540">both-platform run</a>.</li>
              <li>Native workflow artifact IDs: Windows <code className={code}>10611202508</code>; macOS ARM64 <code className={code}>10610698792</code>. These expire after 14 days and are qualification evidence, not public releases.</li>
              <li><a className={ext} href="https://github.com/saiidz/solvelang/rules/18206723">Main ruleset</a></li>
              <li><Link className={ext} href="/verification/proof/">Verification proof</Link>, <Link className={ext} href="/verification/backtest/">backtest</Link>, and <Link className={ext} href="/verification/methodology/">methodology</Link> — the dated November 28, 2026 receipts scoreboard above (13 PRs, 117 findings, 19.7% unverified, 0 false &ldquo;verified&rdquo; labels).</li>
              <li><a className={ext} href="https://github.com/saiidz/solvelang/releases/tag/v0.5.0">MCP v0.5.0 release</a> (verified 2026-11-30; tagged-source scope only)</li>
              <li><a className={ext} href="https://github.com/saiidz/solvelang/releases/tag/v0.3.0">MCP v0.3.0 release (historical)</a></li>
              <li>npm read: <code className={code}>npm view @solvelang/mcp-server@0.3.0 version dist.integrity dist.tarball --json</code></li>
              <li>npm integrity: <code className={code}>sha512-aOH/Sg6OF17sePGlnoJ6hfFdEY4tL1Wj/ZW8A3ZmpZg9doFJpCC4IUTmhWnTZZY8iToc5y52+n9+Cu/Z68xUlA==</code></li>
              <li>Public API health: <code className={code}>https://3l3y008e94.execute-api.us-east-2.amazonaws.com/health</code>.</li>
              <li>Live website checks: <code className={code}>/</code>, <code className={code}>/about/</code>, <code className={code}>/run/</code>, <code className={code}>/check/</code>, <code className={code}>/llms.txt</code>.</li>
              <li>Live Stripe read-only search in the configured SolveLang merchant account: <code className={code}>metadata[&apos;plan&apos;]:&apos;developer&apos; OR metadata[&apos;plan&apos;]:&apos;pro&apos; OR metadata[&apos;plan&apos;]:&apos;business&apos;</code>. Empty results with no further page are limited search evidence, not a claim that the merchant has no payments or that the checkout is defective.</li>
            </ul>
          </div>
          <div className="mt-6 space-y-4 leading-7 text-body">
            <p>No charges, refunds, inbox messages, customer data changes, provider activation, or secret provisioning were performed for this evidence record.</p>
            <p>The changed-boundary verification record covers failure classifications and the limits of repository evidence.</p>
          </div>
        </section>
      </section>
    </main>
  );
}
