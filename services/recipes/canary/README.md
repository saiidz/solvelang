# Fix-dispatch canary

`fix-dispatch-canary.sh` is the permanent health probe for the recipes
fix leg — the path a Repo Fix Audit fix PR travels:

```
recipes service ──POST /recipes/fix-dispatch──▶ MGOV ──GitHub App
installation token──▶ PR opened as solvelang-process-solution[bot]
```

## Why it exists

On Nov 30, 2026 the leg was down for hours: every dispatch returned
MGOV `502 github_api_error` (GitHub rejecting the Process Solution
App's installation-token calls) while MGOV `/health` stayed green and
the check leg kept producing graded reports. Two seeded fix dispatches
failed with no PR and no alarm anywhere. The outage later healed on
its own — the same signature as a transient outage on Nov 29, 2026 —
but "self-healed eventually" is not a state a paid product can ship
on. This probe makes the leg's state visible *before* a customer run
finds it down.

## Tiers

| Tier | What it proves | Cost |
|---|---|---|
| `probe` (default) | MGOV is up **and** MGOV can mint a Process Solution App installation token and read the installation's repositories with it — the exact token path that failed | two HTTP calls, no writes |
| `full` | Everything in `probe`, plus a real end-to-end dispatch: a license-header defect is seeded on the fixture repo (`saiidz/solvelang-recipes-proof`), the production recipes service dispatches the fix, and the canary asserts a PR authored by `solvelang-process-solution[bot]` opens carrying the restored header. The seed is then reverted, the PR closed, and its branch deleted | one fixture commit + revert, one opened-and-closed PR |

## Schedule (production host)

```
*/30 * * * *  flock -n /root/recipes-canary/canary.lock services/recipes/canary/fix-dispatch-canary.sh
7 12 * * *    flock -n /root/recipes-canary/canary.lock services/recipes/canary/fix-dispatch-canary.sh full
```

(probe every 30 minutes; full end-to-end daily at 12:07 UTC.)

## Reading the result

Every run rewrites `/root/recipes-canary/status.json`:

```json
{ "checkedAt": "<iso8601>", "tier": "probe|full", "ok": true, "detail": "..." }
```

and appends one line to `/root/recipes-canary/canary.log`.

**A red status (`ok: false`) means the fix leg is down: do not sell or
deliver a Repo Fix Audit fix PR until it is green again.** The check
leg (graded reports) may still work — reports and fixes are separate
legs, and only this probe speaks for the fix leg.

## Configuration

All settings are environment variables with production defaults —
MGOV base URL, token *file* paths (tokens are never printed or passed
on the command line), the installation id, the fixture repo and its
checkout, and the status/log paths. See the header comment in
`fix-dispatch-canary.sh` for the full list.
