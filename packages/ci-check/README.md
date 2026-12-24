# @solvelang/ci-check

What do your GitHub Actions jobs actually cost — and how much of that is
minute-rounding?

GitHub bills every job rounded **up to the next whole minute**. A 40-second
lint job and a 59-second test job both cost a full minute. This CLI reads
your recent workflow runs and shows the real numbers, next to what the same
jobs would cost with per-second billing.

```bash
npx @solvelang/ci-check your-org/your-repo
npx @solvelang/ci-check your-org/your-repo --days 90
npx @solvelang/ci-check your-org/your-repo --markdown   # paste into a PR
npx @solvelang/ci-check your-org/your-repo --json
```

Example output:

```
CI cost check — acme/app (last 30 days)
  Workflow runs scanned:        412
  Completed jobs estimated:     1,930
  Actual run time:              3,214.55 min
  GitHub billed time:           4,102 min  (each job rounded up to a whole minute)
  Rounding waste:               21.6% of billed minutes never ran
  GitHub cost:                  $24.61  (standard runners: Linux $0.006, Windows $0.010, macOS $0.062 /min)
  SolveLang cost:               $12.86  (per-second at $0.004/min, 10s minimum per job)
  Savings:                      $11.75 (47.7%)
  Excluded (not estimated): none
  SolveLang includes 300 free minutes to start: https://solve-lang.com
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
  in the last `--days` days (default 30, capped at 1,000 runs — the output
  says so if the cap is hit).
- **GitHub cost**: per job, `ceil(seconds / 60)` billed minutes × the
  standard-runner rate for its OS, from the job's labels:
  Linux **$0.006/min**, Windows **$0.010/min**, macOS **$0.062/min**
  (2026 GitHub-hosted standard runner rates, checked 2026-12-24 against
  GitHub's Actions billing documentation:
  <https://docs.github.com/en/billing/reference/actions-runner-pricing>).
- **SolveLang cost**: per-second at **$0.004/min** with a **10-second
  minimum** per job: `sum(max(seconds, 10)) / 60 × 0.004`.
- **Rounding waste**: share of billed minutes that were never run,
  `(billed − actual) / billed`.
- **Excluded, counted and named, never guessed**: self-hosted jobs,
  larger/ARM/GPU runners (different GitHub rates), and jobs whose runner
  OS can't be determined from labels.

Estimates use standard-runner list prices. They don't model included
minutes in your GitHub plan, discounts, storage, or larger-runner rates —
if your plan's included minutes cover your usage, your GitHub bill may
already be $0 and this shows the list-price value of the rounding instead.

## SolveLang

Per-second CI billing, 300 free minutes to start:
<https://solve-lang.com>

MIT licensed. Source: <https://github.com/saiidz/solvelang> (`packages/ci-check`).
