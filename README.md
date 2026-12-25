# SolveLang

<img src="site/public/solvelang-logo.svg" width="360" alt="SolveLang">

[![CI](https://github.com/saiidz/solvelang/actions/workflows/ci.yml/badge.svg)](https://github.com/saiidz/solvelang/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/@solvelang/mcp-server)](https://www.npmjs.com/package/@solvelang/mcp-server) [![saiidz/solvelang MCP server](https://glama.ai/mcp/servers/saiidz/solvelang/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.saiidz/solvelang)

**SolveLang: per-second GitHub Actions runner minutes (5,000/$20) + merge queue/governance that runs on your own runners**

> **A readable, explainable workflow language and local-first analysis toolkit for AI-assisted business and coding workflows.**

## Audit your GitHub Actions bill in one command

GitHub rounds every job **up to the next whole minute**. `ci-check` reads
your recent runs (read-only, only `api.github.com`, nothing sent to
SolveLang) and compares standard 2-core **Linux** jobs under GitHub
per-minute rounding ($0.006/min) vs SolveLang Standard per-second billing
($0.004/min, 10-second minimum). SolveLang runners are Linux-only today,
so Windows and macOS jobs are reported separately at GitHub rates with no
SolveLang comparison. Real run, 2026-12-24, on this repository (using the
Linux-only CLI from PR #2011):

```console
$ node packages/ci-check/index.mjs saiidz/solvelang --days 7
CI cost check — saiidz/solvelang (last 7 days)
  Workflow runs scanned:        291
  Completed Linux jobs:         290
  Linux actual run time:        542.97 min
  Linux GitHub billed time:     682 min  (each job rounded up to a whole minute)
  Linux rounding waste:         20.4% of billed minutes never ran
  GitHub Linux cost:            $4.09  (standard 2-core Linux list rate: $0.006/min)
  SolveLang Standard cost:      $2.17  (per-second at $0.004/min, 10s minimum per job)
  Linux savings:                $1.92 (46.9%)
  Excluded (not estimated): none
  SolveLang includes 300 free Standard minutes on first GitHub connect: https://www.solve-lang.com/pricing/
```

> **Honest status:** `@solvelang/ci-check` is not yet published to npm
> (publish pending; registry verified 404 on 2026-12-24), so
> `npx @solvelang/ci-check` does **not** work yet. Until it does, run the
> identical zero-dependency source from a clone, one line:
>
> ```bash
> git clone --depth 1 https://github.com/saiidz/solvelang /tmp/solvelang && node /tmp/solvelang/packages/ci-check/index.mjs OWNER/REPO
> ```
>
> Or use the free no-signup web version for public repos: [CI Bill Check](https://www.solve-lang.com/ci-bill-check/).
> Estimates use standard 2-core Linux list prices ($0.006/min GitHub vs
> $0.004/min SolveLang per second, 10s min/job); GitHub does not charge
> for standard runners on public repositories, and plan-included minutes
> or discounts are not modelled. Source and math: [`packages/ci-check`](packages/ci-check/).

### Try per-second runners on one PR — one-line drop-in

Connect GitHub once at [solve-lang.com](https://www.solve-lang.com)
(300 free Standard minutes on first connect), open a small PR, then:

```bash
gh pr edit <PR_NUMBER> --repo OWNER/REPO --add-label solvelang
```

That PR's jobs route to fresh single-job SolveLang machines, metered per
second. Remove the label to route back. Permanent form, one line in your
workflow: `runs-on: [self-hosted, solvelang-runners-standard]`.

### MCP tools for your coding agent

Read-only Solve Context tools for Claude Code, Cursor, and Codex —
published on npm, no install:

```bash
npx --yes @solvelang/mcp-server@0.5.0
```

Coding-agent setup skill (bill audit + one-PR test, step by step):
[`plugins/solvelang/skills/solvelang-ci-setup/SKILL.md`](plugins/solvelang/skills/solvelang-ci-setup/SKILL.md).

![SolveLang running in the browser: a two-file workspace executes locally and prints its deterministic output](docs/demo/solvelang-run.gif)

## Current verification — 2026-11-30

MCP v0.5.0 is published on npm and GitHub; main protection is enforced.
Older checkpoints below are historical.

SolveLang is an early-stage language and tooling project for describing business workflows in a form that humans can read, engineers can review, and organizations can audit. The repository also contains local-first audit/graph tooling, Codex/Claude MCP integration, and the separate **Solve Context** context-selection product layer.

It is not another Zapier, no-code builder, or managed automation platform. Its purpose is to make workflow intent explicit: deterministic rules, AI-assisted decisions, tool access, approvals, expected outputs, failure behavior, and reviewable evidence.

## Services

SolveLang is the open-source language and toolchain in this repository. SolveLang the service sells the products below; each one is live today and is labeled as one. The full list also lives on the site: [Services](https://www.solve-lang.com/services/). Problem-by-problem guides live in the [Solutions documentation](https://www.solve-lang.com/solutions/).

### Runner Minutes — live

Prepaid GitHub Actions runner minutes. Buy a pack on the SolveLang site, connect GitHub once (install the app, pick your repositories, accept), and queued jobs in those repositories run automatically on fresh SolveLang-provisioned Linux machines — one machine per job, destroyed when the job ends.

- Metering is per second, measured from each job's own GitHub start and finish timestamps, with a 10-second minimum per job.
- Spot capacity serves first at 1x. If Spot cannot start a job in time, guaranteed on-demand capacity starts it instead, and those minutes draw at 2x — always shown as a separate line in your usage.
- Three pools: Standard (2-vCPU class), High-Power (16-vCPU class — the Speed lane, with a guaranteed start and a colocated cache), and Premium (96-vCPU class).
- Jobs pick their pool by `runs-on` label: `[self-hosted, solvelang-runners-standard]`, `[self-hosted, solvelang-runners-high-power]`, or `[self-hosted, solvelang-runners-premium]`. Label routing: label a pull request `solvelang` and its jobs route to SolveLang runners.
- Pause or resume serving at any time from your account. Balances expire 12 months after purchase and are always visible. Linux runners for private repositories.

Prices (USD, tax included — the price shown is the full amount charged):

| Standard minutes | Price | High-Power minutes | Price |
| --- | --- | --- | --- |
| 5,000 | $20 | 1,000 | $80 |
| 25,000 | $100 | 2,000 | $140 |
| 100,000 | $400 | 3,000 | $192 |
| | | 4,000 | $236 |
| | | 5,000 | $275 |
| | | 6,000 | $306 |
| | | 7,000 | $336 |
| | | 8,000 | $360 |
| | | 9,000 | $382.50 |
| | | 10,000 | $400 |

Speed Lane Cache: a 10 GB colocated cache beside the high-power machines, $2 per month. Premium minutes: $0.50 per minute at every pack size — 5,000 for $2,500 up to 100,000 for $50,000. Buying happens only through the site's own embedded checkout: [Buy runner minutes](https://www.solve-lang.com/account/runner-minutes-checkout/).

### Language, toolchain, and Live Center — live

The SolveLang language and the `solvec` CLI (below), the [browser workspace](https://www.solve-lang.com/run/), Workflow Intelligence Studio, the Repository Audit / Solve Graph / Server Audit surfaces, and Solve Context over MCP. A customer account adds the **Live Center**: a live view of your pull requests, the merge queue, checks, runners, and your minutes balance. The **Team Context Index** gives a team a shared context index for its repositories — $8 per seat per month; billing counts active members only, and the owner counts as a seat. The **Weekly CI Health Digest** publishes a digest of your CI health in your account every Monday at 06:00 EST.

### API access plans — live

Monthly weighted-credit API plans: Developer $49/month (1,000 credits, 2 API keys), Pro $199/month (10,000 credits, 3 keys), Business $699/month (50,000 credits, 5 keys). Full comparison: [API pricing](https://www.solve-lang.com/api-pricing/).

### Merge governance (Process Solution) — live

Governed merge automation for busy repositories: it builds the exact tree that will land, tests the combined tree once, and lands it only on FULL GREEN, with a written reason for every merge and block. Process Solution is **live** — the merge-governance service is deployed and running, with binding rules, kill switches, and every decision written to the audit log; the queue engine governs production repositories today, with self-serve Enable in the Live Center; assisted onboarding is available if you want a human alongside (hello@solve-lang.com). Public pricing is live — Indie $19 per developer/mo, Regular $20 per developer/mo, Plus $50 per developer/mo. How it works: [Process Solution](https://www.solve-lang.com/process-solution/). The service is described here only; its source is not in this repository.

### Free tools — live, no signup

Three checks that run on any public repository today, each grading its findings verified / failed / unverified: [Repo Security Scan](https://www.solve-lang.com/security-scan/), [CI Bill Check](https://www.solve-lang.com/ci-bill-check/) (per-minute vs per-second pricing of a repo's real Actions runs), and [Change Impact Receipts](https://www.solve-lang.com/change-impact-receipt/). Every CI Bill Check result also offers a free **Queue Waste Report** — the runs burned per merged PR and the dequeues by cause, computed from the repository's public record.

### SolveLang Verification — live and priced

An installable GitHub check that posts a graded Change Impact Receipt — verified / failed / unverified — as a check run with a receipt comment, and writes every run to an audit log. Proven end-to-end on our own repositories on 2026-11-26: a deliberately defective pull request was caught in enforce mode, and clean pull requests passed. It is live and priced today: free for public repositories; private repositories start with a $900 one-time Pilot covering up to 200 PR checks, then Starter $100/mo, Team $200/mo, or Scale $400/mo — see [Pricing](https://www.solve-lang.com/pricing/).

### Repo Fix Audit — live

SolveLang fixes code. The Repo Fix Audit is a one-time audit of one JavaScript/TypeScript repository: the SolveLang recipes engine grades every finding — verified, failed, or unverified — and one fix pull request applies the four deterministic autofix classes (license headers, import organization, lint formatting, error-message wording). Security, dependency, and code-review findings are reported with their evidence, never auto-fixed. $399 once, paid through the site's own embedded checkout: [Repo Fix Audit](https://www.solve-lang.com/repo-fix-audit/).

## Security

- **Runner Minutes:** every job runs on a fresh, single-job Linux machine that is destroyed when the job ends. Minutes are metered from the job's own GitHub timestamps, and balances and usage lines are always visible in the account.
- **Merge Governance:** every decision is written to an audit log with its reason; a batch lands only when the exact combined tree it lands as is fully green, and kill switches can halt the queue at any time.
- **Verification:** every finding is graded verified, failed, or unverified — and unverified is published as unverified, never upgraded. On our own published proof: 13 real PRs graded, 117 findings, 0 false "verified" labels.
- **MCP server:** read-only by design — it never executes workflows or repository code and never mutates repositories. The hosted endpoint's anonymous tier exposes only the 10 read-only tools, and a presented credential that fails validation is refused, never silently downgraded.
- **Accounts and admin:** customer accounts are password-protected with optional two-factor authentication; the admin console requires a password plus a TOTP factor.
- **Reporting:** vulnerabilities are handled under the policy in [SECURITY.md](SECURITY.md) — private reports to hello@solve-lang.com, acknowledged within 3 business days.

## Why SolveLang exists

Business processes often live in one of three places:

- visual automation canvases that are fast to build but difficult to review and maintain,
- application code that is powerful but hides process intent behind implementation detail,
- prompts and agent configurations that can be hard to audit, test, or govern.

SolveLang explores a middle layer: readable, source-controlled definitions and evidence that can be validated, explained, tested, and eventually adapted to different execution environments.

The long-term goal is not to replace every workflow engine. SolveLang may be most valuable as a specification, analysis, context and explanation layer that works alongside established platforms.

## Current maturity

SolveLang is an **open-source workflow intelligence product** with a versioned local runtime, browser Studio, and production API/account infrastructure. General managed workflow execution remains gated. This README was reconciled on **2026-09-15** against repository state. Live GitHub state always wins if that checkpoint becomes stale.

The repository contains a working Rust lexer, parser, AST, interpreter, CLI, diagnostics, implementation-backed 0.1 language specification, explicit local modules, browser/WASM tooling, Workflow Intelligence Studio, bounded Repository/Server Audit surfaces, Self-Driving safety/execution contracts, a substantially implemented Solve Context layer, and a separately deployed production customer-account/API/Admin/TOTP foundation.

It does **not** yet provide a stable 1.0 language contract, production managed workflow execution or enabled paid priority, a generally activated support/provider service, verified marketplace distribution, enterprise orchestration, or a general integration marketplace.

Public claims should use these labels.

### Working today

- Rust lexer, parser, AST, and interpreter prototype
- CLI commands for running, validating, checking, linting, formatting, tokenizing, and inspecting ASTs
- conservative source-located semantic checks with `solvec check`
- conservative source-located workflow warnings with `solvec lint`
- variables, reassignment, conditions, loops, functions, arrays, objects, JSON helpers, and pure collection/text helpers
- legacy relative-file compatibility includes plus explicit local modules with exports, namespace imports, named imports, live read-only bindings, and deterministic local graph validation
- source-located parser and runtime diagnostics, including imported/module provenance
- deterministic local execution
- hardened execution modes that deny network, file, environment, and agent capabilities
- a local-first Workflow Intelligence Studio with deterministic analysis
- a bounded browser-safe `/run` preview backed by the pinned audited WASM handoff; native `solvec` remains canonical and this is not managed execution
- bounded read-only Repository Audit / Solve Graph and Server Audit product surfaces
- a pure Rust evaluator core and deny-all WASM wrapper with shared conformance and deterministic limits
- repository-safe Self-Driving Observe/Suggest, patch/preflight, single-use execution-plan/finalization, GitHub-write and PostHog safety contracts; live provider activation and production rollout remain separately gated
- **Solve Context** plan/pack/retrieve tools, content-addressed retrieval, Claude ↔ Codex handoff, lossless JSON/log/diff compaction, changed-path + supplied-graph ranking, pinned real-source regressions and strict agent-measurement record/report contracts
- repository-qualified connected-support code with native IMAP/SMTP plus optional Gmail, durable event/action state, safe cutover/recovery, account controls and monitoring preparation; live activation remains separate
- production API access, customer password accounts, private Admin/TOTP infrastructure, live API subscription billing, and live Runner Minutes purchasing on the account pages
- repository examples, tests, schemas, documentation, and launch-readiness controls

### Experimental

- HTTP GET and POST helpers
- file read/write helpers
- environment-variable access
- `agent`, `instruction`, `tool`, and `ask` syntax
- local AI fallback behavior
- optional OpenAI-backed responses
- Studio-to-`.solve` draft generation
- Solve Context selection/compaction quality beyond the committed regression fixtures
- paid-priority, provider-execution, support-provider activation and managed-execution foundations that remain gated/off in production

Experimental means implemented but unstable, narrow, provider-dependent, not yet broadly distributed, or not suitable for production promises.

Repository validation includes hosted CI plus path-specific Rust/RustSec, WASM, MCP and trusted self-hosted lanes. CI-runner availability is not a released-platform support claim. **SolveLang Runner Minutes is a live service** (see [Services](#services)): prepaid, per-second-metered GitHub Actions runner capacity sold on the SolveLang site, separate from this repository's own CI.

### Planned / projected

Projection means direction, not a promised date or unsupported completion percentage.

- broader independent/blinded Solve Context evaluation and separately authorized real Claude/Codex baseline-vs-context measurements
- managed-workspace installation and public Plugin Directory evidence for the published MCP package
- maintain the enforced required checks and resolved-review-thread policy on `main`
- a separately reviewed stable 1.0 language contract
- broader type checking
- local package metadata and any future package ecosystem beyond the implemented explicit local-module subset
- additional AI providers and production integrations
- runtime adapters for established orchestration platforms
- full hosted Rust runtime / managed workflow execution only after its own product and safety gates
- owner-authorized public version selection/publication and exact-platform release artifacts beyond current Linux x86_64 evidence
- enterprise governance, durability, and observability

See [`ROADMAP.md`](ROADMAP.md) for the current active queue and completion gates.

## Quick start

### Requirements

- Git
- Rust and Cargo

### Install and run

```bash
git clone https://github.com/saiidz/solvelang.git
cd solvelang/solvec
cargo run -- validate ../examples/support_triage.solve
cargo run -- check ../examples/support_triage.solve
cargo run -- run ../examples/support_triage.solve
```

Inspect tokens or the parsed AST:

```bash
cargo run -- tokens ../examples/hello.solve
cargo run -- ast ../examples/hello.solve
```

Build a release binary:

```bash
cargo build --release
./target/release/solvec run ../examples/hello.solve
```

## Solve Context and MCP usage

### Distribution truth

MCP `@solvelang/mcp-server@0.5.0` is published on npm and GitHub, verified on 2026-11-30. It distributes the tagged release source; later main changes require separate distribution. Managed-workspace marketplace installation and public Plugin Directory listing remain unverified. v0.2.0 is historical.

### Use current repository source

To evaluate current-main MCP/Solve Context behavior from a source checkout:

```bash
git clone https://github.com/saiidz/solvelang.git
cd solvelang/packages/mcp-server
npm ci
npm run build
SOLVELANG_WORKSPACE_ROOT=/absolute/path/to/workspace node dist/src/index.js
```

Current source exposes read-only Solve Context tools including:

- `solvelang_context_plan`
- `solvelang_context_pack`
- `solvelang_context_retrieve`
- `solvelang_context_handoff`
- `solvelang_context_handoff_validate`
- `solvelang_context_compact_structured`
- `solvelang_context_expand_rle`
- `solvelang_context_capabilities`

The MCP server remains local/read-only by default for these context operations. A hosted remote endpoint, provider proxy, repository write path or production deployment is a separate authority boundary.

### Run Solve Context evaluations

From `packages/mcp-server`:

```bash
npm run eval:context
npm run eval:context:repository
npm run eval:context:independent
npm run test:context-agent-eval-cli
```

The first command is synthetic. The repository/independent suites use pinned source snapshots. None of them is a real Claude/Codex token-savings result.

To summarize separately collected approved real-agent records:

```bash
cat approved-agent-run-records.json | npm run eval:context:agent-records
```

The summarizer itself performs no provider/network call and uses no credentials. Real records must use the same fixture/provider/model/agent/record class, outcome basis and required-evidence denominator across baseline and Solve Context arms. Public percentage/comparative claims remain disabled until the full acceptance matrix is complete.

## Example workflow

```solve
// Support ticket triage for a founder-led team.
let ticket = {
    customer: "Acme Labs",
    topic: "billing",
    priority: "urgent",
    plan: "pro"
}

print("Support triage")
print("Customer: " .. ticket.customer)

if ticket.priority == "urgent" {
    print("Action: escalate to founder today")
} else {
    print("Action: add to normal support queue")
}

if ticket.topic == "billing" {
    print("Owner: finance operations")
} else {
    print("Owner: support operations")
}
```

This example is intentionally deterministic. It demonstrates readable business rules without pretending that every decision requires AI.

Run it with:

```bash
cd solvec
cargo run -- run ../examples/support_triage.solve
```

## Explicit local modules

SolveLang 0.1 supports local modules while keeping the older flattened include form as a distinct compatibility mechanism.

```solve
// math.solve
let private_offset = 10
export let base = 4
export fn add(left, right) {
    return left + right + private_offset
}
```

```solve
// entry.solve
import "math.solve" as math
import { base as starting_value } from "math.solve"

print(math.add(starting_value, 2))
```

Explicit modules expose only exported names, keep importer bindings read-only/live, validate the complete local graph before execution, and do not introduce a registry, remote fetch, dependency installer, or package manager. See [`SPEC.md`](SPEC.md) and [`docs/adr/0003-explicit-local-module-syntax.md`](docs/adr/0003-explicit-local-module-syntax.md).

## CLI commands

```text
solvec run <file.solve>       Run a SolveLang workflow
solvec validate <file.solve>  Parse and validate without executing
solvec check <file.solve>     Check conservative static semantics without executing
solvec lint <file.solve>      Report conservative warnings without executing
solvec fmt [--check] <file.solve>  Format source without changing meaning
solvec tokens <file.solve>    Print lexer tokens
solvec ast <file.solve>       Print the parsed AST
solvec help                   Show CLI help
```

Backward-compatible token and AST flags are still supported:

```bash
solvec <file.solve> --tokens
solvec <file.solve> --ast
```

The canonical `solvec version` command and non-publishing release-candidate/tag-regeneration gates are implemented. No new public CLI version/tag/release is selected or published merely by those gates, and Linux x86_64 release evidence is supplemented by successful macOS ARM64 and Windows x64 candidate qualification; see [`docs/release-candidate-dry-run.md`](docs/release-candidate-dry-run.md) and [`docs/tagged-release-regeneration.md`](docs/tagged-release-regeneration.md).

## Runtime safety

By default, `solvec run` executes trusted local scripts with the current runtime capabilities.

Use hardened execution when a workflow must be restricted to pure in-memory evaluation:

```bash
cargo run -- run --safe ../examples/hello.solve
```

Any of these options enables the strict policy:

- `--safe`
- `--dry-run`
- `--no-network`
- `--json`

Hardened execution denies sensitive capabilities before evaluation, including in unreachable branches and function bodies:

- network access
- file reads and writes
- environment access
- AI providers and agent use
- agent tools
- unknown or mutation-style functions

A successful hardened run is labeled `NON-PRODUCTION ADVISORY ONLY`.

For deterministic machine-readable execution:

```bash
cargo run -- run \
  --input ../examples/upcomingsounds/cli-contract-input.json \
  --json --safe --dry-run --no-network \
  ../examples/upcomingsounds/cli-contract.solve
```

See [`docs/runtime-safety.md`](docs/runtime-safety.md) for the complete policy.

## Architecture overview

### 1. Canonical language runtime

`solvec-core/` owns the host-incapable Rust language modules. `solvec/` provides filesystem-backed local modules, host adapters, CLI, runtime policy and the AI-provider boundary. The Rust CLI is canonical.

### 2. Workflow Intelligence Studio

`site/app/studio/` is a local-first browser workspace for workflow modeling, graph inspection, deterministic analysis, scenarios, traces, local version comparison and evidence export. Its current analysis is deterministic, not model-generated analysis.

### 3. Website and browser preview

`site/` contains the public website, docs experiences, demos, account screens and the bounded `/run` browser preview. `/run` uses the reviewed pinned same-origin hash-verified WASM handoff and is not managed/server execution.

### 4. Repository Audit / Solve Graph / Server Audit

These surfaces provide bounded read-only static/system evidence, graph explanations and reports. They do not execute repository source or grant remediation authority.

### 5. Codex/Claude MCP and Solve Context

`packages/mcp-server/` and `plugins/` contain the shared read-only MCP path. Solve Context performs bounded context selection, packing, retrieval, handoff and correctness-first structured compaction. The measurement harness validates supplied records; it does not launch agents or call providers.

### 6. Account/API/Admin foundation

The `api-access` service (`services/api-access/`, which now lives in the private `saiidz/solvelang-platform` repository) and related infrastructure contain API-key, customer-account, authentication, Admin, billing-readiness and priority-readiness paths. Separately verified production evidence records API access, customer password accounts, private Admin and TOTP infrastructure as live. API subscription billing is live, and Runner Minutes purchasing is live on the account pages. Paid priority/provider execution and general managed workflow execution remain off/not established live.

### 7. Connected support

Repository code supports the existing SolveLang mailbox through native IMAP/SMTP plus optional Gmail with durable bounded processing/recovery controls. Deployment, credentials and live task/reply canaries are separate gates.

## Repository structure

```text
solvelang/
├── solvec-core/         Host-incapable Rust language core
├── solvec/              Native interpreter, host adapters, and CLI
├── site/                Website, Studio, demos, and browser previews
├── services/            API/account and supporting services
├── packages/            MCP and shared packages
├── plugins/             Codex/Claude integration bundles
├── examples/            SolveLang workflows and demo assets
├── docs/                Product, language, safety, strategy, and operations docs
├── schemas/             JSON schemas and example payloads
├── ops/                 Operational and launch tooling
├── fixtures/            Test fixtures
└── .github/             CI and workflow automation
```

## Documentation

Start here:

- [Active engineering roadmap](ROADMAP.md)
- [0.1 language specification](SPEC.md)
- [Language reference](docs/language-reference.md)
- [Runtime safety](docs/runtime-safety.md)
- [Release contract](docs/release-contract.md)
- [Codex/Claude MCP integration](docs/integrations/mcp-codex-claude.md)

Live project resources:

- [Website](https://www.solve-lang.com/)
- [Resources](https://www.solve-lang.com/resources/)
- [Support triage demo](https://www.solve-lang.com/demo/support-triage/)
- [Workflow X-Ray audit intake](https://www.solve-lang.com/audit/)

## Development

### Rust runtime

```bash
cd solvec
cargo test
cargo run -- validate ../examples/support_triage.solve
```

### Website

```bash
cd site
npm ci
npm run test:studio
npm run lint
npm run build
```

### MCP / Solve Context

```bash
cd packages/mcp-server
npm ci
npm test
npm run eval:context
npm run eval:context:repository
npm run eval:context:independent
npm run test:context-agent-eval-cli
npm run test:plugin-roundtrip
npm run test:packed
```

### API/account services

The `api-access` service (`services/api-access/`) now lives in the private `saiidz/solvelang-platform` repository. From a checkout of that repository:

```bash
cd services/api-access
npm install --ignore-scripts --no-audit --no-fund
npm test
sam validate --lint --template template.yaml
sam build --template template.yaml
```

Do not deploy production infrastructure from an unreviewed branch or infer deployment authorization from a repository merge.

## Contributing

SolveLang evolves quickly, so small reviewable changes are preferred. Before opening a PR: explain the problem, identify the affected layer, separate implemented/experimental/planned claims, add tests for behavior changes, update user-visible docs, avoid unrelated refactors, and include exact validation evidence.

## Limitations

SolveLang is not currently:

- a stable 1.0 production language/runtime contract
- a replacement for Zapier, Make, n8n, Temporal, Airflow or Camunda
- a production multi-agent platform
- a hosted integration marketplace
- an enterprise compliance product
- a generally live managed workflow execution service

Additional limitations include integer-focused numeric behavior, incomplete type checking, a narrow standard library, local explicit modules only, experimental provider/side-effect features, bounded browser-runtime compatibility, and no published real-agent Solve Context performance benchmark.

## FAQ

### Does SolveLang execute workflows today?

Yes. The Rust CLI executes the supported language locally, and a bounded browser preview exists. General managed hosted workflow execution is not live.

### What is Solve Context?

Solve Context is a separate local-first product layer for Claude Code/Codex context planning, exact context packs, retrieval, handoff and correctness-first compaction. It is implemented in repository source but not yet proven with complete real-agent/provider measurements; the tagged MCP v0.5.0 package is published on npm and GitHub.

### Does Solve Context save tokens?

The repository has synthetic and pinned-source byte/evidence regressions, not a complete real-agent provider-token benchmark. Do not convert excerpt-byte reduction into a public token-savings percentage.

### Is the published MCP v0.5.0 the same as current `main`?

No. The published v0.5.0 MCP package — 32 tools — includes its tagged release source; later main changes require separate distribution. v0.2.0 is historical.

### Is Workflow Intelligence Studio AI-powered?

Its current analysis is deterministic and local-first. It should not be described as AI analysis.

### Is the account/API system production-ready?

A limited customer-account/API/Admin/TOTP foundation is separately deployed and verified. API subscription billing is live and the Developer, Pro, and Business plans are purchasable today; Runner Minutes are likewise purchasable on the account pages. The broader SaaS is not fully launched: paid priority/provider execution, connected-support activation and general managed execution remain separately gated.

## For recruiters and hiring managers

SolveLang demonstrates work across language/runtime engineering, Rust/TypeScript product surfaces, AWS serverless infrastructure, deterministic analysis/graph tooling, MCP/agent integration, context-selection/evaluation engineering, security/authority boundaries, release engineering and technical product strategy.

The repository is best evaluated as a combined language-runtime, developer-tooling, audit/intelligence, AI-context, cloud-platform and product-strategy project—not as a claim that a finished SaaS already exists.

## Roadmap

The repository-level engineering roadmap is [`ROADMAP.md`](ROADMAP.md).

Current priorities are:

1. prove Solve Context with broader independent and real-agent evidence without weakening quality gates;
2. maintain required checks and resolved review threads on `main`;
3. verify managed-workspace installation and public Plugin Directory distribution;
4. keep browser/WASM, language/spec and audit truth implementation-backed;
5. complete broader billing acceptance and activate support/PostHog/priority only through their separate protected gates;
6. preserve exact-platform qualification when preparing any public native release.

## License

SolveLang is licensed under the terms in [`LICENSE`](LICENSE).
