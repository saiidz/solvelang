# SolveLang Distribution & Submission Packs (Approval-Gated)

> **STATUS: DRAFT PACKS ONLY — DO NOT SUBMIT EXTERNALLY.**
> No pack in this directory has been submitted by this lane. (One correction, Dec 27, 2026: SolveLang *is* already listed in the Official MCP Registry at v0.5.0, published by the registry lane in November 2026 — see `mcp-registries-pack.md`.) Every remaining external pull request or registry submission requires explicit owner approval before execution; pending decisions are collected in [`owner-rulings-pack.md`](owner-rulings-pack.md).

## Purpose

This directory holds ready-to-review submission packs for developer directories and MCP registries where SolveLang is currently unlisted (or listed and due for a metadata check). Every claim, URL, price, package version, and upstream file format in these packs was verified first-hand on **2026-12-24** and re-verified where noted on **2026-12-27**.

## Packs

| Pack | Targets | Current status (checked 2026-12-24) |
| --- | --- | --- |
| [`awesome-lists-pack.md`](awesome-lists-pack.md) | `neysofu/awesome-github-actions-runners`, `ligurio/awesome-ci`, `sdras/awesome-actions`, `punkpeye/awesome-mcp-servers`, `punkpeye/awesome-remote-mcp-servers` | All 5 verified NOT LISTED (2026-12-27), then **PRs opened 2026-12-27** after owner approval (`neysofu#73`, `ligurio#215`, `sdras#1181`, `punkpeye/mcp-servers#25170`, `punkpeye/remote#10475`). Awaiting maintainer review. |
| [`mcp-registries-pack.md`](mcp-registries-pack.md) | Official MCP Registry, Smithery, Glama | Official Registry: **LISTED** `io.github.saiidz/solvelang` v0.5.0 active (verified live 2026-12-27). Glama connector HTTP 200 (re-verified 2026-12-27). Smithery: CLOSED to submissions since 2026-10-31 (`/new` 404, verified 2026-12-27) — no submission possible or attempted. |
| [`owner-rulings-pack.md`](owner-rulings-pack.md) | Sales proof batches, Premium pool, password sign-in, npm publish | **Ruled + executed 2026-12-27:** submissions approved/opened, Premium kept quiet, password kept. npm publish pending owner auth; proof-run token still unprovisioned. See Outcomes section in the pack. |

## Standing rules for all submissions

1. **Approval gate:** Owner approves each target pack before any upstream PR or registry submission is opened.
2. **Product truth only:**
   - **Runner Minutes:** Prepaid GitHub Actions Linux runners, metered per second with a 10-second minimum. Standard (2-vCPU class): $0.004/min (5,000 for $20; 25,000 for $100; 100,000 for $400). High-Power (16-vCPU class): 1,000 for $80 up to 10,000 for $400. Premium (96-vCPU class): $0.50/min. 300 free Standard minutes on first GitHub connect.
   - **AI PR Verification:** Combined-tree verification grading findings `verified`, `failed`, or `unverified` with proof posted on the PR. Free for public repositories; private repos from $900 one-time engagement (up to 200 PR checks), then Starter $100/mo, Team $200/mo, Scale $400/mo.
   - **Merge Governance (Process Solution):** Merge queue running on your own runners with binding rules, kill switches, and decision audit log. Live self-serve Enable in Live Center: Indie $19/dev/mo, Regular $20/dev/mo, Plus $50/dev/mo.
   - **MCP Server:** `@solvelang/mcp-server@0.5.0` published on npm (`VERIFIED` 2026-12-24), 32 local read-only tools over stdio (`solvelang-mcp`), plus hosted Streamable HTTP endpoint `https://mcp.solve-lang.com/mcp` (POST-only, 10 read-only tools on anonymous tier at 15 req/min; bearer token from Account -> API keys for 60 req/min; no OAuth).
   - **`solvelang-ci-check`:** Source lives in `packages/ci-check/`; **published on npm** (v0.1.0 live, verified 2026-12-27 via `npm view`; v0.1.1 prepared in PR #2030, publish pending owner npm auth). `npx solvelang-ci-check owner/repo` may be advertised as the 0.1.0 line until 0.1.1 publishes.
3. **No unverified claims:** Never claim unmeasured speedups, SOC2/ISO certifications, or fake adoption numbers.
4. **Public repo boundary:** Link only to public surfaces (`https://www.solve-lang.com/...`, `https://github.com/saiidz/solvelang`, npm `@solvelang/mcp-server@0.5.0`).
