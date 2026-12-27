# Awesome-List Submission Packs (Approval-Gated)

> **APPROVAL REQUIRED — DO NOT SUBMIT EXTERNALLY.**
> All 5 targets were re-verified **NOT LISTED** on **2026-12-27** (GitHub code search -> `total_count: 0` for all five). **Owner approved submissions the same day and all five PRs were opened:** `neysofu/awesome-github-actions-runners#73`, `ligurio/awesome-ci#215`, `sdras/awesome-actions#1181`, `punkpeye/awesome-mcp-servers#25170`, `punkpeye/awesome-remote-mcp-servers#10475`. Placement notes: awesome-ci and awesome-remote-mcp-servers entries are alphabetical as packed; sdras External Services and punkpeye Developer Tools are not alphabetically ordered upstream, so those entries were appended at the section end (stated in each PR body). Forks were synced to upstream before branching. Merge decisions rest with the list maintainers.

---

## 1. `neysofu/awesome-github-actions-runners`

- **Upstream:** `https://github.com/neysofu/awesome-github-actions-runners` (default branch `main`, 299 stars, 13,962-byte `README.md`, `0` matches — `VERIFIED` 2026-12-24)
- **Why high-priority:** Lists direct GitHub Actions runner alternatives (Namespace, BuildJet, Actuated, WarpBuild, Blacksmith, Ubicloud, RunsOn, Cirun, Depot, Cirrus Runners). SolveLang is absent.
- **Target sections:**
  1. `## Table of contents` — append `- [SolveLang](#solvelang)` under `List of providers`
  2. `## List of providers` — append section below after `### Cirrus Runners`
- **Fork & branch commands (run ONLY after owner approval):**

```bash
gh repo fork neysofu/awesome-github-actions-runners --clone=false
git clone https://github.com/saiidz/awesome-github-actions-runners.git /tmp/awesome-runners
cd /tmp/awesome-runners && git checkout -b add-solvelang
```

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
  - [ ] Owner approves copy, TOC line, and footnotes.
  - [ ] Confirm all 3 cited URLs return HTTP 200 (`VERIFIED` 2026-12-24).

---

## 2. `ligurio/awesome-ci`

- **Upstream:** `https://github.com/ligurio/awesome-ci` (default branch `master`, 28,069-byte `README.md`, `0` matches — `VERIFIED` 2026-12-24)
- **Existing fork:** `saiidz/awesome-ci` (`ahead_by: 0`, `behind_by: 0` on 2026-12-24 — `VERIFIED`)
- **Target section:** Main 7-column comparison table under `## List of Continuous Integration services`, inserted alphabetically under `S`.
- **Fork sync & branch commands (run ONLY after owner approval):**

```bash
gh repo sync saiidz/awesome-ci --branch master
git clone https://github.com/saiidz/awesome-ci.git /tmp/awesome-ci
cd /tmp/awesome-ci && git checkout -b add-solvelang
```

- **Proposed PR title:** `Add SolveLang`
- **Exact table row (7 columns matching upstream header):**

```markdown
|[SolveLang](https://www.solve-lang.com/) | Per-second GitHub Actions Linux runners, combined-tree AI PR verification, and merge queue/governance that runs on your own runners | Linux single-job VMs, per-second billing (10s min), merge queue, read-only MCP server | GitHub | [Documentation](https://www.solve-lang.com/docs/) | [300 free Standard minutes, prepaid packs from $20](https://www.solve-lang.com/pricing/) | [![Stars](https://img.shields.io/github/stars/saiidz/solvelang.svg)](https://github.com/saiidz/solvelang) |
```

- **Pre-submit checklist:**
  - [ ] Owner approves row wording.
  - [ ] Confirm alphabetical placement under `S` in `README.md`.

---

## 3. `sdras/awesome-actions`

- **Upstream:** `https://github.com/sdras/awesome-actions` (default branch `main`, 28,544 stars, 45,900-byte `README.md`, `0` matches — `VERIFIED` 2026-12-24)
- **Target section:** `## Community Resources` -> `### External Services` (line 490, `VERIFIED` 2026-12-24).
- **Important lint note:** `sdras/awesome-actions` runs `Lint Awesome List` CI (strict awesome-lint formatting, single hyphen separator, trailing period, alphabetical ordering, no dead URLs).
- **Fork & branch commands (run ONLY after owner approval):**

```bash
gh repo fork sdras/awesome-actions --clone=false
git clone https://github.com/saiidz/awesome-actions.git /tmp/awesome-actions
cd /tmp/awesome-actions && git checkout -b add-solvelang
```

- **Proposed PR title:** `Add SolveLang`
- **Exact entry to add (alphabetical under `### External Services`):**

```markdown
- [SolveLang](https://www.solve-lang.com/) - Per-second GitHub Actions Linux runners (10-second minimum), free CI Bill Check for rounding waste, and merge governance that runs on your own runners.
```

- **Pre-submit checklist:**
  - [ ] Owner approves section choice (`### External Services`) and one-line copy.
  - [ ] Confirm awesome-lint CI passes on the fork PR before requesting upstream merge.

---

## 4. `punkpeye/awesome-mcp-servers`

- **Upstream:** `https://github.com/punkpeye/awesome-mcp-servers` (default branch `main`, 1,848,745-byte `README.md`, `0` matches — `VERIFIED` 2026-12-24)
- **Existing fork:** `saiidz/awesome-mcp-servers` (`ahead_by: 0`, `behind_by: 39` on 2026-12-24 — **must sync before branching**, `VERIFIED`)
- **Target section:** `### 💻 <a name="developer-tools"></a>Developer Tools` (line 1551, `VERIFIED` 2026-12-24)
- **Verified upstream legend icons (lines 58–74, `VERIFIED` 2026-12-24):**
  - `📇` = TypeScript codebase (`@solvelang/mcp-server@0.5.0`, Node >= 20)
  - `🏠` = Local Service (`solvelang-mcp` stdio, 32 read-only tools)
  - `☁️` = Cloud Service (`https://mcp.solve-lang.com/mcp` Streamable HTTP, 10 read-only tools)
  - `🍎 🪟 🐧` = macOS, Windows, Linux (Node.js >= 20 stdio)
- **Glama badge URL note (`VERIFIED` 2026-12-24):** Link to `https://glama.ai/mcp/connectors/io.github.saiidz/solvelang` (`HTTP 200`), NOT `https://glama.ai/mcp/servers/saiidz/solvelang` (`HTTP 404`). Badge SVG `https://glama.ai/mcp/servers/saiidz/solvelang/badges/score.svg` returns `HTTP 200`.
- **Fork sync & branch commands (run ONLY after owner approval):**

```bash
gh repo sync saiidz/awesome-mcp-servers --branch main
git clone https://github.com/saiidz/awesome-mcp-servers.git /tmp/awesome-mcp-servers
cd /tmp/awesome-mcp-servers && git checkout -b add-solvelang-mcp
```

- **Proposed PR title:** `Add SolveLang MCP server`
- **Exact entry to add (matching verified upstream lines 1552–1565):**

```markdown
- [saiidz/solvelang](https://github.com/saiidz/solvelang) [![saiidz/solvelang MCP server](https://glama.ai/mcp/servers/saiidz/solvelang/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.saiidz/solvelang) 📇 🏠 ☁️ 🍎 🪟 🐧 - Read-only MCP server (`@solvelang/mcp-server@0.5.0`, 32 local tools + 10 hosted remote tools) for deterministic workflow/n8n preflight validation, Solve Graph dependency/impact analysis, and structured coding-agent context packs.
```

- **Pre-submit checklist:**
  - [ ] Owner approves entry.
  - [ ] Run `gh repo sync saiidz/awesome-mcp-servers --branch main` (39 commits behind as of 2026-12-24).
  - [ ] Verify `@solvelang/mcp-server@0.5.0` remains latest published tag on npm (`VERIFIED` 2026-12-24).

---

## 5. `punkpeye/awesome-remote-mcp-servers`

- **Upstream:** `https://github.com/punkpeye/awesome-remote-mcp-servers` (default branch `main`, 806,908-byte `README.md`, `0` matches — `VERIFIED` 2026-12-24)
- **Existing fork:** `saiidz/awesome-remote-mcp-servers` (`ahead_by: 0`, `behind_by: 36` on 2026-12-24 — **must sync before branching**, `VERIFIED`)
- **Target section:** `### 🛠️ <a name="developer-tools"></a>Developer Tools` (line 1218, `VERIFIED` 2026-12-24), alphabetical under `S`.
- **Verified upstream authentication legend (lines 62–67, `VERIFIED` 2026-12-24):**
  - `🔓` = none, connect anonymously (10 read-only tools at 15 req/min)
  - `🔑` = API key or token (optional `Authorization: Bearer slmcp_...` for 60 req/min; no OAuth)
- **Verified Glama connector badge (`VERIFIED` 2026-12-24):** Both `https://glama.ai/mcp/connectors/io.github.saiidz/solvelang/badges/score.svg` and `https://glama.ai/mcp/connectors/io.github.saiidz/solvelang` return `HTTP 200` (matching upstream lines 71 & 1220).
- **Fork sync & branch commands (run ONLY after owner approval):**

```bash
gh repo sync saiidz/awesome-remote-mcp-servers --branch main
git clone https://github.com/saiidz/awesome-remote-mcp-servers.git /tmp/awesome-remote-mcp-servers
cd /tmp/awesome-remote-mcp-servers && git checkout -b add-solvelang-remote-mcp
```

- **Proposed PR title:** `Add SolveLang remote MCP server`
- **Exact entry to add (matching verified upstream lines 1219–1222):**

```markdown
- [SolveLang](https://www.solve-lang.com/mcp/) `https://mcp.solve-lang.com/mcp`
  [![saiidz/solvelang MCP connector](https://glama.ai/mcp/connectors/io.github.saiidz/solvelang/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.saiidz/solvelang)
  🔓 🔑 - Read-only deterministic workflow (n8n) validation and Solve Graph impact analysis over Streamable HTTP (10 public tools anonymously at 15 req/min; optional Bearer token for 60 req/min; no OAuth).
```

- **Pre-submit checklist:**
  - [ ] Owner approves entry and dual `🔓 🔑` auth marker (or single `🔑` if preferring authenticated lane as primary).
  - [ ] Run `gh repo sync saiidz/awesome-remote-mcp-servers --branch main` (36 commits behind as of 2026-12-24).
  - [ ] Confirm `https://mcp.solve-lang.com/mcp` POST-only Streamable HTTP (`GET` HTTP 405 `VERIFIED` 2026-12-24).
