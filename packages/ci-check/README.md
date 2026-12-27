# solvelang-ci-check

What do your GitHub Actions jobs actually cost — and how much of that is
minute-rounding?

GitHub bills every job rounded **up to the next whole minute**. A 40-second
lint job and a 59-second test job both cost a full minute. This CLI reads
your recent workflow runs and shows the real numbers, next to what the same
jobs would cost with per-second billing.

Run it (Node ≥ 18, zero dependencies):

```bash
npx solvelang-ci-check your-org/your-repo
# or from a local checkout:
node packages/ci-check/index.mjs your-org/your-repo
node packages/ci-check/index.mjs your-org/your-repo --days 90
node packages/ci-check/index.mjs your-org/your-repo --markdown   # paste into a PR
node packages/ci-check/index.mjs your-org/your-repo --json
```

Illustrative output format:

```
CI cost check — acme/app (last 30 days)
  Workflow runs scanned:        412
  Completed Linux jobs:         1,930
  Linux actual run time:        3,214.55 min
  Linux GitHub billed time:     4,102 min  (each job rounded up to a whole minute)
  Linux rounding waste:         21.6% of billed minutes never ran
  GitHub Linux cost:            $24.61  (standard 2-core Linux list rate: $0.006/min)
  SolveLang Standard cost:      $12.86  (per-second at $0.004/min, 10s minimum per job)
  Linux savings:                $11.75 (47.7%)
  Excluded (not estimated): none
  SolveLang includes 300 free Standard minutes on first GitHub connect: https://www.solve-lang.com/pricing/
```

## Privacy — read the source, it's one file

- Runs entirely on your machine. Zero dependencies, Node ≥ 18.
- The **only** network calls are read-only `GET`s to `api.github.com`.
  Nothing is sent to SolveLang servers. Ever.
- Auth: `GITHUB_TOKEN` / `GH_TOKEN` if set, else `gh auth token`.
  The token is never printed. Public repos work without a token
  (lower GitHub rate limit).
- Private repos need a token with access to that repo. A `404` usually
  means "private and your token can't see it".

## How the math works

- **Actual time**: sum of `completed_at − started_at` over completed jobs
  with positive duration in the last `--days` days (default 30, capped at
  1,000 runs — the output says so if the cap is hit). Skipped and
  zero-duration jobs are excluded and counted transparently.
- **GitHub Linux cost**: per standard 2-core Linux job, `ceil(seconds / 60)`
  billed minutes × **$0.006/min** (2026 GitHub-hosted standard runner rates,
  checked 2026-12-24 against GitHub's Actions billing documentation:
  <https://docs.github.com/en/billing/reference/actions-runner-pricing>).
- **Windows and macOS jobs**: SolveLang runners are Linux-only today, so
  Windows ($0.010/min) and macOS ($0.062/min) jobs are reported separately
  at GitHub's rates with no SolveLang comparison.
- **SolveLang Standard cost**: per-second on Linux jobs at **$0.004/min**
  with a **10-second minimum** per job: `sum(max(seconds, 10)) / 60 × 0.004`.
- **Rounding waste**: share of billed minutes that were never run,
  `(billed − actual) / billed`.
- **Excluded, counted and named, never guessed**: skipped/zero-duration jobs,
  self-hosted jobs, larger/ARM/GPU runners (different GitHub rates), and jobs
  whose runner OS can't be determined from labels.

Estimates use standard-runner list prices. GitHub does not charge for standard
runners on public repositories, and estimates do not model included minutes in
your GitHub plan, discounts, storage, or larger-runner rates — if your plan's
included minutes cover your usage, your GitHub bill may already be $0 and this
shows the list-price value of the rounding instead.

## SolveLang

Per-second CI billing, 300 free Standard minutes on first GitHub connect:
<https://www.solve-lang.com/pricing/>

MIT licensed. Source: <https://github.com/saiidz/solvelang> (`packages/ci-check`).

## Changes

- 0.1.1 — reports (plain, Markdown, and JSON) now carry the CLI version that produced them, and `--help` shows the published binary name. No changes to rates, math, or API behavior.
