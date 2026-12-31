import type { Metadata } from "next";
import { JsonLd } from "../../../components/JsonLd";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/vs/mergify/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "SolveLang vs Mergify — The Merge Queue That Runs on Your Own Runners",
  description:
    "Mergify is the mature hosted merge queue: $21 per seat per month, YAML config, Test Engine included. SolveLang Merge Governance runs the queue on your own runners, tests the combined tree once, and writes every decision to an audit log — Indie $19, Regular $20, Plus $50. Both, side by side, stated fairly.",
  alternates: { canonical: "https://www.solve-lang.com/vs/mergify/" },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": "https://www.solve-lang.com/vs/mergify/#faq",
  mainEntity: [
    {
      "@type": "Question",
      name: "Is SolveLang a drop-in Mergify replacement?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "For the queue itself, yes: connect GitHub, enable the repository, and pull requests enter the queue automatically, judged by the branch's required checks. It is not a replacement for Mergify's full rule engine — arbitrary conditions on labels, authors, and file paths have no equivalent in SolveLang's customer console today, and the migration guide says so plainly.",
      },
    },
    {
      "@type": "Question",
      name: "Where does each queue run?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Mergify runs in Mergify's hosted cloud. SolveLang Merge Governance runs the queue on your own runners, inside your own infrastructure; its control plane works from webhooks, pull request metadata, and check results, and never checks out your code.",
      },
    },
    {
      "@type": "Question",
      name: "What does each cost?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Published prices, read December 20, 2026: Mergify is free for open source and private teams of up to 5 users, then Max at $21 per seat per month (15% less billed yearly), counting only active contributors. SolveLang Merge Governance is Indie $19, Regular $20, and Plus $50 per developer per month.",
      },
    },
    {
      "@type": "Question",
      name: "Can I run both queues at once?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Exactly one queue may govern a branch at a time. The migration path is to enable SolveLang and deactivate Mergify's queue for the repository in the same sitting, keeping your branch protection and required checks exactly as they are.",
      },
    },
  ],
};

const rows: { axis: string; mergify: string; solvelang: string }[] = [
  {
    axis: "Where the queue runs",
    mergify: "Mergify's hosted cloud",
    solvelang: "Your own runners, inside your own infrastructure — the control plane sees metadata and check results, never a checkout",
  },
  {
    axis: "Price",
    mergify: "Free for open source and private teams up to 5 users; Max $21/seat/mo (15% less billed yearly); Enterprise custom. Only active contributors are billed",
    solvelang: "Indie $19, Regular $20, Plus $50 per developer/mo; seats are explicit — manual (buy, then invite) or automatic",
  },
  {
    axis: "Configuration",
    mergify: "YAML configuration file in the repository (`.mergify.yml`) — expressive conditions on labels, authors, files, and checks",
    solvelang: "One-click console: connect, enable per repository, set batch size and pause/freeze windows. No YAML, no condition expressions today",
  },
  {
    axis: "What gets tested",
    mergify: "The speculative result of merging queued pull requests, per its documentation",
    solvelang: "The exact combined landing tree, once per batch, judged fully green before anything lands",
  },
  {
    axis: "Batch failure",
    mergify: "The failing pull request is removed and the queue re-validates the remainder, per its documentation",
    solvelang: "The failing pull request is ejected with its reason; the rest are re-judged on the rebuilt combined tree",
  },
  {
    axis: "Audit trail",
    mergify: "Dashboard and monitoring, per its pricing page",
    solvelang: "A decision audit log: every merge and every block, with its reason, exportable",
  },
  {
    axis: "In the same subscription",
    mergify: "Test Engine — flaky-test metrics and quarantine — is included on every plan",
    solvelang: "Per-second runner minutes in the same account, so the queue's own CI can be metered at $0.004/min instead of per rounded minute",
  },
  {
    axis: "Track record",
    mergify: "Years of production queues across thousands of teams; SOC 2 Type 2 on Max and Enterprise",
    solvelang: "Queue engine live since December 18, 2026; young, and onboarding is assisted today",
  },
];

export default function SolveLangVsMergifyPage() {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <JsonLd data={faqJsonLd} />
      <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="border-b border-line pb-8">
          <p className="text-sm font-semibold text-accent">SolveLang Merge Governance vs Mergify</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">SolveLang vs Mergify</h1>
          <p className="mt-5 max-w-3xl leading-7 text-muted">
            Mergify is the merge queue most teams reach for first, and it earned that: a mature hosted product, an
            expressive YAML rule engine, and a flaky-test engine in the same subscription. SolveLang Merge Governance
            is the queue built on the opposite hosting choice — it runs on your own runners, so your code and your
            merge decisions never leave your infrastructure — at Indie $19, Regular $20, and Plus $50 per developer
            per month. This page states plainly where each one wins.
          </p>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-body">
            Prices and behaviour are from each vendor&apos;s own pages, read December 20, 2026: mergify.com/pricing
            for Mergify; SolveLang&apos;s published prices for SolveLang.
          </p>
        </div>

        <section className="mt-12" aria-labelledby="wins-heading">
          <h2 id="wins-heading" className="text-2xl font-semibold">Where each one wins</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Where Mergify wins</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-muted">
                <li>Maturity: years of production queues, and the operational scar tissue that comes with them.</li>
                <li>Hosted convenience: install the app, write the YAML, and the queue runs in their cloud — nothing of yours to operate.</li>
                <li>Rule breadth: priorities, scopes, two-step CI, scheduled merges and freezes, and conditions on labels, authors, and files.</li>
                <li>Test Engine included on every plan — flaky-test metrics and quarantine beside the queue.</li>
                <li>Billing counts only active contributors, and small private teams (up to 5 users) are free.</li>
              </ul>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Where SolveLang wins</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-muted">
                <li>Where the queue runs: on your own runners, inside your infrastructure. The control plane never checks out your code.</li>
                <li>What the queue&apos;s CI costs: combined-tree testing metered per second at $0.004/min when it runs on SolveLang minutes, instead of per rounded minute.</li>
                <li>The audit log: every merge and every block carries its written reason, exportable for reviewers.</li>
                <li>No config file to own: connect, enable, set batch size and freeze windows in the console.</li>
                <li>A $19 Indie entry point for a single developer or a small team&apos;s first governed repository.</li>
              </ul>
            </article>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="table-heading">
          <h2 id="table-heading" className="text-2xl font-semibold">Side by side</h2>
          <div className="mt-6 overflow-x-auto rounded-3xl border border-line bg-panel shadow-sm">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption className="px-6 pt-5 text-left text-xs font-semibold uppercase tracking-wider text-muted">
                SolveLang vs Mergify — December 2026
              </caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="px-6 py-4 font-semibold text-muted">Axis</th>
                  <th scope="col" className="px-4 py-4 font-semibold">Mergify</th>
                  <th scope="col" className="px-4 py-4 font-semibold">SolveLang Merge Governance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.axis} className="border-b border-line align-top">
                    <th scope="row" className="px-6 py-4 font-semibold">{row.axis}</th>
                    <td className="px-4 py-4 leading-6 text-muted">{row.mergify}</td>
                    <td className="px-4 py-4 leading-6 text-muted">{row.solvelang}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-muted">
            Sources, read December 20, 2026: mergify.com/pricing (Free up to 5 users; Max $21/seat/mo, yearly −15%;
            Test Engine on every plan; SOC 2 Type 2 on Max) and Mergify&apos;s published documentation for queue
            behaviour. SolveLang&apos;s prices and behaviour are its own published record; the queue engine has been
            live since December 18, 2026.
          </p>
        </section>

        <section className="mt-12" aria-labelledby="migrate-heading">
          <h2 id="migrate-heading" className="text-2xl font-semibold">Switching</h2>
          <p className="mt-3 max-w-3xl leading-7 text-muted">
            The migration is deliberately boring: connect GitHub, enable the repository, set the batch size and freeze
            windows, and deactivate Mergify&apos;s queue for that repository in the same sitting — exactly one queue
            may govern a branch. Your branch protection and required checks stay exactly as they are; governance
            judges by them. The{" "}
            <a href="/learn/migrate-from-mergify/" className="font-semibold text-accent">
              migration guide
            </a>{" "}
            maps each Mergify concept to its SolveLang equivalent — and lists, plainly, the Mergify features that
            have no equivalent in the console today, so you can decide with the whole picture.
          </p>
          <p className="mt-6 flex flex-wrap gap-3">
            <a href="/learn/set-up-merge-governance/" className="inline-block rounded-xl bg-accent-solid px-5 py-3 font-semibold text-ink focus-visible:outline focus-visible:outline-2">
              Set up Merge Governance
            </a>
            <a href="/merge-queue-alternatives/" className="inline-block rounded-xl border border-line-strong bg-panel px-5 py-3 font-semibold text-body">
              All merge queue alternatives
            </a>
          </p>
        </section>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/pricing/" className="font-semibold text-accent">Merge Governance pricing</a></li>
            <li><a href="/account/live-center/" className="font-semibold text-accent">Open the Live Center</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
            <li><a href="/learn/github-merge-queue-vs-mergify-vs-solvelang/" className="font-semibold text-accent">GitHub queue vs Mergify vs SolveLang</a></li>
          </ul>
        </nav>
      </div>
    </main>
  );
}
