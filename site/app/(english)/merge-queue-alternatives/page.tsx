import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/merge-queue-alternatives/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Merge Queue Alternatives Compared — Hosted Queues vs Your Own Runners",
  description: "Every merge queue in this comparison is a hosted SaaS except one. SolveLang Merge Governance runs the queue on your own runners, inside your own infrastructure — compared honestly against Mergify, Aviator, Graphite, and Trunk.",
  alternates: { canonical: "https://www.solve-lang.com/merge-queue-alternatives/" },
};

const auditHref = "mailto:hello@solve-lang.com?subject=Free%20Queue-Pain%20Audit";

const columns = ["SolveLang Merge Governance", "Mergify", "Aviator", "Graphite", "Trunk"] as const;

const rows: { axis: string; cells: string[] }[] = [
  {
    axis: "Where the queue runs",
    cells: [
      "On your own runners, inside your own infrastructure",
      "Vendor cloud",
      "Vendor cloud",
      "Vendor cloud",
      "Vendor cloud",
    ],
  },
  {
    axis: "Tested tree = landed tree",
    cells: [
      "Yes — the tree that lands is byte-identical to the tree that was tested",
      "Per Mergify’s docs, the queue validates the speculative result of merging queued PRs before landing",
      "Per Aviator’s docs, the queue tests the combined state of queued PRs before merging",
      "Per Graphite’s docs, the queue validates stacked PRs in order before they merge",
      "Per Trunk’s docs, the queue tests the predicted merged result before landing",
    ],
  },
  {
    axis: "Batching",
    cells: [
      "Live — combined-tree batches form on the production queue and are judged before anything lands",
      "Yes — can merge queued PRs in batches",
      "Yes — including parallel processing modes, per its docs",
      "Yes — processes the queue in order, validating ahead of the merge point",
      "Yes — batches PRs to reduce CI runs, per its docs",
    ],
  },
  {
    axis: "Batch-failure recovery / bisection",
    cells: [
      "A failed batch dissolves; each PR gets its reason and stands on its own merits",
      "Per its docs, the failing PR is removed and the queue re-validates the remainder",
      "Per its docs, automatic bisection isolates the failing PR in a batch",
      "Per its docs, a failing PR is removed and dependent PRs are re-validated",
      "Per its docs, bisection narrows a failed batch to the failing PR",
    ],
  },
  {
    axis: "Conflict resolution",
    cells: [
      "Not today — no semantic conflict resolution inside the queue. See the honest gap below",
      "Conflicting PRs are flagged for manual resolution, per its docs",
      "Offers AI-assisted conflict resolution, per its docs",
      "Conflicts surface in the stack for manual resolution, per its docs",
      "No in-queue semantic resolution in its published docs",
    ],
  },
  {
    axis: "Configuration",
    cells: [
      "One-click console — no YAML, no config pull requests",
      "YAML configuration file in the repository",
      "YAML configuration file in the repository",
      "Dashboard and repository settings",
      "Configuration file and dashboard settings, per its docs",
    ],
  },
  {
    axis: "Price",
    cells: [
      "Indie $19/dev/mo · Regular $20/dev/mo · Plus $50/dev/mo",
      "$21/seat/mo monthly (15% less billed yearly), after a free tier for up to 5 users",
      "Team $20/dev/mo · Scale $50/dev/mo",
      "$40/user/mo billed annually — merge queue inside the Team plan (a basic queue in the $20 Starter plan)",
      "Free for up to 5 committers; its pricing page no longer publishes a per-seat Team price",
    ],
  },
];

const faqs: { q: string; a: string }[] = [
  {
    q: "What is a merge queue?",
    a: "A merge queue orders pull requests waiting to land on a protected branch, tests the exact combined result of each merge before it lands, and merges only what passes. It exists so a busy main branch stays green even when many pull requests are approved at the same time.",
  },
  {
    q: "What is the best Mergify alternative?",
    a: "It depends on what you are leaving Mergify for. If you want another hosted queue, Aviator, Graphite, and Trunk are the established options. If the reason is where the queue runs and where your code goes, SolveLang Merge Governance is the alternative built around your own runners and your own infrastructure — with its queue engine live since December 18, 2026 on production repositories.",
  },
  {
    q: "Is there a self-hosted merge queue?",
    a: "SolveLang Merge Governance is designed as the self-hosted option: the queue runs on your own runners, inside your own infrastructure, instead of in a vendor’s cloud. Merge Governance is live today for governed merges, and the queue engine has governed landings on production repositories since December 18, 2026 — every landing is judged on the combined tree before it merges.",
  },
  {
    q: "How much does a merge queue cost?",
    a: "Published prices, checked December 20, 2026: SolveLang Merge Governance is Indie $19, Regular $20, and Plus $50 per developer per month. Mergify is $21 per seat per month (15% less billed yearly) after a free tier for up to 5 users. Aviator is $20 per developer per month on Team and $50 on Scale. Graphite includes its merge queue in the $40 per user per month Team plan, billed annually. Trunk is free for up to 5 committers; its pricing page no longer publishes a per-seat Team price.",
  },
  {
    q: "Can a merge queue run on my own CI runners?",
    a: "With SolveLang Merge Governance, yes — that is the design. The queue dispatches your own required CI on your own fleet of runners, so queueing does not move your code into a vendor’s cloud. The hosted queues in this comparison run in the vendor’s cloud instead.",
  },
  {
    q: "What happens when a batch fails?",
    a: "It depends on the tool. Some hosted queues bisect the batch automatically to isolate the failing pull request. In SolveLang Merge Governance today, a batch that fails or conflicts dissolves, and each pull request gets its reason, so nothing lands untested and no failure is hidden inside a batch.",
  },
];

export default function MergeQueueAlternativesPage() {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="border-b border-line pb-8">
          <p className="text-sm font-semibold text-accent">SolveLang Merge Governance, on your own runners</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Merge queue alternatives</h1>
          <p className="mt-5 max-w-3xl leading-7 text-muted">
            Every queue on this page is a hosted SaaS except one. SolveLang Merge Governance runs the queue on your own runners, inside your own infrastructure — the others run it in their cloud, on their terms.
          </p>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-body">
            <strong>Status, stated plainly:</strong> the queue engine went live on December 18, 2026 — it governs merges on production repositories today: every queued pull request is judged on the combined tree before it lands. Governed merges are live today — enable a repository self-serve in the Live Center, with assisted onboarding available.
          </p>
          <p className="mt-6 flex flex-wrap gap-3">
            <a href={auditHref} className="inline-block rounded-xl bg-accent-solid px-5 py-3 font-semibold text-ink focus-visible:outline focus-visible:outline-2">
              Get the free Queue-Pain Audit
            </a>
            <a href="#comparison" className="inline-block rounded-xl border border-line-strong bg-panel px-5 py-3 font-semibold text-body">
              See the comparison
            </a>
          </p>
          <p className="mt-6 text-sm text-muted">
            The searches that lead here: <span className="font-mono text-body">mergify alternatives</span> ·{" "}
            <span className="font-mono text-body">github merge queue alternatives</span> · <span className="font-mono text-body">self-hosted merge queue</span>
          </p>
        </div>

        <section className="mt-12" aria-labelledby="before-heading">
          <p className="font-mono text-sm text-accent">01</p>
          <h2 id="before-heading" className="mt-2 text-2xl font-semibold">Before the table — the two questions nobody else’s comparison asks</h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
            Feature lists make every queue look the same. These two questions separate them — and they are the two that decide what a queue costs you in trust, not just in seats.
          </p>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">1 · Hosting — where does the queue run, and where does your code go?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">
                A hosted queue runs in the vendor’s cloud, which means your code, your diffs, and your merge decisions travel to someone else’s infrastructure to be processed. A queue that runs on your own runners keeps all of that inside the infrastructure you already control, audit, and secure. It is the first question to ask, because every other feature sits downstream of it.
              </p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">2 · Tested-tree identity — is the tree that lands byte-identical to the tree that was tested?</h3>
              <p className="mt-2 text-sm leading-7 text-muted">
                A queue earns its keep with one promise: what lands is what passed. If the landed tree differs from the tested tree — by a rebase, a re-resolution, or a silent change between test and merge — the green check was earned by code that never shipped. Ask every vendor whether the tree that lands is byte-identical to the tree that was tested, and listen carefully to the answer.
              </p>
            </article>
          </div>
        </section>

        <section className="mt-12" id="comparison" aria-labelledby="comparison-heading">
          <p className="font-mono text-sm text-accent">02</p>
          <h2 id="comparison-heading" className="mt-2 text-2xl font-semibold">The comparison — five queues, side by side</h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
            SolveLang Merge Governance against Mergify, Aviator, Graphite, and Trunk — on the axes that decide where your code goes and what actually lands. Competitor behaviour is described from each vendor’s published documentation, stated neutrally.
          </p>
          <div className="mt-6 overflow-x-auto rounded-3xl border border-line bg-panel shadow-sm">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <caption className="px-6 pt-5 text-left text-xs font-semibold uppercase tracking-wider text-muted">Merge queue comparison — December 2026</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="px-6 py-4 font-semibold text-muted">Axis</th>
                  {columns.map((name, i) => (
                    <th key={name} scope="col" className="px-4 py-4 font-semibold">
                      {name}
                      <span className="block text-xs font-normal text-muted">{i === 0 ? "On your own runners" : "Hosted SaaS"}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.axis} className="border-b border-line align-top last:border-0">
                    <th scope="row" className="px-6 py-4 font-semibold">{row.axis}</th>
                    {row.cells.map((cell, i) => (
                      <td key={i} className={i === 0 ? "px-4 py-4 leading-6 text-body" : "px-4 py-4 leading-6 text-muted"}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-muted">
            Prices: published prices, December 2026, from each vendor’s own pricing page — re-read December 20, 2026 (mergify.com/pricing, aviator.co/pricing, graphite.dev/pricing, trunk.io/pricing). One change since the December 18 read: Trunk’s page no longer publishes a per-seat Team price; no other rate had moved. SolveLang’s status: Merge Governance is live today for governed merges; the queue engine has been live on production repositories since December 18, 2026.
          </p>
        </section>

        <section className="mt-12" id="honest-gap" aria-labelledby="gap-heading">
          <h2 id="gap-heading" className="text-2xl font-semibold">The honest gap — what SolveLang does not do, yet</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">No semantic conflict resolution inside the queue today</h3>
              <p className="mt-2 text-sm leading-7 text-muted">
                SolveLang does not do semantic conflict resolution inside the queue today. If a batch conflicts, the batch dissolves and each pull request gets its reason — nothing is resolved on your behalf, and nothing lands on a guess. Semantic resolution is the last phase of a published 8-phase build plan, and we would rather show you the plan than pretend the phase is finished.
              </p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">What happens instead</h3>
              <p className="mt-2 text-sm leading-7 text-muted">
                The batch dissolves. Each PR is told exactly why — which check failed, or where it conflicted — and re-enters on its own merits. Slow, plain, and never silent.
              </p>
              <h3 className="mt-5 text-lg font-semibold">Who should pick something else</h3>
              <p className="mt-2 text-sm leading-7 text-muted">
                Teams that need in-queue AI conflict resolution today should pick the tool that has it. We would rather lose that comparison honestly than win it with a claim we have not earned.
              </p>
            </article>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="difference-heading">
          <p className="font-mono text-sm text-accent">03</p>
          <h2 id="difference-heading" className="mt-2 text-2xl font-semibold">The difference that matters — what “on your own runners” changes</h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">It is one architectural decision, and it changes three everyday things.</p>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Your code stays home</h3>
              <p className="mt-2 text-sm leading-7 text-muted">
                Your code never leaves your infrastructure for queueing. There is no vendor copy of your diffs, no second place your source has to be trusted, secured, and audited.
              </p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Your CI does the testing</h3>
              <p className="mt-2 text-sm leading-7 text-muted">
                The queue dispatches your own required CI on your fleet — the same runners, the same checks, the same environment your team already trusts. No parallel test world to keep in sync.
              </p>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <h3 className="text-lg font-semibold">Settings change in one click</h3>
              <p className="mt-2 text-sm leading-7 text-muted">
                Queue settings change from a console, in one click. No YAML to edit, no configuration file to version, and no config pull request to shepherd through review.
              </p>
            </article>
          </div>
          <p className="mt-6 max-w-3xl text-sm leading-7 text-body">
            A true story, from a real repository: with a YAML-configured queue, the pull request that changes the queue’s own configuration can itself get stuck in the queue it configures — waiting on the very rules it exists to fix. A console setting cannot deadlock against itself.
          </p>
        </section>

        <section className="mt-12" id="numbers" aria-labelledby="numbers-heading">
          <p className="font-mono text-sm text-accent">04</p>
          <h2 id="numbers-heading" className="mt-2 text-2xl font-semibold">Our own numbers — the Queue Waste Report, on ourselves first</h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
            Before we report on anyone else’s queue, we publish the report on our own. These are the measured figures from our own repository’s queue — the same report we offer to run on yours.
          </p>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <p className="text-4xl font-semibold tracking-tight">4</p>
              <h3 className="mt-3 text-sm font-semibold">PRs entered the queue in 7 days</h3>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <p className="text-4xl font-semibold tracking-tight">1 (25%)</p>
              <h3 className="mt-3 text-sm font-semibold">of them merged</h3>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <p className="text-4xl font-semibold tracking-tight">3</p>
              <h3 className="mt-3 text-sm font-semibold">dequeued when checks failed</h3>
            </article>
            <article className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
              <p className="text-4xl font-semibold tracking-tight">5</p>
              <h3 className="mt-3 text-sm font-semibold">CI runs spent per merged PR</h3>
            </article>
          </div>
          <p className="mt-6 max-w-3xl text-sm leading-7 text-body">
            Where the queue time actually went: average queue time was <strong>2h 16m</strong> per PR. Almost none of it was waiting — nearly all of it was CI running, again and again: <strong>80% of runs wasted</strong> on work that never landed. Waiting for CI — 4%. CI runtime — 96%.
          </p>
          <div className="mt-6 rounded-3xl bg-canvas p-7 text-ink">
            <h3 className="text-xl font-semibold">Get this report on your repository — free</h3>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-body">
              The free Queue-Pain Audit is a one-page Queue Waste Report computed from your repository’s public queue and check history: how many PRs entered, how many landed, how many CI runs each merge really cost. The two things the queue is eating — your CI hours, and a clear read on where they go.
            </p>
            <a href={auditHref} className="mt-5 inline-block rounded-xl bg-accent-solid px-5 py-3 font-semibold text-ink focus-visible:outline focus-visible:outline-2">
              Get the free Queue-Pain Audit
            </a>
          </div>
        </section>

        <section className="mt-12" id="faq" aria-labelledby="faq-heading">
          <p className="font-mono text-sm text-accent">05</p>
          <h2 id="faq-heading" className="mt-2 text-2xl font-semibold">Questions — merge queue questions, answered straight</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {faqs.map((item) => (
              <article key={item.q} className="rounded-3xl border border-line bg-panel p-6 shadow-sm">
                <h3 className="text-lg font-semibold">{item.q}</h3>
                <p className="mt-2 text-sm leading-7 text-muted">{item.a}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-12 rounded-3xl bg-canvas p-7 text-ink" aria-labelledby="start-heading">
          <h2 id="start-heading" className="text-2xl font-semibold">Understand first. Automate second.</h2>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-body">
            Start with the report, not the tool. One page, computed from your repository’s own queue and check history — free, and yours to keep either way.
          </p>
          <a href={auditHref} className="mt-6 inline-block rounded-xl bg-accent-solid px-5 py-3 font-semibold text-ink focus-visible:outline focus-visible:outline-2">
            Get the free Queue-Pain Audit
          </a>
          <p className="mt-6 text-sm text-muted">Merge Governance pricing: <a href="/pricing/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=merge-queue-alternatives" className="font-semibold text-accent">see plans and seat pricing</a>.</p>
          <p className="mt-6 text-sm text-muted">SolveLang — Merge Governance, on your own runners. Queue engine live on production repositories since December 18, 2026.</p>
        </section>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/vs/mergify/" className="font-semibold text-accent">SolveLang vs Mergify, in depth</a></li>
            <li><a href="/account/live-center/" className="font-semibold text-accent">Open the Live Center</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
            <li><a href="/learn/migrate-from-mergify/" className="font-semibold text-accent">Migrating from Mergify</a></li>
          </ul>
        </nav>
      </div>
    </main>
  );
}
