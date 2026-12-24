# SolveLang Distribution & Submission Packs (Approval-Gated)

> **STATUS: DRAFT PACKS ONLY — DO NOT SUBMIT EXTERNALLY.**
> Nothing in this directory has been submitted to any upstream GitHub repository, directory, or registry. Every external pull request or registry submission requires explicit owner approval before execution.

## Purpose

This directory holds ready-to-review submission packs for developer directories and MCP registries where SolveLang is currently unlisted (or listed and due for a metadata check). Every claim, URL, price, package version, and upstream file format in these packs was verified first-hand on **2026-12-24**.

## Packs

| Pack | Targets | Current status (checked 2026-12-24) |
| --- | --- | --- |
| [`awesome-lists-pack.md`](awesome-lists-pack.md) | `neysofu/awesome-github-actions-runners`, `ligurio/awesome-ci`, `sdras/awesome-actions`, `punkpeye/awesome-mcp-servers`, `punkpeye/awesome-remote-mcp-servers` | All 5 verified **NOT LISTED** upstream (`VERIFIED`). Forks exist for 3 of 5 (`ahead_by: 0`). |
| [`mcp-registries-pack.md`](mcp-registries-pack.md) | Official MCP Registry, Smithery, Glama | Glama connector page verified HTTP 200 (`glama.json` present). Official MCP Registry & Smithery listing states `NOT CHECKED` in authenticated dashboard. |

## Standing rules for all submissions

1. **Approval gate:** Owner approves each target pack before any upstream PR or registry submission is opened.
2. **Product truth only:**
   - **Runner Minutes:** Prepaid GitHub Actions Linux runners, metered per second with a 10-second minimum. Standard (2-vCPU class): $0.004/min (5,000 for $20; 25,000 for $100; 100,000 for $400). High-Power (16-vCPU class): 1,000 for $80 up to 10,000 for $400. Premium (96-vCPU class): $0.50/min. 300 free Standard minutes on first GitHub connect.
   - **AI PR Verification:** Combined-tree verification grading findings `verified`, `failed`, or `unverified` with proof posted on the PR. Free for public repositories; private repos from $900 one-time engagement (up to 200 PR checks), then Starter $100/mo, Team $200/mo, Scale $400/mo.
   - **Merge Governance (Process Solution):** Merge queue running on your own runners with binding rules, kill switches, and decision audit log. Live self-serve Enable in Live Center: Indie $19/dev/mo, Regular $20/dev/mo, Plus $50/dev/mo.
   - **MCP Server:** `@solvelang/mcp-server@0.5.0` published on npm (`VERIFIED` 2026-12-24), 32 local read-only tools over stdio (`solvelang-mcp`), plus hosted Streamable HTTP endpoint `https://mcp.solve-lang.com/mcp` (POST-only, 10 read-only tools on anonymous tier at 15 req/min; bearer token from Account -> API keys for 60 req/min; no OAuth).
   - **`@solvelang/ci-check`:** Source lives in `packages/ci-check/`; **NOT yet published on npm** (`npm view @solvelang/ci-check` returned 404 on 2026-12-24). Do not advertise `npx @solvelang/ci-check` in external listings until npm publication is verified live.
3. **No unverified claims:** Never claim unmeasured speedups, SOC2/ISO certifications, or fake adoption numbers.
4. **Public repo boundary:** Link only to public surfaces (`https://www.solve-lang.com/...`, `https://github.com/saiidz/solvelang`, npm `@solvelang/mcp-server@0.5.0`).
