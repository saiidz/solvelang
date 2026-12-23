export type BlogSection = {
  heading: string;
  paragraphs: string[];
};

export type BlogFaq = {
  question: string;
  answer: string;
};

export type BlogCta = {
  eyebrow: string;
  heading: string;
  body: string;
  linkLabel: string;
  href: string;
};

export type BlogLadder = BlogSection & {
  linkLabel: string;
  href: string;
};

export type BlogPost = {
  slug: string;
  title: string;
  question: string;
  description: string;
  category: string;
  datePublished: string;
  dateModified: string;
  intro: string[];
  sections: BlogSection[];
  // Optional offer ladder rendered between the sections and the CTA
  // (measurement-first: the figures are the published shelf, never a
  // savings promise — see the flaky-test post).
  ladder?: BlogLadder;
  // Optional related-reading links rendered between the ladder
  // and the CTA (internal linking between posts and money pages).
  related?: { label: string; href: string }[];
  faq: BlogFaq[];
  cta: BlogCta;
  sources: { label: string; url: string }[];
};

export const blogPosts: BlogPost[] = [
  {
    slug: "why-tests-pass-locally-but-fail-in-ci",
    title: "Why do my tests pass locally but fail in CI?",
    question: "Why do my tests pass locally but fail in CI?",
    description:
      "The short answer: your laptop and the CI runner are different computers in almost every way that matters — CPU, memory, caches, environment, and timing. Here is how to find which difference is failing your build.",
    category: "CI",
    datePublished: "2026-12-04",
    dateModified: "2026-12-05",
    intro: [
      "Your laptop is warm: dependencies installed months ago, caches full, 32 GB of RAM, a filesystem that remembers everything. A private-repository GitHub Actions runner is close to the opposite — the standard Linux runner has 2 vCPU and about 8 GB of memory, starts from a clean image, and was born roughly ninety seconds before your job started. A test suite that passes on the first machine and fails on the second is not haunted. It is telling you which hidden assumption your tests were making.",
    ],
    sections: [
      {
        heading: "The usual differences, in the order they usually bite",
        paragraphs: [
          "Resources come first. Tests that run in parallel on your machine can exhaust memory or CPU on a 2-vCPU runner, and the failure often appears in an unrelated test that happened to be running when the pressure peaked. Timeouts tuned on a fast laptop fail on a loaded shared runner for the same reason.",
          "Environment comes second. Environment variables you exported once and forgot, a .env file that is not committed, a database seeded on your machine but empty in CI, a different Node, Python, or JDK patch version, a different timezone or locale — each one produces failures that look random until you diff the two environments side by side.",
          "State and ordering come third. Tests that pass in one order and fail in another are sharing state: a file, a table, a global, a port. Locally you run them in the order that works; CI sharding or a different runner changes the order and the sharing shows up.",
          "The filesystem is a quiet fourth. Linux CI is case-sensitive and your Mac or Windows checkout may not be, so an import that resolves locally fails remotely. Line endings, file permissions, and paths built with backslashes fail the same way.",
        ],
      },
      {
        heading: "How to find which one it is",
        paragraphs: [
          "Read the first failure, not the loudest one. In a resource or ordering failure, later failures are usually debris. Then reproduce in a clean environment locally: a fresh clone, a container, or CI's own debug logging — if it passes in a clean local environment too, the difference is the runner's size or timing, not the code.",
          "The most useful single habit: when a test fails in CI and passes locally, write down the difference that caused it before you fix it. Teams that keep that list discover their failures cluster into two or three causes, and those causes are fixable once — in the test setup, not in a hundred individual tests.",
        ],
      },
    ],
    faq: [
      {
        question: "Should I just re-run the CI job when this happens?",
        answer:
          "A re-run tells you one thing: whether the failure repeats. If it goes green with no code change, you are looking at flakiness or resource pressure, not a code bug — and the re-run has hidden the evidence. Capture the failing logs first, then re-run.",
      },
      {
        question: "Why does it fail only sometimes in CI?",
        answer:
          "Intermittent CI-only failures usually mean timing, shared state, or runner load: the test depends on something that is usually fast enough or usually free. The fix is to remove the dependency — wait on a condition instead of a sleep, isolate the state — not to raise the timeout until it stops complaining.",
      },
    ],
    cta: {
      eyebrow: "SolveLang Verification",
      heading: "Get the failure found, not guessed at",
      body: "Verification runs your repository's own checks against the tree as it will actually land and grades every finding verified, failed, or unverified — so a CI-only failure comes back with evidence, not opinions. Free for public repositories; the private-repo pilot is $900 one-time for up to 200 PR checks.",
      linkLabel: "Start with the Verification pilot",
      href: "/verification/pilot/",
    },
    sources: [
      {
        label: "GitHub Docs — GitHub-hosted runners reference (runner sizes and images)",
        url: "https://docs.github.com/en/actions/reference/runners/github-hosted-runners",
      },
    ],
  },
  {
    slug: "what-is-a-flaky-test",
    title: "What is a flaky test — and what it costs you",
    question: "What is a flaky test, and how do I tell if a failure is flaky?",
    description:
      "A flaky test is one that passes and fails on the same code with no change in between. The definition that matters, how to spot one in GitHub Actions, and why the flip rate is the number to watch.",
    category: "Testing",
    datePublished: "2026-12-04",
    dateModified: "2026-12-21",
    intro: [
      "A flaky test is a test that produces different results on the same code: it fails, you re-run it with no change, and it passes. That is the whole definition, and it is stricter than it sounds — a test that fails because the code is broken is not flaky, and a test that fails because the environment changed is telling you something different. The flaky one fails because of something inside the test's own timing, ordering, or shared state.",
    ],
    sections: [
      {
        heading: "How much flakiness is normal?",
        paragraphs: [
          "More than most teams expect. Google has reported that around 16% of its tests show some level of flakiness, and that roughly 84% of transitions from pass to fail involve a flaky test — figures from Google's own testing blog that are widely quoted because Google's test volume makes them hard to dismiss. At that scale, flakiness is not a discipline problem. It is a property of large test suites that has to be measured and managed.",
          "The measurement that matters is the flip rate: how often a test changes result across runs on unchanged code. A flip rate above about 2% is a strong flakiness signal — the test is spending real CI time and real developer trust. Below that, a test may still be flaky, but the cost of hunting it usually exceeds the cost of living with it.",
        ],
      },
      {
        heading: "How to tell if a failure is flaky",
        paragraphs: [
          "The test is simple: re-run the exact same commit. If it passes with no code change, the failure was flaky by definition. GitHub Actions makes this visible — a job that succeeds on a later attempt shows run_attempt greater than 1, and a pattern of second-attempt greens across your history is a map of your flaky tests.",
          "What not to do is treat 'probably flaky' as a diagnosis. A failure that repeats on the same commit is a real failure even if the test is also flaky sometimes. Flaky is a conclusion you reach from a green re-run on identical code, not a guess you make to keep the day moving.",
        ],
      },
    ],
    ladder: {
      heading: "What reruns cost",
      paragraphs: [
        "Every rerun is paid CI time. Multiply the flip rate by the job length and you get the minutes spent re-rolling the dice each week — and on per-minute billing a 20-second rerun costs a whole minute, because the meter rounds up. The rerun is often the cheapest diagnosis there is; it is rarely free.",
        "Measure the share before treating it: the free CI Bill Check prices your real runs from your own bill or repository history under both meters, so rerun time shows up as a number instead of a feeling. If that share is material, per-second metering stops paying whole minutes for reruns — 300 free Standard minutes with no card, valid 30 days, then packs of 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400.",
      ],
      linkLabel: "Price your real runs with the free CI Bill Check",
      href: "/ci-bill-check/?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=flaky-test",
    },
    related: [
      {
        label: "How much does GitHub Actions cost per minute?",
        href: "/blog/github-actions-cost-per-minute/",
      },
      {
        label: "Estimate your own bill with the Runner Cost Calculator",
        href: "/runner-cost-calculator/",
      },
      {
        label: "See SolveLang pricing",
        href: "/pricing/",
      },
    ],
    faq: [
      {
        question: "Is a test that fails only in CI flaky?",
        answer:
          "Not necessarily. A test can fail deterministically in CI and pass deterministically locally because the environments differ — resources, versions, filesystem. That is an environment bug, not flakiness. Flaky means the same environment gives different answers on the same code.",
      },
      {
        question: "Should flaky tests be deleted?",
        answer:
          "Quarantine first, with an expiry date: move the test out of the blocking path, keep it running and reported, and fix or delete it by the deadline. Deleting on sight loses whatever coverage the test was providing; leaving it in the gate teaches the team that red means nothing.",
      },
    ],
    cta: {
      eyebrow: "SolveLang Verification",
      heading: "Every failure, graded: verified, failed, or unverified",
      body: "That grading is the product. SolveLang Verification re-runs your checks on the combined tree and separates real failures from noise, with the unverified ones named instead of waved through. Free for public repositories; private repos start with a $900 pilot covering up to 200 PR checks.",
      linkLabel: "See the Verification pilot",
      href: "/verification/pilot/",
    },
    sources: [
      {
        label: "Google Testing Blog — Flaky Tests at Google and How We Mitigate Them",
        url: "https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html",
      },
    ],
  },
  {
    slug: "github-actions-cost-per-minute",
    title: "How much does GitHub Actions cost per minute?",
    question: "How much does GitHub Actions cost per minute?",
    description:
      "GitHub Actions per-minute rates by operating system — Linux $0.006, Windows $0.010, macOS $0.062 for standard runners — plus larger-runner rates, the included dollar allowances, and why the rounding matters as much as the rate.",
    category: "Costs",
    datePublished: "2026-12-04",
    dateModified: "2026-12-21",
    intro: [
      "For standard GitHub-hosted runners on private repositories, the published per-minute rates are: Linux (2-core) $0.006 per minute, Windows (2-core) $0.010 per minute, and macOS $0.062 per minute. The macOS number is the one to stare at: a macOS minute costs roughly ten Linux minutes, and both draw from the same included allowance.",
    ],
    sections: [
      {
        heading: "The full rate picture",
        paragraphs: [
          "Larger runners cost more per minute and are limited to Team and Enterprise plans: a 4-core Linux runner runs about $0.012 per minute and an 8-core about $0.022. Whether they save money depends on whether your job actually finishes proportionally faster — a job that is I/O-bound pays double to wait at the same speed.",
          "Plans now express included usage as a dollar allowance rather than raw minutes: roughly $12 of compute on Free, $18 on Pro and Team, and $300 on Enterprise, per GitHub's current billing model. Because the allowance is denominated in dollars, the operating-system mix decides how far it goes — the same allowance buys about ten times more Linux time than macOS time.",
          "Two mechanics matter as much as the rates. Billing rounds each job up to the whole minute, so a 20-second job costs a full minute. And minutes are charged while the runner works, including dependency installs and cache misses — the part of the job nobody thinks of as 'the tests'.",
        ],
      },
      {
        heading: "What this means in practice",
        paragraphs: [
          "Most Actions bills are not decided by the test suite. They are decided by how many jobs run, on which operating systems, with how much setup repeated in each. A workflow that fans out to thirty jobs pays thirty setups and thirty round-ups. Cutting the bill usually means fewer, better-cached jobs — and moving anything macOS-shaped that does not strictly need macOS.",
          "It is also the comparison point for alternatives: any runner service, hosted or self-hosted, is competing against $0.006 per Linux minute with per-minute rounding. SolveLang's Runner Minutes, for reference, meter per second with a ten-second minimum at $0.004 per minute on the standard ladder — the rounding difference alone is worth checking against your own job-length distribution before you compare headline rates.",
        ],
      },
    ],
    related: [
      {
        label: "Estimate your own bill with the Runner Cost Calculator",
        href: "/runner-cost-calculator/",
      },
      {
        label: "See SolveLang pricing",
        href: "/pricing/",
      },
    ],
    faq: [
      {
        question: "Are GitHub Actions minutes free for public repositories?",
        answer:
          "Standard GitHub-hosted runners are free for public repositories. Private repositories draw from the plan's included allowance and then bill per minute at the published rates.",
      },
      {
        question: "Why is macOS so much more expensive?",
        answer:
          "GitHub prices macOS runners at roughly ten times the Linux rate — $0.062 against $0.006 per minute. Any workflow that runs macOS jobs out of habit rather than necessity is usually the single largest line on the bill.",
      },
    ],
    cta: {
      eyebrow: "SolveLang Runner Minutes",
      heading: "Pay for seconds, not rounded-up minutes",
      body: "Runner Minutes meter per second with a ten-second minimum at $0.004 per minute — 5,000 minutes for $20, 25,000 for $100, 100,000 for $400 — against GitHub's $0.006 with whole-minute rounding on every job. Start with 300 free Standard minutes (once per GitHub account), or price your own recent runs first with the free CI Bill Check.",
      linkLabel: "Try the free CI Bill Check",
      href: "/ci-bill-check/",
    },
    sources: [
      {
        label: "GitHub Docs — About billing for GitHub Actions (per-minute rates)",
        url: "https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions",
      },
    ],
  },
  {
    slug: "hosted-vs-self-hosted-runners",
    title: "Hosted vs self-hosted runners: which is actually cheaper?",
    question: "Hosted or self-hosted runners — which is actually cheaper?",
    description:
      "The sticker price lies. Hosted runners charge per minute and need no operations; self-hosted runners use your hardware and your time. The break-even is utilisation plus ops time — here is how to compute yours.",
    category: "Runners",
    datePublished: "2026-12-04",
    dateModified: "2026-12-05",
    intro: [
      "Hosted runners have a price you can read: $0.006 per Linux minute, billed per started minute, nothing to maintain. Self-hosted runners have a price you have to build: the hardware or VM, the electricity or cloud bill, the patching, and the hours of whoever gets paged when a runner dies at 2 a.m. Which is cheaper depends almost entirely on two numbers — how busy the runners are, and how much operations time they consume.",
    ],
    sections: [
      {
        heading: "The comparison in numbers",
        paragraphs: [
          "GitHub's published hosted rates (November 2026): Linux $0.006 per minute on the standard 2-core runner, $0.012 on 4-core, $0.022 on 8-core, $0.042 on 16-core; Windows 2-core $0.010; macOS $0.062. At 100,000 minutes a month, the hosted bill alone comes to $600 (2-core), $1,200 (4-core), $2,200 (8-core), or $4,200 (16-core) — and a macOS minute costs roughly ten Linux minutes for the same wall-clock minute.",
          "An independent break-even analysis, priced at the 30 November 2026 list rates with engineering time counted on the self-hosted side, puts the crossover at roughly 83,000 minutes a month. At 45,000 minutes, hosted cost $540 against $789 for the self-hosted fleet — hosted wins. At 150,000 minutes, hosted cost $1,800 against $1,315 — self-hosted wins. At 420,000 minutes, $5,040 against $3,061. Below the crossover you are paying for machines that sit idle; above it you are paying GitHub's margin on every minute.",
          "The third column is managed runners — per-minute pricing with no fleet to patch. Published managed-runner rates cluster between $0.003 and $0.006 per minute for a 2-vCPU runner — $0.003 per minute of overage at the low end, $0.004 in the middle, $0.006 at the top. SolveLang's Runner Minutes are $0.004 per minute, with a metering difference that matters on short jobs: GitHub rounds every job up to the whole minute, while Runner Minutes meter per second with a ten-second minimum. A 20-second job bills as a full minute on GitHub and as 20 seconds here — across thousands of short jobs, the rounding gap can outweigh the rate gap.",
          "Utilisation is what moves the self-hosted column: the same analysis found a self-hosted machine at a 45% duty cycle delivering minutes at about $0.0043 each, against $0.012 for the hosted 4-core. At low utilisation the maths inverts, because the machine bills for every hour it exists while hosted bills only for the minutes jobs actually run.",
        ],
      },
      {
        heading: "The break-even math",
        paragraphs: [
          "A self-hosted runner that sits idle is pure cost; a hosted runner that sits idle does not exist. High, steady utilisation is what makes self-hosting win: if your fleet is busy most of the working day, the per-minute hosted bill for the same work usually exceeds the cost of the machines. Spiky usage — a few heavy hours around merges, quiet the rest of the time — favours hosted, because you rent the peak instead of owning it.",
          "The second term is operations time, and it is the one teams undercount. Self-hosted runners need image updates, disk cleanup, credential rotation, and someone who notices when they silently stop picking up jobs. On public repositories there is also a security term: GitHub itself warns against self-hosted runners on public repos, because a fork pull request can run arbitrary code on your machine.",
        ],
      },
      {
        heading: "The fee that isn't (yet)",
        paragraphs: [
          "One more wrinkle for the spreadsheet: in December 2025 GitHub announced a $0.002-per-minute platform fee for self-hosted runners, scheduled for March 2026 — then postponed it, with no new date announced. Self-hosted is still free of per-minute charges today, but 'free' is a policy that has already moved once, and a cost model built entirely on it should carry that as a stated risk.",
          "There is also a middle option that did not exist a few years ago: managed runner services that run your jobs on their fleet and meter more finely than GitHub does. SolveLang's Runner Minutes are one — per-second metering with a ten-second minimum on hardware you never patch. Whether the middle wins depends on the same two numbers: your utilisation curve and your honest ops hourly rate.",
        ],
      },
    ],
    faq: [
      {
        question: "Are self-hosted runners free?",
        answer:
          "There is no per-minute charge today. GitHub announced a $0.002-per-minute fee in December 2025 and then postponed it without a new date. The runners still cost whatever the machines and the maintenance time cost.",
      },
      {
        question: "When does self-hosting clearly win?",
        answer:
          "When utilisation is high and steady, jobs are long (so per-minute rounding hurts), and someone already owns the machines as part of their job. When any of the three is missing, hosted or managed runners usually win on total cost.",
      },
      {
        question: "How much do managed runner services charge per minute?",
        answer:
          "Published Linux rates cluster between $0.003 and $0.006 per minute: $0.003 per minute of overage at the low end, $0.004 in the middle (SolveLang Runner Minutes sit here), $0.006 at the top — against GitHub's $0.006 for the standard 2-core runner. Metering differs too: GitHub rounds each job up to the whole minute, while SolveLang meters per second with a ten-second minimum.",
      },
    ],
    cta: {
      eyebrow: "SolveLang Runner Minutes",
      heading: "The middle option is a service we sell",
      body: "Runner Minutes run your jobs on our fleet at $0.004 per minute, metered per second with a ten-second minimum — no machines to patch, no idle fleet to feed. Packs run 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400, and every GitHub account starts with 300 free Standard minutes (once per account).",
      linkLabel: "Try Runner Minutes",
      href: "/pricing/",
    },
    sources: [
      {
        label: "GitHub Docs — About self-hosted runners (including the public-repository security warning)",
        url: "https://docs.github.com/en/actions/concepts/runners/about-self-hosted-runners",
      },
      {
        label: "GitHub Docs — About billing for GitHub Actions (per-minute rates)",
        url: "https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions",
      },
      {
        label: "DEV — GitHub Actions self-hosted runners vs hosted minutes: the 83,000-minute break-even",
        url: "https://dev.to/_d9e0e8cf1d78750485f339/github-actions-self-hosted-runners-vs-hosted-minutes-the-83000-minute-break-even-on-digitalocean-9eh",
      },
      {
        label: "Qovery — Skip GitHub Actions minutes: ARC on EKS, managed runners, or Qovery",
        url: "https://www.qovery.com/blog/github-actions-minutes-arc-eks-vs-managed-runners-vs-qovery",
      },
    ],
  },
  {
    slug: "add-mcp-server-to-claude-code",
    title: "How do I add an MCP server to Claude Code?",
    question: "How do I add an MCP server to Claude Code?",
    description:
      "The one command — claude mcp add — plus the three config scopes, how to verify the server connected, how remote HTTP servers and OAuth work, and the safety check to run before adding any server.",
    category: "MCP",
    datePublished: "2026-12-04",
    dateModified: "2026-12-13",
    intro: [
      "One command adds a local MCP server to Claude Code: claude mcp add, the server's name, two dashes, and the command that starts the server. For example, to add a server that runs over npx: claude mcp add my-server -- npx -y my-mcp-server. Everything after the double dash is the command Claude Code will run, exactly as your shell would.",
    ],
    sections: [
      {
        heading: "Scopes: where the config lives",
        paragraphs: [
          "Claude Code has three scopes, and picking the wrong one is the most common reason a server 'disappears'. Local scope (the default) writes to your user config, ~/.claude.json, and applies to you in one project. Project scope writes .mcp.json in the repository root — the file you commit so the whole team gets the same servers, and the one Claude Code asks you to approve before first use. User scope applies to every project on your machine.",
          "Note that Claude Code and Claude Desktop use different configuration files. Desktop reads claude_desktop_config.json and needs a full quit and restart to notice changes; editing that file does nothing for Claude Code, and vice versa. Half of all 'my MCP server isn't showing up' reports are this file mix-up.",
        ],
      },
      {
        heading: "Verify, and remote servers",
        paragraphs: [
          "Verify with claude mcp list from the shell, or /mcp inside a session — both show the configured servers and whether they connected. A server that is listed but not connected usually failed to start: run its command by hand and read the error, which is almost always a PATH or missing-runtime problem.",
          "Remote servers use HTTP instead of a local command: claude mcp add --transport http my-server https://example.com/mcp. If the server needs OAuth, the /mcp panel inside a session walks the sign-in flow. Environment variables for a server go in its config entry — remember they are stored in plain text in the config file, so treat ~/.claude.json and .mcp.json as files that can hold secrets.",
        ],
      },
      {
        heading: "The safety check before you add anything",
        paragraphs: [
          "An MCP server runs with your permissions and its tools become instructions your agent will follow. The OWASP MCP Top 10 lists tool poisoning — malicious or later-changed tool descriptions that steer the agent — as a core risk, and measurements of public remote servers have found a large share accepting connections with no authentication at all. Add servers the way you would install software: from publishers you can identify, pinned where possible, with the smallest scope that works.",
          "SolveLang's own MCP server follows that shape: it is published as @solvelang/mcp-server and listed in the official MCP registry under io.github.saiidz/solvelang, so the listing, the package, and the source all point at the same publisher.",
        ],
      },
    ],
    faq: [
      {
        question: "Why isn't my MCP server showing up?",
        answer:
          "Check the scope first — a server added with local scope only exists in the project where you added it — then the file: Claude Code reads ~/.claude.json and .mcp.json, not the Desktop app's config. Finally, start the server's command by hand; a server that cannot start cannot connect.",
      },
      {
        question: "Do I need to restart Claude Code after adding a server?",
        answer:
          "Servers added with claude mcp add are picked up by new sessions. A running session may need /mcp to reconnect or a restart to see config changes, and project-scope servers ask for approval before their first use.",
      },
    ],
    cta: {
      eyebrow: "SolveLang MCP Server",
      heading: "Add a server you can check",
      body: "SolveLang's MCP server is free: 32 read-only tools for workflow and n8n analysis, repository-graph queries, Solve Context packs, and change verification, published as @solvelang/mcp-server and listed in the official MCP registry under io.github.saiidz/solvelang — the listing, the package, and the source all point at the same publisher. It runs locally over stdio against the workspace you name: no account, no token, no network calls.",
      linkLabel: "Get the SolveLang MCP server",
      href: "/mcp/",
    },
    sources: [
      {
        label: "Claude Code Docs — Connect Claude Code to tools via MCP",
        url: "https://docs.claude.com/en/docs/claude-code/mcp",
      },
      {
        label: "OWASP — MCP Top 10",
        url: "https://owasp.org/www-project-mcp-top-10/",
      },
    ],
  },
  {
    slug: "how-to-review-ai-generated-code",
    title: "How do I review AI-generated code before merging?",
    question: "How do I review AI-generated code before merging?",
    description:
      "AI made writing code fast and reading it the bottleneck — review time is up far more than merge volume. A review method for AI-written changes: run the checks, break the code, verify every dependency exists, and read the files agents skip.",
    category: "Code review",
    datePublished: "2026-12-04",
    dateModified: "2026-12-05",
    intro: [
      "The bottleneck moved. Faros's 2026 engineering data (22,000 developers) found merges per developer up 16.2% with AI assistance, while median time in review rose 441.5%. Teams are not short of code; they are short of verified code. Reviewing an AI-written change with the habits built for human-written changes misses the failure modes that are specific to generated code.",
    ],
    sections: [
      {
        heading: "The failure modes that are actually new",
        paragraphs: [
          "Invented dependencies. A USENIX Security 2025 study of AI package recommendations found that about 19.7% of recommended packages did not exist — 205,474 unique hallucinated package names across the models tested. An attacker who registers one of those names owns everyone who installs it. Every new dependency in an AI-written change gets checked against the real registry, by hand, once.",
          "Plausible insecurity. Veracode's testing of AI-generated code across more than 100 models found a security flaw introduced in 45% of cases. Generated code tends to be idiomatic and readable, which is exactly what makes its flaws easy to skim past — the review has to include the security questions a linter cannot answer: where does input cross a trust boundary, and what proves it is safe?",
          "Tests that freeze the bug. When the same model writes the code and the tests, the tests can encode the same misunderstanding. The counter-move is cheap: break the code on purpose — change a boundary, invert a condition — and watch whether any test notices. A test suite that stays green while the behaviour changes is decoration.",
        ],
      },
      {
        heading: "A working review order",
        paragraphs: [
          "Start with the files agents skim: build scripts, lockfiles, CI workflows, and anything that runs at install time. Then run the repository's own checks against the change as it will land — the combined tree, not the branch in isolation — and treat any finding the checks cannot confirm as unverified rather than fine. Read the diff last, with the run evidence in hand; it is a much shorter read when you know which claims are already proven.",
          "That order is the one SolveLang Verification is built around: run the repo's own checks on the combined tree and grade every finding verified, failed, or unverified. Across its first 13 verified pull requests and 117 findings, 19.7% of findings graded unverified and none graded falsely verified — the unverified bucket is the point. It is the part of the review a human should spend their time on, instead of re-checking what a machine already proved.",
        ],
      },
    ],
    faq: [
      {
        question: "Can I trust AI code that passes all tests?",
        answer:
          "Passing tests prove the code does what the tests check. When the tests were generated with the code, they may check the wrong thing. Break the code deliberately and confirm the tests fail; then the green run means something.",
      },
      {
        question: "What is the one check with the highest return?",
        answer:
          "Verify that every newly introduced dependency actually exists and belongs to the publisher you expect. Hallucinated package names are measurable, common across models, and directly exploitable — and the check takes under a minute per package.",
      },
    ],
    cta: {
      eyebrow: "SolveLang Verification",
      heading: "Let the checks speak first",
      body: "Verification runs your repo's own checks on the combined tree and grades every finding, so your review time goes to the unverified remainder — the part that actually needs a human. Free for public repositories; the private-repo pilot is $900 one-time for up to 200 PR checks.",
      linkLabel: "Start with the Verification pilot",
      href: "/verification/pilot/",
    },
    sources: [
      {
        label: "Veracode — AI-generated code security research",
        url: "https://www.veracode.com/blog/ai-generated-code-security/",
      },
    ],
  },
  {
    slug: "how-does-solvelang-round-minutes",
    title: "How does SolveLang round my minutes?",
    question: "How does SolveLang round my minutes?",
    description:
      "No — SolveLang bills per second with a 10-second minimum per run, so a 47-second job costs 47 seconds, not a rounded-up minute. The prepaid packs, the 2× on-demand rate, and the auto-reload cap, answered straight.",
    category: "Costs",
    datePublished: "2026-12-20",
    dateModified: "2026-12-21",
    intro: [
      "Short answer: no. SolveLang bills per second, with a 10-second minimum per run. A 47-second job costs 47 seconds — not a rounded-up minute. Hosted CI typically bills whole minutes, so a month of short jobs is where the difference compounds: each 40-second run billed as a full minute elsewhere is billed as its real seconds here.",
    ],
    sections: [
      {
        heading: "The packs",
        paragraphs: [
          "Prepaid runner minutes: 5,000 minutes / $20 · 25,000 / $100 · 100,000 / $400 — the same per-second metering applies whichever pack you hold. On-demand usage beyond a pack bills at 2× the pack rate, and an auto-reload cap (set by you) bounds what can ever be charged automatically.",
        ],
      },
    ],
    ladder: {
      heading: "The free check",
      paragraphs: [
        "Not sure what your current CI bill is really made of? SolveLang's free CI bill check works it out from your own numbers — and the free three-PR audit shows the metering on your real pull requests before you pay anything.",
      ],
      linkLabel: "Run the free CI Bill Check",
      href: "/ci-bill-check/",
    },
    related: [
      {
        label: "What is a flaky test — and what it costs you",
        href: "/blog/what-is-a-flaky-test/",
      },
      {
        label: "How much does GitHub Actions cost per minute?",
        href: "/blog/github-actions-cost-per-minute/",
      },
      {
        label: "Estimate your own bill with the Runner Cost Calculator",
        href: "/runner-cost-calculator/",
      },
    ],
  faq: [
      {
        question: "Does SolveLang round up to the full minute?",
        answer:
          "No. Billing is per second with a 10-second minimum per run — a 47-second job costs 47 seconds, not a rounded-up minute.",
      },
      {
        question: "What happens when my pack runs out?",
        answer:
          "On-demand usage beyond a pack bills at 2× the pack rate, and the auto-reload cap you set bounds what can ever be charged automatically.",
      },
    ],
    cta: {
      eyebrow: "SolveLang Runner Minutes",
      heading: "Pay for the seconds you run",
      body: "Prepaid packs of 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400 — metered per second with a 10-second minimum, whichever pack you hold.",
      linkLabel: "See Runner Minutes pricing",
      href: "/pricing/",
    },
    sources: [
      {
        label: "SolveLang pricing — Runner Minutes packs and per-second metering",
        url: "https://www.solve-lang.com/pricing/",
      },
    ],
  },
  {
    slug: "what-should-a-ci-bill-look-like",
    title: "What should a CI bill actually look like?",
    question: "What should a CI bill actually look like?",
    description:
      "Hosted CI bills in whole minutes and bills every retry, cache miss, and queued rerun the same way. The honest test for any CI bill — ours included — is one formula, and a break-even that lands between roughly 14,700 and 157,000 minutes a month.",
    category: "Costs",
    datePublished: "2026-12-20",
    dateModified: "2026-12-21",
    intro: [
      "Short answer: because hosted CI bills in whole minutes and bills every retry, cache miss and queued rerun the same way. The honest way to judge any CI bill — ours included — is one formula: your real consumed seconds, at a published per-second rate, against the same work billed in rounded minutes.",
    ],
    sections: [
      {
        heading: "The break-even formula (check us with it)",
        paragraphs: [
          "Whether self-hosted minutes beat hosted CI depends on your volume: across typical team shapes the break-even lands between roughly 14,700 and 157,000 minutes a month. Below your break-even, hosted convenience wins; above it, per-second prepaid minutes win — often by a wide margin, because the rounding waste grows with every short job. Anyone who quotes you a single magic threshold without your numbers is selling, not calculating.",
        ],
      },
      {
        heading: "What SolveLang publishes, so you can check",
        paragraphs: [
          "Per-second billing, 10-second minimum. Prepaid packs 5,000 / $20 · 25,000 / $100 · 100,000 / $400. On-demand at 2×, auto-reload capped by you, trial of 300 minutes once per GitHub account.",
        ],
      },
    ],
    ladder: {
      heading: "Run the formula on your own usage",
      paragraphs: [
        "The free CI bill check runs the formula on your real usage; the free three-PR audit proves it on your own code.",
      ],
      linkLabel: "Run the free CI Bill Check",
      href: "/ci-bill-check/",
    },
    related: [
      {
        label: "What is a flaky test — and what it costs you",
        href: "/blog/what-is-a-flaky-test/",
      },
      {
        label: "How much does GitHub Actions cost per minute?",
        href: "/blog/github-actions-cost-per-minute/",
      },
      {
        label: "Estimate your own bill with the Runner Cost Calculator",
        href: "/runner-cost-calculator/",
      },
    ],
  faq: [
      {
        question: "At what volume do per-second minutes beat hosted CI?",
        answer:
          "It depends on your team shape: across typical shapes the break-even lands between roughly 14,700 and 157,000 minutes a month. Below your break-even, hosted convenience wins; above it, per-second prepaid minutes win.",
      },
      {
        question: "How can I check my own CI bill?",
        answer:
          "The free CI bill check runs the formula on your real usage, and the free three-PR audit proves it on your own code. SolveLang also offers a trial of 300 minutes once per GitHub account.",
      },
    ],
    cta: {
      eyebrow: "SolveLang Runner Minutes",
      heading: "The published shelf, so you can check",
      body: "Per-second billing with a 10-second minimum: packs of 5,000 minutes for $20, 25,000 for $100, and 100,000 for $400 — on-demand at 2×, an auto-reload cap you set, and 300 trial minutes once per GitHub account.",
      linkLabel: "See the published pricing",
      href: "/pricing/",
    },
    sources: [
      {
        label: "SolveLang pricing — Runner Minutes packs and per-second metering",
        url: "https://www.solve-lang.com/pricing/",
      },
    ],
  },
  {
    slug: "github-actions-round-up-waste",
    title: "How much of a GitHub Actions bill is round-up?",
    question: "How much of a GitHub Actions bill is round-up?",
    description:
      "We measured it: across 3,143 GitHub-hosted jobs in 28 public repositories, 9.5% of billed minutes were pure round-up — and the median repository lost 21.2% of its billed minutes to rounding. The dataset, the method, and how to measure your own bill.",
    category: "Costs",
    datePublished: "2026-12-20",
    dateModified: "2026-12-20",
    intro: [
      "Short answer: more than you would guess. GitHub bills every job by rounding its duration up to the next whole minute, so we measured what that rounding actually costs. On December 20, 2026 we pulled the most recent completed workflow runs from 30 well-known public repositories through the GitHub API, kept the GitHub-hosted jobs that ran to success or failure, and re-priced every job twice: its real seconds, and its rounded-up billed minutes. Across the 28 repositories with eligible data — 3,143 jobs — 1,747 of 18,333 billed minutes, or 9.5%, were round-up: time no job ever ran.",
    ],
    sections: [
      {
        heading: "The median repository loses a fifth of its bill to rounding",
        paragraphs: [
          "The pooled figure (9.5%) and the per-repository figure tell different stories, and both are true. Pool every job together and long jobs dominate: rust-lang/rust ran 6,079 actual minutes in the sample and lost only 1.2% to rounding, because a 40-minute job rounded up to 41 barely notices. Take the median repository instead and the waste share is 21.2% — because the typical sample is dominated by short jobs, and short jobs are where round-up bites. A 20-second job bills a full minute: two-thirds of its price buys nothing.",
          "The extremes make the mechanism plain. facebook/react had the largest sample we measured — 1,230 eligible jobs — and lost 33.9% of its billed minutes (682 of 2,013) to round-up. nodejs/node's small sample averaged about 9 seconds per job and lost 85.3%: nearly every billed minute was rounding. Same rule, opposite ends — the only variable is job length.",
        ],
      },
      {
        heading: "How we measured it (so you can check us)",
        paragraphs: [
          "For each repository we took the most recent completed runs the API returned (up to 30), listed their jobs, and kept a job only if it concluded success or failure, carried both a start and a completion timestamp, and was not labelled self-hosted — self-hosted runners are not billed per-minute, so their rounding is not a GitHub bill item. Job duration is completion minus start, which excludes queue wait; GitHub does not bill queue wait either. Billed minutes per job are the ceiling of duration over 60, exactly GitHub's documented rule. Cancelled runs were excluded from the duration math — their jobs are partial — and counted separately: 11 of the 887 sampled runs (1.2%) concluded cancelled, with grafana/grafana the outlier at 8 of 30.",
          "Two honest caveats. First, these are public repositories, where GitHub-hosted Actions is free: the billed minutes are what the same usage would be billed on a private repository or paid plan, which is where the rule costs money. Second, the sample is a snapshot of one day's freshest runs, and in several repositories those are short automation workflows rather than the main build. That is why the companion Learn page publishes the full table with the job count behind every row — a figure built on 1,230 jobs and one built on 15 are both printed, and you can see which is which.",
        ],
      },
      {
        heading: "What to do with this",
        paragraphs: [
          "Round-up waste scales with job count, not with work done, so the fixes are structural: fewer, longer jobs round less; path filters and draft-skips delete whole jobs; and per-second metering deletes the rounding term entirely — SolveLang bills runner minutes per second with a 10-second minimum, so a 47-second job costs 47 seconds. Before changing anything, measure your own distribution: if your jobs average minutes, your rounding share is small and hosted convenience may be worth it; if they average seconds, you are likely paying a fifth or more of your bill for time nobody used.",
        ],
      },
    ],
    ladder: {
      heading: "Measure your own bill, free",
      paragraphs: [
        "The free CI Bill Check prices your real runs both ways — type the minutes from your own GitHub bill, or name a public repository and have its recent runs priced under both meters. The runner-cost calculator at /runner-cost-calculator/ does the same from your monthly minutes and job-length distribution.",
      ],
      linkLabel: "Run the free CI Bill Check",
      href: "/ci-bill-check/",
    },
    faq: [
      {
        question: "How much of a typical GitHub Actions bill is round-up?",
        answer:
          "In our December 20, 2026 sample of 28 public repositories and 3,143 GitHub-hosted jobs: 9.5% of all billed minutes pooled together, and 21.2% for the median repository. Your figure depends on your job-length distribution — short jobs round up the most.",
      },
      {
        question: "Does round-up apply to self-hosted runners?",
        answer:
          "No. GitHub's per-minute billing applies to GitHub-hosted runners. Jobs labelled self-hosted were excluded from this dataset for exactly that reason — only 2 of the jobs we saw carried the label, both in microsoft/vscode.",
      },
      {
        question: "Why is the pooled figure lower than the median?",
        answer:
          "Because minutes and jobs weight differently. A few repositories run very long jobs, which dominate the pooled minutes and round up barely at all (rust-lang/rust: 1.2%). The median repository's sample is dominated by short jobs, which round up heavily. Both figures are computed from the same published table.",
      },
    ],
    cta: {
      eyebrow: "Free tool",
      heading: "Price your own job-length distribution",
      body: "The runner-cost calculator takes your monthly minutes and how your jobs distribute by length, and shows the GitHub rounded cost next to per-second metering — the method is published on the page, and it runs entirely in your browser.",
      linkLabel: "Open the Runner Cost Calculator",
      href: "/runner-cost-calculator/",
    },
    sources: [
      {
        label: "GitHub Docs — About billing for GitHub Actions (per-minute rounding rule)",
        url: "https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions",
      },
      {
        label: "The full dataset and method — How much of a GitHub Actions bill is round-up? (SolveLang Learn)",
        url: "https://www.solve-lang.com/learn/how-much-of-a-github-actions-bill-is-round-up/",
      },
    ],
  },
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return blogPosts.find((post) => post.slug === slug);
}
