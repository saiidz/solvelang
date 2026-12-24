# Awesome-List Submission Packs (Approval-Gated)

> **APPROVAL REQUIRED — DO NOT SUBMIT EXTERNALLY.**
> Every target below was verified **NOT LISTED** in its upstream `README.md` on **2026-12-24**. No upstream PRs have been opened.

---

## 1. `neysofu/awesome-github-actions-runners`

- **Upstream:** `https://github.com/neysofu/awesome-github-actions-runners` (299 stars, `VERIFIED` 2026-12-24)
- **Why high-priority:** Lists direct GitHub Actions runner alternatives (Namespace, BuildJet, Actuated, WarpBuild, Blacksmith, Ubicloud, RunsOn, Cirun, Depot, Cirrus Runners). SolveLang is currently absent.
- **Target section:** `## List of providers` (append after `### Cirrus Runners`, plus matching entry in `## Table of contents`)
- **Fork status:** No fork under `saiidz` yet (fork on approval).
- **Proposed PR title:** `Add SolveLang (per-second Linux runners)`
- **Exact entry to add:**

```markdown
### SolveLang

[SolveLang](https://www.solve-lang.com/) provides fresh, single-job Linux runners for GitHub Actions metered **per second** (10-second minimum per job) instead of rounding every job up to a whole minute.

Pricing [here](https://www.solve-lang.com/pricing/).

Notable features:

- **Per-second metering** from each job's GitHub start and finish timestamps (10-second minimum), eliminating whole-minute rounding waste on short jobs.[^solvelang-metering]
- **Prepaid packs, no monthly commitment:** Standard 2-vCPU Linux at **$0.004/min** (5,000 minutes for $20; 25,000 for $100; 100,000 for $400), High-Power 16-vCPU from $80/1,000 min, and Premium 96-vCPU at $0.50/min; tax included, valid 12 months.[^solvelang-pricing]
- **PR-label routing or 1-line `runs-on`:** test on one PR by adding the `solvelang` label, or switch permanently with `runs-on: [self-hosted, solvelang-runners-standard]`.[^solvelang-docs]
- **Fresh single-job Linux VM** destroyed when the job finishes; Spot serves at 1x with optional guaranteed on-demand fallback at 2x (shown as a separate usage line).[^solvelang-docs]
- **300 free Standard minutes** on first GitHub connect (no card required, valid 30 days), plus a free no-signup [CI Bill Check](https://www.solve-lang.com/ci-bill-check/) to measure rounding waste on public repos.[^solvelang-pricing]
```

- **Footnotes to append (matching upstream footnote style):**

```markdown
[^solvelang-metering]: https://www.solve-lang.com/ci-bill-check/
[^solvelang-pricing]: https://www.solve-lang.com/pricing/
[^solvelang-docs]: https://www.solve-lang.com/docs/runner-minutes/
```

- **Pre-submit checklist:**
  - [ ] Owner approves copy and footnotes.
  - [ ] Verify `CONTRIBUTING` / `## Contributing to this list` rules in `neysofu/awesome-github-actions-runners` right before PR.
  - [ ] Confirm all 3 cited URLs return HTTP 200 live (`VERIFIED` 2026-12-24).

---

## 2. `ligurio/awesome-ci`

- **Upstream:** `https://github.com/ligurio/awesome-ci` (default branch `master`, `VERIFIED` 2026-12-24)
- **Existing fork:** `saiidz/awesome-ci` (`ahead_by: 0`, `behind_by: 0` on 2026-12-24, `VERIFIED`)
- **Target section:** Main comparison table under `## List of Continuous Integration services`, inserted alphabetically under `S`.
- **Proposed PR title:** `Add SolveLang`
- **Exact table row (7 columns matching upstream header):**

```markdown
|[SolveLang](https://www.solve-lang.com/) | Per-second GitHub Actions Linux runners, combined-tree AI PR verification, and merge queue/governance that runs on your own runners | Linux single-job VMs, per-second billing (10s min), merge queue, read-only MCP server | GitHub | [Documentation](https://www.solve-lang.com/docs/) | [300 free Standard minutes, prepaid packs from $20](https://www.solve-lang.com/pricing/) | [![Stars](https://img.shields.io/github/stars/saiidz/solvelang.svg)](https://github.com/saiidz/solvelang) |
```

- **Pre-submit checklist:**
  - [ ] Owner approves row wording.
  - [ ] Sync `saiidz/awesome-ci` with `ligurio/awesome-ci:master` and open from a dedicated branch (`add-solvelang`).

---

## 3. `sdras/awesome-actions`

- **Upstream:** `https://github.com/sdras/awesome-actions` (28,544 stars, `VERIFIED` 2026-12-24)
- **Target section:** `## Community Resources` -> `### External Services` (or `### Pull Requests` for the verification check)
- **Fork status:** No fork under `saiidz` yet (fork on approval).
- **Important note on upstream lint:** `sdras/awesome-actions` runs `Lint Awesome List` CI (strict awesome-lint formatting, trailing period, alphabetical ordering, no dead URLs).
- **Proposed PR title:** `Add SolveLang`
- **Exact entry to add (alphabetical under `### External Services`):**

```markdown
- [SolveLang](https://www.solve-lang.com/) - Per-second GitHub Actions Linux runners (10s minimum), free CI Bill Check for rounding waste, and merge governance that runs on your own runners.
```

- **Pre-submit checklist:**
  - [ ] Owner approves section choice (`External Services`) and one-line copy.
  - [ ] Verify awesome-lint rules (alphabetical position, single hyphen separator, trailing period).
  - [ ] Wait for live verification of any newly linked page if expanding copy.

---

## 4. `punkpeye/awesome-mcp-servers`

- **Upstream:** `https://github.com/punkpeye/awesome-mcp-servers` (default branch `main`, `VERIFIED` 2026-12-24)
- **Existing fork:** `saiidz/awesome-mcp-servers` (`ahead_by: 0`, `behind_by: 39` on 2026-12-24 — **sync fork before branching**)
- **Target section:** `Developer Tools` (verify exact heading/legend icons in `README.md` right after syncing `main`)
- **Proposed PR title:** `Add SolveLang MCP server`
- **Verified package facts (2026-12-24):**
  - npm: `@solvelang/mcp-server@0.5.0` (`VERIFIED` via `npm view`)
  - License: MIT
  - Runtime: TypeScript / Node.js >= 20, local stdio (`solvelang-mcp`, 32 read-only tools) + remote Streamable HTTP (`https://mcp.solve-lang.com/mcp`, 10 read-only tools)
  - Public showcase repo: `https://github.com/saiidz/solvelang`
- **Exact entry draft (verify upstream legend emoji tokens after syncing `main`):**

```markdown
- [saiidz/solvelang](https://github.com/saiidz/solvelang) 📇 🏠 ☁️ - Read-only MCP server (`@solvelang/mcp-server@0.5.0`, 32 local tools + 10 hosted remote tools) for deterministic workflow/n8n preflight validation, Solve Graph dependency/impact analysis, and structured coding-agent context packs.
```

- **Pre-submit checklist:**
  - [ ] Owner approves entry.
  - [ ] Sync `saiidz/awesome-mcp-servers` with upstream `main` and confirm legend emoji tokens match `CONTRIBUTING.md` (language + local/cloud markers).
  - [ ] Verify `@solvelang/mcp-server@0.5.0` stays latest published tag on npm.

---

## 5. `punkpeye/awesome-remote-mcp-servers`

- **Upstream:** `https://github.com/punkpeye/awesome-remote-mcp-servers` (default branch `main`, `VERIFIED` 2026-12-24)
- **Existing fork:** `saiidz/awesome-remote-mcp-servers` (`ahead_by: 0`, `behind_by: 36` on 2026-12-24 — **sync fork before branching**)
- **Target section:** `### 🛠️ <a name="developer-tools"></a>Developer Tools` (verified exact heading at line 1218 on 2026-12-24), alphabetical under `S`.
- **Proposed PR title:** `Add SolveLang remote MCP server`
- **Exact entry (matching verified upstream format from lines 1219–1222):**

```markdown
- [SolveLang](https://www.solve-lang.com/mcp/) `https://mcp.solve-lang.com/mcp`
  [![saiidz/solvelang MCP server](https://glama.ai/mcp/servers/saiidz/solvelang/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.saiidz/solvelang)
  🔑 - Read-only deterministic workflow (n8n) validation and Solve Graph impact analysis over Streamable HTTP (10 public tools on anonymous tier at 15 req/min; bearer token from account for 60 req/min; no OAuth).
```

- **Pre-submit checklist:**
  - [ ] Owner approves entry and auth icon choice (confirm upstream `## Legend` icon for optional bearer token / anonymous tier after syncing `main`).
  - [ ] Sync `saiidz/awesome-remote-mcp-servers` with upstream `main`.
  - [ ] Confirm `https://mcp.solve-lang.com/mcp` responds to Streamable HTTP `POST` (`GET` verified HTTP 405 Method Not Allowed on 2026-12-24) and Glama badge URL returns HTTP 200 (`VERIFIED` 2026-12-24).
