# SolveLang — Pricing

All prices as published on solve-lang.com. Last verified against the live site: December 24, 2026.

## CI runner minutes

Billing is metered per second, with a 10-second minimum per job. No per-minute rounding. Trial: 300 free Standard minutes, once per GitHub account.

### Standard minutes — $0.004 per minute (2-vCPU-class machines)

| Minutes | Price |
|---|---|
| 5,000 | $20 |
| 25,000 | $100 |
| 100,000 | $400 |

### High-Power minutes (16-vCPU-class machines)

| Minutes | Price |
|---|---|
| 1,000 | $80 |
| 2,000 | $140 |
| 3,000 | $192 |
| 4,000 | $236 |
| 5,000 | $275 |
| 6,000 | $306 |
| 7,000 | $336 |
| 8,000 | $360 |
| 9,000 | $382.50 |
| 10,000 | $400 |

### Premium minutes — $0.50 per minute (96-vCPU-class machines)

Packs from 5,000 minutes ($2,500) to 100,000 minutes ($50,000), priced linearly at $0.50 per minute.

Work that starts on guaranteed On-demand capacity consumes minutes at 2×. Optional Speed Lane Cache: 10 GB colocated cache beside High-Power machines, $2 per month.

Source: https://www.solve-lang.com/pricing/ and https://www.solve-lang.com/services/

## AI PR verification

- Public repositories: free.
- Pilot: $900 one-time, up to 200 PR checks.
- Starter: $100 per month.
- Team: $200 per month.
- Scale: $400 per month.

Source: https://www.solve-lang.com/pricing/

## Merge Governance

Priced per developer. Enable self-serve in the Live Center; assisted onboarding available.

- Indie: $19 per developer per month.
- Regular: $20 per developer per month ($240 per year).
- Plus: $50 per developer per month ($600 per year).

Source: https://www.solve-lang.com/pricing/

## Team Context

Hosted Solve Context for a team: $8 per active seat per month. Billing counts active members only; the owner counts as a seat.

Source: https://www.solve-lang.com/pricing/

## API plans

Monthly weighted-credit plans for the SolveLang API.

- Developer: $49 per month — 1,000 weighted credits per month, 2 active API keys.
- Pro: $199 per month — 10,000 weighted credits per month, 3 active API keys.
- Business: $699 per month — 50,000 weighted credits per month, 5 active API keys.

Source: https://www.solve-lang.com/services/

## Fixed-scope services

- Repo Fix Audit: $399 one-time for one JavaScript/TypeScript repository (graded findings report plus one deterministic autofix pull request).

Source: https://www.solve-lang.com/repo-fix-audit/

## Free tools

- CI Bill Check (free): https://www.solve-lang.com/ci-bill-check/ — prices a public repository's real workflow runs under GitHub's per-minute billing and SolveLang's per-second metering.
- Repo Security Scan (free): https://www.solve-lang.com/security-scan/ — read-only security posture scan of any public repository with graded findings.
- Verification Backtest (free): https://www.solve-lang.com/verification/backtest/ — replay SolveLang Verification over a public repository's 10 most recent merged pull requests.
