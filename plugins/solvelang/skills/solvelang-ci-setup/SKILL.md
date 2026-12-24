---
name: solvelang-ci-setup
description: Audit a repository's GitHub Actions bill in one command and run a one-PR test on SolveLang per-second runners using the solvelang label. For Claude Code, Cursor, and Codex.
---

# SolveLang CI Setup — audit your Actions bill, test one PR

Use this skill when the user asks what their GitHub Actions actually cost,
how much minute-rounding waste they pay for, or how to try SolveLang
per-second runner minutes on one pull request before committing.

SolveLang runner minutes are prepaid, metered per second (10-second
minimum per job), Standard pool $0.004/min (5,000/$20, 25,000/$100,
100,000/$400), with 300 free Standard minutes on first GitHub connect.
Each job runs on a fresh single-job Linux machine destroyed when the job
ends. Facts verified 2026-12-24 against https://www.solve-lang.com and
this repository; re-check pricing before quoting it.

## Step 1 — one-command bill audit (read-only, no signup)

The `@solvelang/ci-check` CLI reads recent workflow runs and prices them
under GitHub per-minute rounding vs SolveLang per-second billing. It runs
locally, has zero dependencies (Node >= 18), and its only network calls
are read-only `GET`s to `api.github.com`. Nothing is sent to SolveLang.

Status, honestly: the package is **not yet published to npm** (publish is
pending the owner's npm login; verified 2026-12-24, registry returns
404). Until it is published, do NOT tell the user `npx @solvelang/ci-check`
works. Run the identical source from a clone instead — one command:

```bash
git clone --depth 1 https://github.com/saiidz/solvelang /tmp/solvelang && node /tmp/solvelang/packages/ci-check/index.mjs OWNER/REPO
```

Options: `--days 90`, `--markdown` (paste into a PR), `--json`.
Public repos work without a token; private repos use `GITHUB_TOKEN` /
`GH_TOKEN` or `gh auth token`, never printed.

No-terminal alternative, also free and no signup:
https://www.solve-lang.com/ci-bill-check/

Report the audit exactly as printed: runs scanned, completed Linux jobs,
Linux rounding waste %, GitHub Linux list cost ($0.006/min), SolveLang
Standard cost ($0.004/min per-second, 10s min/job), Linux savings, any
non-Linux GitHub jobs (Windows/macOS — SolveLang is Linux-only today, so
they carry no SolveLang comparison), and any excluded jobs (skipped,
self-hosted, larger/ARM/GPU runners are counted and named, never guessed).
These are standard-runner list prices (GitHub does not charge for standard
runners on public repos, and plan-included minutes or discounts are not
modelled) — say so.

## Step 2 — one-PR test with the `solvelang` label

Only with the user's explicit go-ahead (this touches their GitHub account
and opens a real PR):

1. Sign up at https://www.solve-lang.com and connect GitHub once:
   install the app, pick the test repository, accept. The 300 free
   Standard minutes land on first connect.
2. Open one small, real pull request in that repository (a docs fix is
   ideal — no workflow YAML changes needed).
3. Add the `solvelang` label to that PR:

   ```bash
   gh pr edit <PR_NUMBER> --repo OWNER/REPO --add-label solvelang
   ```

   Label routing sends that PR's jobs to SolveLang runners. Pool labels
   also exist: `solvelang-runners-standard`,
   `solvelang-runners-high-power`, `solvelang-runners-premium`.
   Jobs already running are not moved; a workflow that already asks for
   a stronger pool via `runs-on` stays on that pool.
4. Watch the checks on the PR and the minutes balance in the Live
   Center (https://www.solve-lang.com/account/). Metering is per second
   from each job's own GitHub timestamps; Spot serves first at 1x,
   guaranteed on-demand capacity draws at 2x as a separate usage line.
5. Remove the label to route later pushes back to GitHub-hosted runners.
   Pause/resume serving any time from the account.

Permanent alternative to the label: set `runs-on` in the workflow to
`[self-hosted, solvelang-runners-standard]` (or `-high-power` /
`-premium`).

## Step 3 — MCP tools for your coding agent (published, works today)

`@solvelang/mcp-server@0.5.0` is published on npm (verified 2026-12-24).
It is read-only: it never executes workflows or repository code and never
mutates repositories.

Claude Code:

```bash
claude mcp add solvelang -- npx -y --package @solvelang/mcp-server@0.5.0 solvelang-mcp
```

Cursor — add to `.cursor/mcp.json` in the project (or `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "solvelang": {
      "command": "npx",
      "args": ["-y", "--package", "@solvelang/mcp-server@0.5.0", "solvelang-mcp"]
    }
  }
}
```

Codex — the checked-in plugin in this repo (`plugins/solvelang/`) already
wires the same pinned package and skills; see `plugins/solvelang/README.md`.

## Safety and honesty rules

- The audit is read-only; the label test is not — never connect an
  account, open a PR, or add a label without the user's explicit approval.
- Never claim `npx @solvelang/ci-check` works until the package is
  actually published; check `npm view @solvelang/ci-check version` first.
- Quote savings only from a run you actually executed, with its date and
  window. Estimates are list-price, not a bill prediction.
- Never ask the user to paste a token into chat; `gh auth token` locally
  is enough.
