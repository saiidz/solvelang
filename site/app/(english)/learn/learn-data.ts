// Learn hub: one entry per guide. Every guide is titled as the question a
// developer would type, opens with the answer, carries a table where the
// comparison is the point, is dated, and states its honest limits on the
// page. Prices are SolveLang's published prices or a competitor's own
// pricing page, re-read on the date the page says.

export interface LearnCode {
  intro?: string;
  code: readonly string[];
  outro?: string;
}

export interface LearnTable {
  caption: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
  note?: string;
}

export interface LearnSection {
  heading: string;
  body: readonly string[];
  steps?: readonly string[];
  code?: readonly LearnCode[];
  table?: LearnTable;
}

export interface LearnLink {
  href: string;
  label: string;
}

export interface LearnEntry {
  slug: string;
  question: string;
  title: string;
  summary: string;
  updated: string;
  author: string;
  intro: readonly string[];
  sections: readonly LearnSection[];
  limits: readonly string[];
  links: readonly LearnLink[];
}

const AUTHOR = "SolveLang team";
const UPDATED = "December 20, 2026";

export const learnGuides: readonly LearnEntry[] = [
  {
    slug: "what-is-a-merge-queue",
    question: "What is a merge queue?",
    title: "What is a merge queue?",
    summary:
      "A merge queue lines up the pull requests approved for a protected branch, tests the exact combined result of each merge before it lands, and merges only what passes — so main stays green without anyone rebasing by hand.",
    updated: UPDATED,
    author: AUTHOR,
    intro: [
      "In one paragraph: a merge queue is an automated line for pull requests. Instead of every author merging their own branch the moment their own checks pass, pull requests enter the queue in order; the queue builds the tree that would result from merging them — base branch plus everything ahead in the queue — runs the required checks on that combined tree, and lands only the merges that pass. A pull request that fails is removed with its reason, and the rest of the queue is re-judged on the new combined tree.",
      "The problem it solves is specific: two pull requests can each pass CI on their own branches and still break main when they land together, because neither was ever tested against the other. The busier the branch, the more often that happens — and the more time authors spend updating branches and re-running checks just to earn a merge slot.",
    ],
    sections: [
      {
        heading: "Why “require branches to be up to date” is not enough",
        body: [
          "Branch protection can require a pull request branch to be up to date with the base branch before merging. That does test the combined result — one pull request at a time, driven by hand. On a busy branch it turns into a race: while one author updates and waits for checks, another merge lands, and the first author's branch is stale again. The queue replaces that race with an ordered line and does the updating, testing, and merging itself.",
        ],
        table: {
          caption: "Four ways to land a pull request, compared",
          columns: ["Way", "What gets tested before landing", "Who keeps branches current", "Written reason per merge"],
          rows: [
            ["Direct merge", "The pull request branch alone", "The author, by hand", "No"],
            ["Require up-to-date branches", "Base + this pull request, one at a time", "The author, repeatedly, in a race with every other merger", "No"],
            ["GitHub's built-in merge queue", "Merge groups: base + the pull requests ahead in the queue", "The queue", "Queue events on the pull request timeline"],
            [
              "SolveLang Merge Governance",
              "The exact combined landing tree, once per batch, on your own runners",
              "The queue",
              "Yes — every merge and every block is written to a decision audit log",
            ],
          ],
          note: "GitHub's queue behaviour is described from GitHub's own documentation (Managing a merge queue, read December 20, 2026): it is available in public repositories owned by an organization, and in private repositories owned by organizations on GitHub Enterprise Cloud.",
        },
      },
      {
        heading: "How a queue works, step by step",
        body: [],
        steps: [
          "A pull request is approved and passes its own required checks, and is added to the queue.",
          "The queue forms the combined tree: the base branch plus this pull request and every pull request ahead of it.",
          "The required checks run on that combined tree — the exact code that would land.",
          "On green, the tested tree lands. Nothing is re-resolved or re-based between test and merge.",
          "On red, the failing pull request is removed with its reason, the combined tree is rebuilt without it, and the rest of the queue is judged again.",
        ],
      },
      {
        heading: "What it costs, and what it saves",
        body: [
          "A queue spends CI runs: every merge group is a real test run of the combined tree. What it saves is larger on a busy branch — the repeated per-author update-and-rerun cycles, the broken-main firefights, and the reverts. Batching is the lever that keeps the cost down: a governed queue can test several pull requests as one combined tree in one battery instead of one full run per pull request plus one per merge.",
          "Whether the trade pays is measurable on your own repository before you commit to anything: the free Queue Waste Report reads your recent merges and counts the runs your queue behaviour already costs you.",
        ],
      },
      {
        heading: "Who needs one, and who does not",
        body: [
          "A queue earns its keep when several people merge into the same protected branch every day, when main breaking is expensive, or when the up-to-date race is visibly eating author time. A solo project, or a branch that sees a merge a week, does not need one — branch protection alone is the right amount of machinery there.",
          "SolveLang's own queue — Merge Governance, with its queue engine live since December 18, 2026 — runs the queue on your own runners, inside your own infrastructure: the control plane works from webhooks, pull request metadata, and check results, and never checks out your code. Plans are Indie $19, Regular $20, and Plus $50 per developer per month.",
        ],
      },
    ],
    limits: [
      "A merge queue does not fix flaky tests. A flaky required check will eject healthy pull requests from any queue; quarantine the flake first.",
      "A queue adds latency to each individual merge — the combined tree must be tested before anything lands. Batching trades a little more latency for far fewer CI runs.",
      "Every queue still depends on required checks being configured on the protected branch. With no required checks, there is nothing for a queue to judge.",
    ],
    links: [
      { href: "/learn/github-merge-queue-vs-mergify-vs-solvelang/", label: "GitHub merge queue vs Mergify vs SolveLang" },
      { href: "/merge-queue-alternatives/", label: "Merge queue alternatives, compared fairly" },
      { href: "/learn/set-up-merge-governance/", label: "Set up Merge Governance" },
      { href: "/ci-bill-check/", label: "CI Bill Check — price your own minutes both ways" },
    ],
  },
  {
    slug: "reduce-github-actions-costs",
    question: "How do I reduce GitHub Actions costs?",
    title: "How to reduce GitHub Actions costs",
    summary:
      "In the order most teams find the money: stop paying for rounded-up minutes, right-size the runners, cache what rebuilds every run, stop running CI that cannot change the outcome, and batch merges so the combined tree is tested once. The formula and a worked month are on this page.",
    updated: UPDATED,
    author: AUTHOR,
    intro: [
      "GitHub Actions bills every job per started minute: a 30-second job costs the same as a 60-second one. Your bill is therefore `sum over jobs of ceil(job minutes) × the per-minute rate` — and the rounding term is often the largest single lever, because it scales with job count, not with work done. Per-second metering removes it: the same work is billed for the seconds it actually ran.",
      "This page works one month end to end, then lists the levers in the order to pull them. Every rate below is GitHub's published January 2026 rate card, the same card published in full on our minutes-cost page (read November 28, 2026).",
    ],
    sections: [
      {
        heading: "The worked month",
        body: [
          "A repository runs 6,000 Linux jobs in a month, averaging 30 seconds of work per job. Replace the inputs with your own — job count and average job length are the whole story.",
        ],
        steps: [
          "Actual work: 6,000 jobs × 30 seconds = 180,000 seconds = 3,000 minutes of work.",
          "GitHub bills each job rounded up to a whole minute: 6,000 jobs × 1 billed minute = 6,000 billed minutes.",
          "GitHub's bill: 6,000 × $0.006 = $36. Of that, rounding alone is 3,000 minutes × $0.006 = $18 — half the bill buys no work.",
          "The same 180,000 seconds metered per second at SolveLang Standard's $0.004/min: 3,000 minutes × $0.004 = $12.",
        ],
        table: {
          caption: "GitHub-hosted runner rates used above — January 2026 rate card",
          columns: ["Runner", "Rate"],
          rows: [
            ["Linux (2-core)", "$0.006/min"],
            ["Windows (2-core)", "$0.010/min"],
            ["macOS", "$0.062/min"],
            ["Larger Linux x64 runners", "$0.012/min (4-core) to $0.252/min (96-core)"],
          ],
          note: "Source: GitHub's pricing reference, January 2026 rate card, as published on our minutes-cost page (read November 28, 2026). Every job on every runner is rounded up to a whole minute.",
        },
      },
      {
        heading: "The levers, in order",
        body: [],
        steps: [
          "Delete the rounding. Short jobs pay the worst rounding tax. Either make jobs longer and fewer, or meter them per second — SolveLang Standard minutes are $0.004/min metered per second with a 10-second minimum per job: packs of 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400, and connecting GitHub earns 300 free trial minutes once per GitHub account.",
          "Right-size the runner. A job that uses one core on a 4-core larger runner pays the 4-core rate for the whole run. Match the runner size to the job's real parallelism.",
          "Cache what rebuilds every run. Dependency downloads and Docker layer rebuilds are pure repetition; a cache beside the runners turns them into a lookup.",
          "Stop running CI that cannot change the outcome. Path filters for documentation-only changes, skipping drafts, and cancelling superseded runs on the same branch all remove whole jobs from the bill.",
          "Batch merges through a queue. Without one, a busy branch pays a full run per pull request plus a re-run after every competing merge. A governed queue tests the combined landing tree once per batch.",
        ],
      },
      {
        heading: "Measure yours before changing anything",
        body: [
          "The free CI Bill Check prices your real runs both ways — type the minutes from your own GitHub bill for an estimate on the rate card, or name a public repository and have its 10 most recent real runs priced under both meters, over the measured sample only. When the number is measured, the levers above stop being advice and become a ranked list for your repository.",
        ],
      },
    ],
    limits: [
      "The worked month is an example with stated inputs, not a promise: a month of few, long jobs has almost no rounding to delete, and per-second metering saves correspondingly little.",
      "Per-second metering applies to the jobs a SolveLang runner actually ran; jobs your own runners or GitHub-hosted runners ran are never billed by SolveLang.",
      "Prepaid minutes expire 12 months after purchase and never auto-renew; at a zero balance no machines launch, so a job simply waits for another runner — you cannot be charged beyond the minutes you bought.",
    ],
    links: [
      { href: "/ci-bill-check/", label: "CI Bill Check — measure your own runs" },
      { href: "/minutes-cost/", label: "The full January 2026 rate card" },
      { href: "/reduce-bill/", label: "Reduce the bill — the levers in detail" },
      { href: "/learn/should-you-self-host-github-actions-runners/", label: "Should you self-host GitHub Actions runners?" },
    ],
  },
  {
    slug: "should-you-self-host-github-actions-runners",
    question: "Should you self-host GitHub Actions runners?",
    title: "Should you self-host GitHub Actions runners?",
    summary:
      "Self-hosting trades GitHub's per-minute bill for a machine bill plus a maintenance bill. It pays at high, steady volume with someone who owns the fleet; it loses money and time at low or spiky volume. There is also a middle path: per-second minutes on machines somebody else maintains.",
    updated: UPDATED,
    author: AUTHOR,
    intro: [
      "The honest answer is arithmetic plus ownership. GitHub-hosted runners cost $0.006 per Linux minute (January 2026 rate card) with zero maintenance and a fresh machine per job. A self-hosted fleet costs whatever the machines cost — usually far less per minute at volume — plus the hours to provision, patch, secure, and replace them, forever. Below a few thousand minutes a month, the maintenance hours are worth more than the minutes saved. Far above that, the minutes dominate and self-hosting wins — if someone actually owns the fleet.",
      "This page compares the three real options on the axes that decide it, including the option most comparisons skip: keeping GitHub's workflow files exactly as they are and buying per-second minutes on machines a provider maintains.",
    ],
    sections: [
      {
        heading: "The three options, compared",
        body: [],
        table: {
          caption: "GitHub-hosted vs do-it-yourself self-hosted vs SolveLang runner minutes",
          columns: ["Axis", "GitHub-hosted", "DIY self-hosted", "SolveLang runner minutes"],
          rows: [
            ["Billing", "$0.006/min Linux, rounded up to the whole minute, per job", "Your cloud or hardware bill, whether the machines are busy or idle", "$0.004/min metered per second, 10-second minimum; prepaid packs 5,000/$20 · 25,000/$100 · 100,000/$400"],
            ["Who maintains the machines", "GitHub", "You — provisioning, images, patching, runner updates, replacement", "SolveLang — a fresh machine per job, destroyed when the job ends"],
            ["Idle cost", "None", "You pay for capacity waiting for work", "None — at a zero balance no machines launch at all"],
            ["Your network and hardware", "GitHub's machines only", "Yes — jobs can reach your internal network and special hardware", "SolveLang's machines; your internal network is not reachable"],
            ["Workflow changes", "None", "Route jobs with `runs-on: [self-hosted, <your label>]`", "Route jobs with `runs-on: [self-hosted, solvelang-runners-standard]`"],
          ],
          note: "GitHub's rate is the January 2026 rate card as published on our minutes-cost page (read November 28, 2026). SolveLang's prices are its published prices.",
        },
      },
      {
        heading: "When self-hosting pays",
        body: [],
        steps: [
          "Your volume is high and steady — thousands of minutes a month, most of the day, so the machines you maintain are rarely idle.",
          "Your jobs need something GitHub's machines cannot give you: your internal network, licensed software, GPUs or other special hardware, or very large machines.",
          "Someone on the team owns the fleet as a named responsibility — updates, images, security, and the 2 a.m. failure are theirs.",
          "Your repositories are private. GitHub warns against self-hosted runners on public repositories, because a fork pull request can execute arbitrary code on the runner machine.",
        ],
      },
      {
        heading: "When it does not",
        body: [],
        steps: [
          "Volume is low or spiky: a queue at 9 a.m. and silence the rest of the day means paying for idle capacity and still queueing at the peak.",
          "Nobody owns the fleet. An unpatched runner fleet is a security liability inside your network, and runner software that falls behind stops picking up jobs.",
          "The real problem is the shape of the bill, not the rate: if half your GitHub bill is rounded-up partial minutes, per-second metering removes that half without a single machine to maintain.",
        ],
        code: [
          {
            intro: "Routing a job is one line either way. A job that asks for SolveLang's Standard pool:",
            code: ["jobs:", "  test:", "    runs-on: [self-hosted, solvelang-runners-standard]"],
            outro:
              "The pool can also be chosen per pull request with a label: `solvelang-runners-high-power` runs the pull request's jobs on the High-Power pool; `solvelang-runners-standard` keeps them on Standard. Jobs already running are not moved.",
          },
        ],
      },
      {
        heading: "The middle path, stated plainly",
        body: [
          "SolveLang runner minutes exist for the teams in the second list who still want the first list's economics: per-second billing at $0.004/min on machines SolveLang maintains, a fresh machine per job, and a prepaid balance that can never overrun — at zero balance, no machines launch and a job simply waits for another runner. Connecting GitHub earns 300 free trial minutes once per GitHub account, which is enough to price your real jobs before spending anything.",
          "What the middle path cannot do: reach inside your network, or run on your special hardware. If that is your requirement, self-host properly, with an owner — or keep those specific jobs on your own runners and meter the rest per second; the two mix freely, because routing is per job.",
        ],
      },
    ],
    limits: [
      "This page cannot do your arithmetic: your minutes, your job shapes, and your cloud prices decide it. The free CI Bill Check measures your real runs and prices them under both meters.",
      "Self-hosted runners for GitHub Actions require the runner application to stay current; GitHub forces updates on a cadence you do not choose, and an out-of-date runner can be blocked from taking jobs.",
      "SolveLang minutes are billed only for jobs a SolveLang runner actually ran, and prepaid minutes expire 12 months after purchase.",
    ],
    links: [
      { href: "/learn/reduce-github-actions-costs/", label: "How to reduce GitHub Actions costs" },
      { href: "/docs/runner-minutes/", label: "Buy runner minutes and run jobs on SolveLang runners" },
      { href: "/runner-pricing-compared/", label: "Runner pricing, compared" },
      { href: "/ci-bill-check/", label: "CI Bill Check — measure your own runs" },
    ],
  },
  {
    slug: "github-merge-queue-vs-mergify-vs-solvelang",
    question: "GitHub merge queue vs Mergify vs SolveLang — which one?",
    title: "GitHub merge queue vs Mergify vs SolveLang",
    summary:
      "GitHub's built-in queue costs nothing extra but only covers public organization repositories and private repositories on Enterprise Cloud, and tests merge groups inside GitHub's own model. Mergify is the mature hosted queue: $21 per seat per month, free for up to 5 users, configured in YAML. SolveLang Merge Governance runs the queue on your own runners at $19–$50 per developer per month, with the combined tree tested once and every decision written to an audit log.",
    updated: UPDATED,
    author: AUTHOR,
    intro: [
      "All three tools exist to keep a busy main branch green. They differ in where the queue runs, what it costs, how it is configured, and which repositories can use it at all — and for many teams the availability line decides before any feature comparison starts: per GitHub's documentation (read December 20, 2026), GitHub's merge queue is available in public repositories owned by an organization, and in private repositories owned by organizations using GitHub Enterprise Cloud.",
      "Every competitor price and behaviour below is from that vendor's own pricing page or documentation, read December 20, 2026, with the source named under the table.",
    ],
    sections: [
      {
        heading: "Side by side",
        body: [],
        table: {
          caption: "GitHub merge queue vs Mergify vs SolveLang Merge Governance",
          columns: ["Axis", "GitHub merge queue", "Mergify", "SolveLang Merge Governance"],
          rows: [
            ["Where the queue runs", "Inside GitHub", "Mergify's hosted cloud", "On your own runners, inside your own infrastructure; the control plane sees metadata and check results, never a checkout"],
            ["Availability", "Public repositories owned by an organization; private repositories only for organizations on GitHub Enterprise Cloud", "Any GitHub repository the app is installed on", "Any repository you connect through the GitHub App installation"],
            ["Price", "Included in GitHub plans — Team $4/user/mo; Enterprise Cloud $21/user/mo", "Free for open source and private teams up to 5 users; Max $21/seat/mo (15% less billed yearly); Enterprise custom", "Indie $19, Regular $20, Plus $50 per developer/mo"],
            ["Configuration", "Branch protection / ruleset settings in GitHub", "YAML configuration file in the repository (`.mergify.yml`)", "One-click console — connect, enable per repository, set batch size and pause/freeze windows; no YAML"],
            ["What gets tested", "Merge groups: base plus the pull requests ahead in the queue; workflows must trigger on `merge_group`", "The speculative result of merging queued pull requests, per its docs", "The exact combined landing tree, once per batch, judged before anything lands"],
            ["Batch failure", "The failing pull request is removed from the queue and the merge group is rebuilt, per GitHub's docs", "The failing pull request is removed and the queue re-validates the remainder, per its docs", "The failing pull request is ejected with its reason; the rest are re-judged on the rebuilt combined tree"],
            ["Audit trail", "Queue events on the pull request timeline", "Dashboard and monitoring, per its pricing page", "A decision audit log: every merge and every block, with its reason, exportable"],
            ["Extras in the box", "None — it is one feature of the platform", "Test Engine (flaky-test tooling) is included on every plan", "The same account carries per-second runner minutes, so the queue's CI can itself be metered per second"],
          ],
          note: "Sources, all read December 20, 2026: GitHub Docs, “Managing a merge queue” (availability, merge-group behaviour, settings); github.com/pricing (Team $4, Enterprise $21 per user/mo); mergify.com/pricing (Free up to 5 users, Max $21/seat/mo, yearly −15%, Test Engine on every plan); SolveLang's published prices.",
        },
      },
      {
        heading: "Where each one wins — stated plainly",
        body: [
          "GitHub's queue wins when it is available to you and enough: if your repositories are public, or your organization already pays for Enterprise Cloud, the queue is already in the platform at no extra line item, with nothing new to install or trust. Its settings — merge method, build concurrency, merge limits, status check timeout — cover the common cases.",
          "Mergify wins on maturity and breadth. It has run queues in production for years, its configuration covers priorities, scopes, two-step CI, scheduled merges and freezes, and its Test Engine attacks flaky tests in the same subscription. If you want the most battle-tested hosted queue and your code may live in a vendor's cloud, it is the safe pair of hands — at $21 per active seat per month.",
          "SolveLang wins where the queue runs and what the CI costs. The queue executes on your own runners, so code and merge decisions stay inside your infrastructure, every decision is written to an audit log with its reason, and — when the queue's checks run on SolveLang minutes — the combined-tree testing is metered per second at $0.004/min instead of per rounded minute. It is the youngest of the three, and this page will not pretend otherwise.",
        ],
      },
      {
        heading: "The deciding questions",
        body: [],
        steps: [
          "Can GitHub's queue even see your repositories? Private repositories outside Enterprise Cloud rule it out today.",
          "May your code and merge decisions be processed in a vendor's cloud? If not, the hosted queues are out, whatever their features.",
          "What does the queue's own CI cost? A queue multiplies combined-tree runs; whether those minutes are rounded up per job or metered per second is a real monthly number — measure it with the CI Bill Check.",
          "Do you need a written reason for every merge and block — for reviewers, auditors, or your future selves? That is a feature, and not every queue has it.",
        ],
      },
    ],
    limits: [
      "Prices move. This page is dated December 20, 2026 and names its sources; re-read the vendor's pricing page before a purchase decision, exactly as we did.",
      "Feature behaviour for GitHub and Mergify is summarised from their public documentation, not from running their products; where a behaviour matters to you, their docs are the authority.",
      "SolveLang Merge Governance is live since December 18, 2026 and young: it does not offer Mergify's rule-expression breadth (arbitrary conditions on labels, authors, and file paths) in its customer console today.",
    ],
    links: [
      { href: "/learn/what-is-a-merge-queue/", label: "What is a merge queue?" },
      { href: "/merge-queue-alternatives/", label: "Merge queue alternatives — the full comparison" },
      { href: "/vs/mergify/", label: "SolveLang vs Mergify, in depth" },
      { href: "/learn/set-up-merge-governance/", label: "Set up Merge Governance" },
      { href: "/pricing/", label: "Merge Governance pricing" },
      { href: "/account/live-center/", label: "Open the Live Center" },
      { href: "/learn/", label: "All learn guides" },
    ],
  },
  {
    slug: "set-up-merge-governance",
    question: "How do I set up SolveLang Merge Governance?",
    title: "Set up Merge Governance",
    summary:
      "Sign in, connect GitHub through the app installation, press Enable on a repository — its pull requests enter your queue automatically. No YAML file, no label, no manual step after Enable. Then set the batch size and freeze windows, and choose how seats work.",
    updated: UPDATED,
    author: AUTHOR,
    intro: [
      "Merge Governance is set up from your SolveLang account, in the browser, in this order: connect GitHub, enable a repository, set the queue rules, choose the seat mode. The whole flow is clicks — there is no configuration file to write and nothing to add to your repository. The queue engine has been live since December 18, 2026.",
      "Plans: Indie $19, Regular $20, Plus $50 per developer per month. Seats are explicit — a developer is covered by a purchased seat, and you choose whether seats are added by hand or automatically (step 5).",
    ],
    sections: [
      {
        heading: "The setup, step by step",
        body: [],
        steps: [
          "Sign in to your SolveLang account and open the Live Center (`/account/live-center/`) — Merge Governance lives there, with your queue, statistics, configuration, and seats.",
          "Choose Connect GitHub. That starts the GitHub App installation — pick the repositories the installation may access. Only repositories covered by an installation can be enabled; a repository that is not connected through an installation yet cannot be enabled.",
          "Back in the Live Center, press Enable on a repository. From that click its pull requests enter your queue automatically — no label to add, no manual step, nothing to paste into the repository.",
          "Set the queue rules for the repository: the batch size (how many ready pull requests are tested as one combined tree) and pause — pause the queue now, or set freeze windows by day, time, and timezone for the hours merges should hold.",
          "Choose the seat mode. Manual: you buy seats first, then invite each developer; a seat activates when they accept, and only against a purchased seat. Automatic: the first time a developer connected through your GitHub access uses Merge Governance, a seat is added and billed automatically.",
          "Open a pull request against the governed branch and watch it appear in your queue on the same page, with its state — queued, merged, or dequeued with its reason.",
        ],
      },
      {
        heading: "What the queue judges by",
        body: [
          "Enable does not ask you to re-type your checks. Governance judges pull requests by the required checks already configured on the branch — the same checks your branch protection requires — and lands a batch only when the combined tree is fully green. Every merge and every block is written to the decision audit log with its reason.",
          "Your code never leaves your infrastructure: the control plane works from webhooks, pull request metadata, and check results — never a checkout. The checks themselves run on your runners.",
        ],
      },
      {
        heading: "Optional: run the queue's CI on per-second minutes",
        body: [
          "Queue testing spends CI runs. If those runs execute on GitHub-hosted runners they are billed per rounded minute; on SolveLang runner minutes they are metered per second at $0.004/min. Routing is one line in the workflow file, and the same account holds both balances.",
        ],
        code: [
          {
            intro: "A job that runs on SolveLang's Standard pool:",
            code: ["jobs:", "  test:", "    runs-on: [self-hosted, solvelang-runners-standard]"],
            outro:
              "Packs are 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400, metered per second with a 10-second minimum per job. Connecting GitHub earns 300 free trial minutes once per GitHub account. The runner-minutes guide in the documentation covers pools, labels, and metering in full.",
          },
        ],
      },
      {
        heading: "Coming from Mergify?",
        body: [
          "There is no `.mergify.yml` to port line by line — the concepts map onto console settings instead: batch size, required checks, pause and freeze windows. The migration guide maps each Mergify concept to its SolveLang equivalent, and states plainly which Mergify features have no equivalent in the customer console today.",
        ],
      },
    ],
    limits: [
      "Setup is self-serve in the Live Center; if your organization needs something the console does not expose yet, write to hello@solve-lang.com and a human sets it up with you.",
      "A repository must be covered by the GitHub App installation before it can be enabled — repository access is controlled in your GitHub installation settings, not in SolveLang.",
      "Governance can only judge by required checks that exist: a branch with no required checks configured gives the queue nothing to hold a merge against.",
    ],
    links: [
      { href: "/account/live-center/", label: "Your Live Center — queue, statistics, configuration, seats" },
      { href: "/learn/merge-governance-troubleshooting/", label: "Troubleshooting — the errors and what they mean" },
      { href: "/learn/migrate-from-mergify/", label: "Migrating from Mergify — the concept map" },
      { href: "/docs/runner-minutes/", label: "Runner minutes — pools, labels, metering" },
    ],
  },
  {
    slug: "merge-governance-troubleshooting",
    question: "Merge Governance is not working — what do the errors mean?",
    title: "Merge Governance troubleshooting",
    summary:
      "The four messages the Live Center can show you, what each one actually means, and the fix — including the December 20, 2026 enable failure, whose cause is on our side. Every message quoted here is the page's own text.",
    updated: UPDATED,
    author: AUTHOR,
    intro: [
      "This page covers the setup failures we can evidence — the messages the shipped product itself shows, each with its cause and its fix. If your message is not here, email hello@solve-lang.com with the repository name and the time it happened; the decision audit log and the service logs let us answer with the record, not a guess.",
    ],
    sections: [
      {
        heading: "“This repository is not connected through an installation yet, so it cannot be enabled.”",
        body: [
          "What it means: the repository is not covered by your GitHub App installation's repository access, so there is no installation for governance to attach to. Enable is refused before anything is written.",
          "The fix: in GitHub, open Settings → Applications → the SolveLang Merge Governor app → Repository access, and add the repository (or allow all repositories). Then reload the Live Center and press Enable again. Repository access is yours to grant and revoke in GitHub at any time — SolveLang cannot widen it from its side.",
        ],
      },
      {
        heading: "“This repository could not be enabled just now.”",
        body: [
          "What it means: your Enable press reached us, and the request failed in the account service layer between this page and Merge Governance — before anything was written. It is not your settings; there is nothing to fix on your side.",
          "Where it stands: we have identified the cause in that layer and are deploying the correction. Until the correction is live, the Enable button may still show this message, and pressing it again will not change the result yet. Once it is live, Enable works in one click, with no checks list to send: the gate is discovered from the branch's own required checks. If you see this message, email hello@solve-lang.com with the repository and the time, and we will answer from the record.",
        ],
      },
      {
        heading: "Enabled, but the queue is not there yet",
        body: [
          "Right after Enable, the page can show “Merge Governance is being switched on — your queue will appear here once it is live.” That is a real intermediate state, not an error: the enable is recorded and the queue is being stood up. Give it a few minutes and reload.",
          "If instead the page shows “Your queue could not be loaded just now. Nothing is wrong with your connection settings.” — believe it: that message means the read failed on our side. Reload; if it persists, email us with the time it happened.",
        ],
      },
      {
        heading: "“That developer already has an active seat.”",
        body: [
          "What it means: the developer you tried to invite already holds an active seat on your account, so the invite was refused rather than double-billing a seat. Nothing is broken and nothing was charged. In automatic seat mode this cannot happen at all — a seat is added once, the first time a developer uses Merge Governance through your GitHub access.",
        ],
      },
    ],
    limits: [
      "This page lists the failures the product itself reports. A pull request that never enters the queue for a content reason — a merge conflict with the base branch, or failed required checks — is not an error state: it appears in the queue record as dequeued, with its reason.",
      "Error text is quoted from the product as shipped on December 20, 2026; if a later release rewords a message, this page is updated with it.",
    ],
    links: [
      { href: "/learn/set-up-merge-governance/", label: "Set up Merge Governance" },
      { href: "/solutions/", label: "Solutions library — problems and their fixes" },
      { href: "/support/", label: "Support" },
      { href: "/learn/what-is-a-merge-queue/", label: "What is a merge queue?" },
    ],
  },
  {
    slug: "migrate-from-mergify",
    question: "How do I migrate from Mergify to SolveLang Merge Governance?",
    title: "Migrating from Mergify to SolveLang Merge Governance",
    summary:
      "Connect GitHub, enable the repository, set the batch size and freeze windows, and deactivate Mergify's queue for that repository in the same sitting — exactly one queue may govern a branch. Your branch protection and required checks stay exactly as they are. This page maps each Mergify concept to its SolveLang equivalent, and lists what has no equivalent today.",
    updated: UPDATED,
    author: AUTHOR,
    intro: [
      "The migration is a console sitting, not a project: there is no SolveLang config file to write, because governance settings live on the repository's queue page in your account. What you are really moving is concepts — Mergify expresses them in `.mergify.yml`; SolveLang expresses the ones it supports as settings, and judges merges by the required checks your branch protection already defines.",
      "Read the “no equivalent today” list before you start. If your Mergify setup leans on priorities, two-step CI, or arbitrary condition expressions, those do not exist in SolveLang's customer console yet, and this page will not pretend a mapping exists.",
    ],
    sections: [
      {
        heading: "The concept map",
        body: [],
        table: {
          caption: "Mergify concepts → SolveLang Merge Governance equivalents",
          columns: ["Mergify concept", "SolveLang equivalent", "Notes"],
          rows: [
            ["A queue rule for a repository", "The repository's queue, enabled from Account → Merge Governance", "One queue per repository in the console today; enabling is one click after connecting GitHub"],
            ["`queue_conditions` / `merge_conditions` on checks (e.g. `check-success = ci`)", "The branch's required checks, as configured in branch protection", "Enable sends no checks list: the gate is discovered from the branch's own required checks. Keep your branch protection exactly as it is"],
            ["`batch_size` in a queue rule", "The Batch size setting on the queue page", "How many ready pull requests are tested as one combined tree"],
            ["Queue freeze — scheduled or manual", "Pause, and Freeze windows (days, start/end time, timezone)", "Set on the queue page; resume clears the freeze"],
            ["Removing a repository from Mergify's config", "Deactivate Mergify's queue for the repository in the same sitting as you enable SolveLang", "Exactly one queue may govern a branch at a time — never run both"],
            ["`.mergify.yml` itself", "Nothing to port — delete it once Mergify no longer governs any repository in the repo", "SolveLang keeps no configuration in your repository"],
          ],
          note: "Mergify's configuration concepts are described from Mergify's public documentation and pricing page, read December 20, 2026. SolveLang's settings are the ones the shipped account page exposes.",
        },
      },
      {
        heading: "What has no equivalent today — stated plainly",
        body: [],
        steps: [
          "Priority rules (by label, author, or any condition): the console has no priority lanes today; the queue is first-come, judged in order.",
          "Arbitrary condition expressions over labels, authors, file paths, or titles: governance judges by required checks and the settings above, not by an expression language.",
          "Two-step CI (a reduced check set to enter the queue, the full set to merge): not offered; the combined tree runs the required checks once.",
          "Mergify's Test Engine (flaky-test metrics and quarantine): SolveLang has no equivalent in the Merge Governance console today.",
          "Mergify's pull-request automation rules (auto-approve, auto-assign, comment actions): those are not queue governance; GitHub's own branch protection and CODEOWNERS keep doing that job unchanged.",
        ],
      },
      {
        heading: "The sitting, step by step",
        body: [],
        steps: [
          "Note your Mergify batch size and any freeze schedules — those are the settings you will re-enter.",
          "In SolveLang: sign in, open Account → Merge Governance, Connect GitHub, and make sure the repository is covered by the installation's repository access.",
          "Press Enable on the repository, then set the batch size and freeze windows to match what you noted.",
          "In the same sitting, deactivate Mergify's queue for that repository, so exactly one queue governs the branch.",
          "Open a small pull request and watch it queue, get judged on the combined tree, and land — with its reason in the decision audit log. Then remove `.mergify.yml` when no repository in the repo is governed by Mergify anymore.",
        ],
      },
    ],
    limits: [
      "This guide maps the concepts the customer console exposes as shipped on December 20, 2026. Anything under assisted onboarding is arranged with a human — write to hello@solve-lang.com.",
      "Seats differ in shape: Mergify bills active contributors automatically; SolveLang seats are explicit — manual (buy seats, then invite; a seat activates on acceptance) or automatic (a seat is added and billed on first use through your GitHub access). Choose the mode during setup.",
      "Prices, for the same sitting: Mergify Max is $21/seat/mo (free up to 5 users; mergify.com/pricing, read December 20, 2026); SolveLang is Indie $19, Regular $20, Plus $50 per developer/mo.",
    ],
    links: [
      { href: "/learn/set-up-merge-governance/", label: "Set up Merge Governance" },
      { href: "/vs/mergify/", label: "SolveLang vs Mergify, side by side" },
      { href: "/merge-queue-alternatives/", label: "Merge queue alternatives — the full comparison" },
      { href: "/learn/merge-governance-troubleshooting/", label: "Troubleshooting" },
      { href: "/pricing/", label: "Merge Governance pricing" },
      { href: "/account/live-center/", label: "Open the Live Center" },
      { href: "/learn/", label: "All learn guides" },
    ],
  },
  {
    slug: "how-much-of-a-github-actions-bill-is-round-up",
    question: "How much of a GitHub Actions bill is round-up?",
    title: "How much of a GitHub Actions bill is round-up? The measured answer",
    summary:
      "Measured, not estimated: across 3,143 GitHub-hosted jobs in 28 public repositories, 9.5% of billed minutes were pure round-up — and the median repository lost 21.2% of its billed minutes to rounding. The full table, the method, and the limits are on this page.",
    updated: UPDATED,
    author: AUTHOR,
    intro: [
      "In one paragraph: GitHub bills every GitHub-hosted job by rounding its duration up to the next whole minute. On December 20, 2026, we measured what that rule costs by pulling the most recent completed workflow runs from 30 well-known public repositories through the GitHub API and re-pricing 3,143 eligible jobs at their real seconds versus their rounded-up billed minutes. Pooled across the 28 repositories with eligible data, 1,747 of 18,333 billed minutes — 9.5% — were round-up: time no job ever ran. The median repository lost 21.2% of its billed minutes to rounding.",
      "This page is the dataset behind that headline: the full per-repository table, the exact method, and the limits of what a one-day snapshot can claim. The short version, with the story, is on the blog; this page is the evidence.",
    ],
    sections: [
      {
        heading: "The headline numbers",
        body: [
          "Two views of the same table, printed together because they answer different questions. Pooled asks: of all minutes billed across the sample, how many bought nothing? Median asks: what does the typical repository's bill look like? Long jobs dominate the pooled minutes and barely round; short jobs dominate the typical repository's job count and round heavily.",
        ],
        table: {
          caption: "The sample in aggregate — December 20, 2026",
          columns: ["Measure", "Value"],
          rows: [
            ["Repositories attempted", "30"],
            ["Repositories with eligible data", "28"],
            ["Completed runs sampled", "887"],
            ["Eligible GitHub-hosted jobs measured", "3,143"],
            ["Actual minutes (measured execution)", "16,586"],
            ["Billed minutes (per-minute round-up rule)", "18,333"],
            ["Round-up minutes", "1,747"],
            ["Pooled waste share", "9.5% of billed minutes"],
            ["Median repository waste share", "21.2% (mean 25.8%, range 1.2%–85.3%)"],
            ["Median waste share, repositories with 50+ jobs (14 of them)", "11.4%"],
            ["Cancelled runs", "11 of 887 (1.2%)"],
          ],
          note: "Every figure is computed from the per-repository table below by the method on this page. Two attempted repositories produced no eligible jobs and are excluded from the waste figures — elastic/elasticsearch (all 30 sampled runs concluded skipped) and tailwindlabs/tailwindcss (the jobs endpoint returned no jobs for its sampled runs).",
        },
      },
      {
        heading: "The full table — every repository we measured",
        body: [
          "Sorted by eligible jobs, descending, because the job count is the weight of the measurement: facebook/react's 33.9% rests on 1,230 jobs; nodejs/node's 85.3% rests on 15 very short ones. Read the share and the count together.",
        ],
        table: {
          caption: "Round-up waste per repository — most recent completed runs, December 20, 2026",
          columns: ["Repository", "Eligible jobs", "Billed min", "Waste share"],
          rows: [
            ["facebook/react", "1,230", "2,013", "33.9%"],
            ["python/cpython", "209", "2,043", "5.8%"],
            ["babel/babel", "189", "479", "21.0%"],
            ["microsoft/TypeScript", "176", "2,262", "4.2%"],
            ["WordPress/gutenberg", "163", "818", "10.9%"],
            ["rust-lang/rust", "158", "6,155", "1.2%"],
            ["sveltejs/svelte", "145", "319", "21.4%"],
            ["electron/electron", "86", "867", "6.2%"],
            ["vercel/next.js", "84", "403", "12.6%"],
            ["prometheus/prometheus", "84", "628", "9.0%"],
            ["withastro/astro", "79", "497", "9.2%"],
            ["microsoft/vscode", "69", "317", "11.9%"],
            ["freeCodeCamp/freeCodeCamp", "61", "317", "12.1%"],
            ["vitejs/vite", "61", "138", "30.9%"],
            ["apache/spark", "44", "67", "39.4%"],
            ["tensorflow/tensorflow", "42", "414", "4.1%"],
            ["django/django", "30", "49", "36.2%"],
            ["golang/go", "30", "35", "36.7%"],
            ["kubernetes/kubernetes", "30", "53", "24.9%"],
            ["rails/rails", "30", "99", "20.8%"],
            ["vuejs/core", "26", "32", "34.1%"],
            ["denoland/deno", "20", "187", "5.5%"],
            ["pytorch/pytorch", "19", "38", "28.3%"],
            ["ansible/ansible", "17", "41", "22.2%"],
            ["angular/angular", "17", "17", "74.2%"],
            ["flutter/flutter", "16", "16", "55.2%"],
            ["nodejs/node", "15", "15", "85.3%"],
            ["grafana/grafana", "13", "14", "64.5%"],
          ],
          note: "ansible/ansible returned only 17 completed runs in the window; all other rows sample 30. Cancelled-run shares were 0.0% for every repository above except python/cpython, denoland/deno and withastro/astro (3.3% each) and grafana/grafana (26.7% — 8 of its 30 sampled runs).",
        },
      },
      {
        heading: "The method, in full",
        body: [
          "Nothing here is modelled beyond GitHub's own billing rule. The steps below are the whole computation; anyone with API access can reproduce every number.",
        ],
        steps: [
          "Sample: for each repository, take the most recent completed workflow runs from the GitHub REST API (list workflow runs, status = completed), up to 30 per repository.",
          "Jobs: for each sampled run that did not conclude cancelled, list all of its jobs (all pages).",
          "Eligibility: keep a job only if its conclusion is success or failure, both started_at and completed_at are present, and its runner labels do not include self-hosted — self-hosted runners are not billed per-minute by GitHub.",
          "Duration: completed_at minus started_at, in seconds. This is execution time and excludes queue wait, which GitHub does not bill either.",
          "Billing rule: billed minutes per job = the duration rounded up to the next whole minute (any positive duration bills at least one minute) — GitHub's documented per-minute rule. Waste per job = billed minus actual; waste share = waste divided by billed.",
          "Cancellation: counted at run level — sampled runs concluding cancelled, divided by all sampled completed runs. Jobs inside cancelled runs are excluded from the duration math because their timestamps are partial.",
        ],
      },
      {
        heading: "Why the pooled and median figures differ",
        body: [
          "Round-up waste is a property of job length, not of project quality. rust-lang/rust loses 1.2% because its sampled jobs run for tens of minutes — the partial minute at the end is a rounding error on a long job. The samples at the other end average seconds per job: at 9 seconds a job, almost the entire billed minute is round-up. Most repositories run a mix, but the mix in a fresh-runs snapshot leans short — housekeeping, labelling and dependency workflows complete far more often than the main build does — which is why the median repository (21.2%) sits so far above the pooled figure (9.5%), and why the 14 repositories with at least 50 measured jobs land between them at a median of 11.4%.",
          "The practical reading: your own waste share is set by your job-length distribution, and nothing else. If your jobs average minutes, per-minute billing costs you a few percent. If they average seconds — many small checks, linters, and gates — a fifth or more of the bill is a plausible, measured outcome, and it grows with every job you add.",
        ],
      },
      {
        heading: "Measure your own",
        body: [
          "The free CI Bill Check prices your real runs both ways — type the minutes from your own GitHub bill for an estimate on the rate card, or name a public repository and have its 10 most recent real runs priced under both meters. The runner-cost calculator takes your monthly minutes and your job-length distribution and shows the rounded cost next to per-second metering, with its method published on the page. SolveLang's own metering is the comparison point throughout: per second, 10-second minimum per job, packs of 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400.",
        ],
      },
    ],
    limits: [
      "This is a snapshot, not a census: each repository's most recent completed runs on one day (December 20, 2026). In several repositories the freshest completed runs are short automation workflows rather than the main build, so per-repository samples differ in character — the job counts are published so the weight of each row is visible.",
      "These are public repositories, where GitHub-hosted Actions is free. Billed minutes are the minutes the same usage would be billed under GitHub's per-minute rule — the rule that applies to private repositories and paid plans. No invoice was measured; the rule was applied to measured durations.",
      "Waste share is a share of minutes, so no per-OS price multiplier is applied: a multiplier scales billed and actual minutes identically and the percentages hold for Linux, Windows and macOS alike. Dollar figures would need each job's runner type, which this dataset does not publish.",
      "Cancellation is measured at run level only. A cancelled run's replacement re-spends minutes, but this dataset does not estimate that second spend — it reports the rate (1.2% of sampled runs) and nothing more.",
    ],
    links: [
      { href: "/ci-bill-check/", label: "CI Bill Check — measure your own runs" },
      { href: "/runner-cost-calculator/", label: "Runner Cost Calculator — price your job-length distribution" },
      { href: "/blog/github-actions-round-up-waste/", label: "The story behind this dataset (blog)" },
      { href: "/learn/reduce-github-actions-costs/", label: "How to reduce GitHub Actions costs" },
    ],
  },
  {
    slug: "how-to-review-ai-generated-code",
    question: "How do you review AI-generated code?",
    title: "How to review AI-generated code",
    summary:
      "Review AI-written code by verifying its claims against evidence, not by reading it for style: list what the pull request claims, demand test evidence that would fail if the claim were false, grep every new identifier, keep the diff small, and gate the merge on checks run against the exact tree that lands. That discipline is what AI code verification means in practice.",
    updated: "December 21, 2026",
    author: AUTHOR,
    intro: [
      "AI-generated code fails differently from human code, so it needs a different review. A human author's mistakes usually look like mistakes — a rough edge, a TODO, a half-finished branch. A model's mistakes arrive finished: fluent, idiomatic, commented, and confidently wrong in specific places. The import that does not exist in the version you pin. The test that asserts the buggy behavior, so the suite stays green. The pull request description that claims a fix the diff never makes. Reading that code for style tells you almost nothing, because style is the one thing the model is reliably good at.",
      "The method that works is claim-by-claim verification. Treat the pull request as a set of claims — in its description, its commit messages, its comments, and the code itself — and settle each claim against evidence you can point to: the diff, a grep, a test run on the exact tree that will land. Anything you cannot settle gets named as unverified, in writing, before the merge — not waved through because the code looks right.",
    ],
    sections: [
      {
        heading: "Start from the claims, not the diff",
        body: [
          "Before reading code, write down what the pull request claims: the bug it fixes, the behavior it adds, the refactor it says is behavior-preserving, the performance it promises. Then check each claim against the evidence that would settle it. A claim with no settling evidence in the pull request is not yet reviewed — it is a request for evidence, and asking for it is the review.",
        ],
        table: {
          caption: "Common AI pull request claims and the evidence that settles each",
          columns: ["Claim", "Evidence that settles it", "What fools a style read"],
          rows: [
            [
              "“Fixes the crash in X”",
              "A test that fails on the old code and passes on the new code, run in CI on the pull request head",
              "A plausible-looking guard clause near the crash site",
            ],
            [
              "“No behavior change” (refactor)",
              "The existing suite green on the combined tree, plus a diff with no changed conditionals, defaults, or error paths",
              "Renamed variables and tidier structure",
            ],
            [
              "“Uses the library's batch API”",
              "The symbol exists in the version your lockfile pins — grep the installed package, not the model's memory of it",
              "A real-sounding method name with confident parameters",
            ],
            [
              "“Faster / fewer queries”",
              "A measurement: the same workload timed before and after, or a query count from a test",
              "A comment explaining why it should be faster",
            ],
            [
              "“Handles the empty / error case”",
              "A test that feeds the empty or failing input and asserts the outcome",
              "A try/catch that swallows the error silently",
            ],
          ],
          note: "The pattern: every claim has a cheap, decisive check. If the check is missing, the claim is unverified no matter how good the code reads.",
        },
      },
      {
        heading: "Demand test evidence, not test presence",
        body: [
          "AI authors write tests eagerly, and the tests are the easiest place to be fooled. A model that misunderstood the requirement will write a test that encodes the misunderstanding, and the suite passes while the bug ships. Three checks separate evidence from decoration. First: does the new test fail on the code before the change? Run it against the base branch — a regression test that passes on the buggy code proves nothing. Second: does the test assert an outcome, or does it assert that the implementation was called the way the implementation calls itself? Mock-heavy tests that mirror the code break when the code changes and pass when the behavior is wrong. Third: was the suite actually run, on this head, in CI you can see — not “tests pass” in the description.",
          "A quick spot-check that catches a surprising amount: break the fix on purpose — revert the one line that matters — and confirm a test goes red. If nothing goes red, the pull request has no evidence, whatever its coverage number says.",
        ],
      },
      {
        heading: "Hunt the unverified: grep every new identifier",
        body: [
          "Models invent names with total confidence: functions, config keys, environment variables, CLI flags, API fields. The countermeasure is mechanical. For every new identifier the diff introduces — every import, every called function that is not defined in the diff, every config key read — grep the codebase and the pinned dependency for its definition. If the only occurrences are the ones this pull request added, the name was invented and the code path that uses it has never run.",
          "Grade what you find, out loud, in the review: verified (evidence settles it), failed (evidence contradicts it), or unverified (nothing you ran could settle it). The third grade is the one that matters. Human review tends to collapse unverified into verified by vibes; naming it keeps the merge decision honest — you may still merge, but you merge knowing exactly which claims nobody checked.",
        ],
      },
      {
        heading: "Keep the diff reviewable",
        body: [
          "Generation is cheap; review attention is not. An AI author can produce a 2,000-line pull request in minutes, and no reviewer verifies 2,000 lines claim by claim — they skim, and the skim is where the invented API survives. The fix is structural, and it has to happen before review, not during it: one concern per pull request, refactors separated from behavior changes, generated files and formatting churn in their own commits or their own pull requests. If a pull request is too big to verify, sending it back to be split is not bureaucracy — it is the review working as intended.",
        ],
        steps: [
          "Split by concern: the fix, the refactor, and the new feature land as separate pull requests, each with its own claims and its own evidence.",
          "Require the description to list the claims and where each is proven — test name, CI run, or measurement — so the reviewer checks evidence instead of hunting for it.",
          "Cap what one approval covers: if you only verified part of the diff, say which part, and let the rest wait for its own pass.",
        ],
      },
      {
        heading: "Gate the merge on the tree that actually lands",
        body: [
          "Verification done on the author's branch expires the moment the base branch moves. Two pull requests can each be verified against yesterday's main and still break each other when they land together. That is why the last step of the method is a gate, not a habit: required checks in branch protection, run against the combined tree that will actually land — the job a merge queue exists to do. The queue guide linked below explains the mechanics; the review point is simpler. Evidence gathered on any other tree is evidence about code you are not shipping.",
          "Gating costs CI minutes, and verification runs add more. That cost is worth pricing honestly rather than discovering on the bill: the cost-per-minute guide and the runner-cost calculator linked below show what a check actually costs under per-minute rounding versus per-second metering.",
        ],
      },
      {
        heading: "Where a tool fits: AI code verification",
        body: [
          "Everything above is doable by hand, and for a small team reviewing its own AI output, by hand is where to start. A tool earns its place when the volume of AI pull requests outgrows the reviewers — the checking that is mechanical (build the combined tree, run the repository's own checks, grade each finding against the executed evidence) is exactly the part that should not depend on a human remembering to do it at 6 p.m. on a Friday.",
          "SolveLang Verification is one implementation of that idea, and its published numbers are stated the way this guide recommends: the public backtest graded 13 real pull requests, reported 19.7% of findings as unverified rather than rounding them up to passes, and recorded 0 false “verified” labels. Findings are graded verified, failed, or unverified against the run evidence, with a check run and a receipt comment posted on the pull request; it is report-only by default, so it informs the merge decision instead of making it. Prices, re-read on the pricing page on December 21, 2026: public repositories are free, a one-time pilot is $900 for up to 200 pull request checks, and monthly tiers are Starter $100, Team $200, and Scale $400.",
        ],
      },
    ],
    limits: [
      "This method verifies claims against evidence; it does not replace domain review. Whether the feature should exist, whether the design fits the system, and whether the requirement itself was right are judgments no test run settles.",
      "Some claims cannot be settled by execution at all — a race that needs production load, a migration's effect on data you do not have in CI. The honest output for those is “unverified”, with the reason, not a green check. SolveLang's own published unverified share is 19.7%; expect a similar residue in careful manual review.",
      "The backtest behind the tool numbers is small — 13 real pull requests — and published so its weight is visible. Treat it as a worked example of graded reporting, not as a guarantee about your repository.",
      "Prices quoted here were re-read on the live pricing page on December 21, 2026; the pricing page is the authority if they ever differ.",
    ],
    links: [
      { href: "/ai-code-verification/", label: "AI code verification — how the grading works, with the published proof" },
      { href: "/pricing/", label: "Pricing — every published price on one page" },
      { href: "/learn/what-is-a-merge-queue/", label: "What is a merge queue? — gating on the combined tree" },
      { href: "/blog/github-actions-cost-per-minute/", label: "What a GitHub Actions minute really costs (blog)" },
      { href: "/runner-cost-calculator/", label: "Runner Cost Calculator — price your check runs" },
      { href: "/blog/how-to-review-ai-generated-code/", label: "How do I review AI-generated code before merging? (blog)" },
    ],
  },
  {
    slug: "solvelang-mcp-server",
    question: "How do I connect the SolveLang MCP server to Claude Code?",
    title: "SolveLang MCP server: connect Claude Code and other MCP clients",
    summary:
      "Connect the SolveLang MCP server two ways: locally over stdio with npx --yes @solvelang/mcp-server@0.5.0 for the full read-only workspace tool set in Claude Code, Codex, or any MCP client, or through the hosted https://mcp.solve-lang.com/mcp endpoint for clients that cannot run a local process. Both lanes are read-only analysis — no workflow execution, no repository mutation.",
    updated: "December 21, 2026",
    author: AUTHOR,
    intro: [
      "The SolveLang MCP server gives an AI coding client deterministic, read-only analysis tools: workflow structure checks, preflight reports, and Solve Graph exploration over your workspace. It is built for analysis and explanation, not for executing workflows or mutating a repository — installing it does not authorize repository writes, production execution, credential access, or billing changes.",
      "There are two ways to connect, and choosing between them is the only real decision. Run the published package locally over stdio when your client works in a real repository — that is the full tool set, bounded to the workspace you point it at, with no token and no SolveLang account needed. Use the hosted HTTPS endpoint when the client cannot run a local process — cloud agents and server-side connectors — accepting that it analyzes only the JSON you send in each request and never reads a server-side workspace.",
    ],
    sections: [
      {
        heading: "Local package or hosted endpoint?",
        body: [
          "The local package is the right default for Claude Code, Codex, and other coding agents on your machine. The hosted endpoint exists for the clients that cannot spawn a local stdio process. The differences that matter:",
        ],
        table: {
          caption: "The two SolveLang MCP connections compared",
          columns: ["", "Local stdio package", "Hosted endpoint"],
          rows: [
            ["Command / URL", "`npx --yes @solvelang/mcp-server@0.5.0`", "`https://mcp.solve-lang.com/mcp` (Streamable HTTP)"],
            ["Tool set", "The full workspace tool set — 32 read-only tools in the published package", "10 public read-only tools over caller-supplied JSON"],
            ["Workspace access", "Reads only the workspace root you configure", "None — analyzes the JSON sent in each request"],
            ["Account / token", "No token, no SolveLang account", "Anonymous tier needs neither; the authenticated lane takes your account bearer token"],
            ["Rate limit", "Your machine, your pace", "Anonymous 15 requests/min per address; authenticated 60 requests/min"],
            ["Best for", "Claude Code, Codex, and coding agents in a real repository", "Cloud agents, server-side connectors, ChatGPT-style clients"],
          ],
          note: "Both lanes are read-only. Neither executes workflows, writes to a repository, or touches credentials.",
        },
      },
      {
        heading: "Connect Claude Code (local package)",
        body: [
          "Prerequisite: Node.js 20 or newer. The published line is version 0.5.0 on npm; pin it, so an upgrade is a deliberate change rather than a surprise. Register the server with Claude Code, pointing it at the workspace it may read:",
        ],
        code: [
          {
            intro: "Manual registration (works everywhere):",
            code: [
              "claude mcp add --transport stdio \\",
              "  --env SOLVELANG_WORKSPACE_ROOT=/absolute/path/to/workspace \\",
              "  solvelang -- npx --yes @solvelang/mcp-server@0.5.0",
            ],
            outro: "Replace the workspace path with the absolute path of the repository you want analyzed. Workspace-path tools stay bounded to that root.",
          },
          {
            intro: "Or install the maintained plugin, which carries the same MCP configuration plus the workflow-review skill:",
            code: [
              "/plugin marketplace add saiidz/solvelang",
              "/plugin install solvelang@solvelang",
            ],
            outro: "Reload plugins or start a new Claude Code session after installing, so the new surfaces load cleanly.",
          },
        ],
        steps: [
          "Install Node.js 20 or newer if `node --version` says otherwise.",
          "Run the registration command above (or install the plugin).",
          "Start a fresh Claude Code session in the workspace.",
          "Ask the client to call `solvelang_capabilities` — it reports the tools the installed package actually exposes, which is the list to trust over any documentation, including this page.",
        ],
      },
      {
        heading: "Connect Codex and other MCP clients",
        body: [
          "Any client that speaks MCP over stdio can run the same package. For Codex, the manual configuration is TOML:",
        ],
        code: [
          {
            code: [
              "[mcp_servers.solvelang]",
              "command = \"npx\"",
              "args = [\"--yes\", \"@solvelang/mcp-server@0.5.0\"]",
              "",
              "[mcp_servers.solvelang.env]",
              "SOLVELANG_WORKSPACE_ROOT = \"/absolute/path/to/workspace\"",
            ],
            outro: "Restart the client, then call `solvelang_capabilities` to inspect the exposed tools. Other stdio clients take the same three facts — command `npx`, the pinned package as its argument, and the workspace-root environment variable — in whatever config shape they use.",
          },
        ],
      },
      {
        heading: "Connect through the hosted endpoint",
        body: [
          "Point a server-side connector at `https://mcp.solve-lang.com/mcp`. It has two lanes on the same endpoint. The anonymous lane needs no token and no account: it covers only the 10 public remote tools over caller-supplied JSON, throttled at 15 requests per minute per address. The authenticated lane takes your SolveLang account bearer token in an `Authorization: Bearer` header, raises the limit to 60 requests per minute, and unlocks the account and workspace surfaces — which refuse credential-free and invalid-token requests with 401.",
          "There is no OAuth flow on this endpoint, so OAuth login commands do not apply and will fail with a protected-resource-metadata error; that error is expected, and the bearer setup is the way in. Tokens are generated in your own account under API keys, in the MCP tokens section, and can be revoked from the same page.",
        ],
      },
      {
        heading: "What the tools answer",
        body: [
          "The tool set is analysis, stated plainly. Workflow tools inspect raw n8n workflow JSON for deterministic structural findings and produce Markdown or JSON preflight reports from the same bounded in-memory analysis — without executing the workflow. Solve Graph tools find nodes, search, traverse dependencies and dependents, compute change impact, and find bounded shortest paths. A capabilities tool reports the active limits and the operations that are intentionally unavailable, so the client can see the boundary instead of guessing at it.",
          "A good first prompt, once connected: “Use the SolveLang MCP tools to review this workflow. Report critical and high findings first. Do not claim runtime execution, credential verification, repository mutation, or production deployment.” That last sentence matters — the tools produce structural evidence, and the honest report says exactly that and no more. The same evidence discipline is what the AI-generated-code review guide below applies to pull requests generally.",
        ],
      },
    ],
    limits: [
      "Read-only by design: the server analyzes and explains. It does not execute workflows, mutate repositories, verify credentials, or deploy anything, and a finding from it is structural evidence — not proof about runtime behavior.",
      "The hosted endpoint never reads a server-side workspace; it analyzes only the JSON in each request, and its anonymous lane is limited to the 10 public tools at 15 requests/min per address (60/min authenticated).",
      "The published package is v0.5.0 and distributes that tagged release. Newer work on the repository's main branch reaches you only through a separately published release — do not assume a tool exists in your install because it exists in the source. `solvelang_capabilities` on your own install is the authority.",
      "Facts on this page — the pinned command, the endpoint, the tool counts, and the rate limits — were re-read on the live MCP setup and documentation pages on December 21, 2026; those pages are the authority if they ever differ.",
    ],
    links: [
      { href: "/docs/mcp-server-local-setup/", label: "Documentation — local MCP server setup in full" },
      { href: "/docs/remote-mcp-endpoint/", label: "Documentation — the remote MCP endpoint" },
      { href: "/learn/how-to-review-ai-generated-code/", label: "How to review AI-generated code — the evidence discipline behind the tools" },
      { href: "/ai-code-verification/", label: "AI code verification — how the grading works, with the published proof" },
      { href: "/pricing/", label: "Pricing — every published price on one page" },
      { href: "/blog/github-actions-cost-per-minute/", label: "What a GitHub Actions minute really costs (blog)" },
    ],
  },
];

export function learnBySlug(slug: string): LearnEntry {
  const entry = learnGuides.find((guide) => guide.slug === slug);
  if (!entry) throw new Error(`Unknown learn slug: ${slug}`);
  return entry;
}
