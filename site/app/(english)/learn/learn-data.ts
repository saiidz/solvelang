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
];

export function learnBySlug(slug: string): LearnEntry {
  const entry = learnGuides.find((guide) => guide.slug === slug);
  if (!entry) throw new Error(`Unknown learn slug: ${slug}`);
  return entry;
}
