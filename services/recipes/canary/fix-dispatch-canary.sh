#!/usr/bin/env bash
# Fix-dispatch canary — Recipes (B1 health probe).
#
# The recipes fix leg (recipes service -> MGOV POST /recipes/fix-dispatch
# -> PR opened as solvelang-process-solution[bot]) failed silently once
# already: on Nov 30, 2026 every dispatch returned MGOV 502
# github_api_error for hours (GitHub rejecting the Process Solution
# App's installation-token calls) while MGOV /health stayed 200. This
# canary makes a down fix leg VISIBLE before a customer hits it.
#
# Tiers:
#   probe (default) — cheap, safe to run often:
#       1. MGOV GET /health
#       2. MGOV GET /apps/product/installations/<id>/repositories
#          (mints a fresh installation token inside MGOV and reads the
#          installation's repos with it — the exact token path whose
#          failure took the fix leg down)
#   full — everything in probe, PLUS a real end-to-end fix dispatch:
#       seeds a license-header defect on the fixture repo, flips
#       license-headers to fix mode, dispatches the fix through the
#       production recipes service, and asserts that a PR authored by
#       solvelang-process-solution[bot] opens carrying the restored
#       header. Cleanup (always, via trap): revert the seed commit,
#       close the canary PR, delete its branch.
#
# Every run appends one line to the log file and rewrites the status
# file (JSON: checkedAt, tier, ok, detail). A red status means: do not
# sell or deliver a Repo Fix Audit fix PR until it is green again.
#
# Configuration (environment; defaults are the production wiring):
#   MGOV_BASE                  https://2l346svz17.execute-api.us-east-2.amazonaws.com
#   MGOV_ADMIN_TOKEN_FILE      /root/mgov-new-admin-token.txt
#   RECIPES_BASE               http://127.0.0.1:18099
#   RECIPES_ADMIN_TOKEN_FILE   /root/recipes-run-20261129/admin.token
#   CANARY_INSTALLATION_ID     182088702 (Process Solution App, saiidz)
#   CANARY_FIXTURE_REPO        saiidz/solvelang-recipes-proof
#   CANARY_FIXTURE_DIR         /root/recipes-fixture-seed-20261129
#   CANARY_TARGET_FILE         src/compliant-a.js
#   CANARY_STATUS_FILE         /root/recipes-canary/status.json
#   CANARY_LOG_FILE            /root/recipes-canary/canary.log
#
# Exit code: 0 = leg healthy, 1 = leg down (see status file detail).
# Tokens are read from files and never printed.

set -u

MGOV_BASE="${MGOV_BASE:-https://2l346svz17.execute-api.us-east-2.amazonaws.com}"
MGOV_ADMIN_TOKEN_FILE="${MGOV_ADMIN_TOKEN_FILE:-/root/mgov-new-admin-token.txt}"
RECIPES_BASE="${RECIPES_BASE:-http://127.0.0.1:18099}"
RECIPES_ADMIN_TOKEN_FILE="${RECIPES_ADMIN_TOKEN_FILE:-/root/recipes-run-20261129/admin.token}"
CANARY_INSTALLATION_ID="${CANARY_INSTALLATION_ID:-182088702}"
CANARY_FIXTURE_REPO="${CANARY_FIXTURE_REPO:-saiidz/solvelang-recipes-proof}"
CANARY_FIXTURE_DIR="${CANARY_FIXTURE_DIR:-/root/recipes-fixture-seed-20261129}"
CANARY_TARGET_FILE="${CANARY_TARGET_FILE:-src/compliant-a.js}"
CANARY_STATUS_FILE="${CANARY_STATUS_FILE:-/root/recipes-canary/status.json}"
CANARY_LOG_FILE="${CANARY_LOG_FILE:-/root/recipes-canary/canary.log}"
EXPECTED_AUTHOR="solvelang-process-solution[bot]"
TIER="probe"
[ "${1:-}" = "full" ] && TIER="full"

mkdir -p "$(dirname "$CANARY_STATUS_FILE")" "$(dirname "$CANARY_LOG_FILE")"

write_status() {
  # $1 = ok (true/false), $2 = detail
  local tmp="${CANARY_STATUS_FILE}.tmp"
  python3 - "$CANARY_STATUS_FILE" "$TIER" "$1" "$2" <<'PYEOF'
import json, sys, datetime
path, tier, ok, detail = sys.argv[1], sys.argv[2], sys.argv[3] == "true", sys.argv[4]
payload = {
    "checkedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "tier": tier,
    "ok": ok,
    "detail": detail,
}
with open(path + ".tmp", "w") as fh:
    json.dump(payload, fh, indent=2)
    fh.write("\n")
import os
os.replace(path + ".tmp", path)
PYEOF
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) tier=${TIER} ok=$1 detail=$2" >> "$CANARY_LOG_FILE"
}

fail() {
  write_status false "$1"
  echo "CANARY DOWN: $1" >&2
  exit 1
}

[ -r "$MGOV_ADMIN_TOKEN_FILE" ] || fail "mgov admin token file unreadable: $MGOV_ADMIN_TOKEN_FILE"
MGOV_TOKEN="$(cat "$MGOV_ADMIN_TOKEN_FILE")"

# --- Tier: probe -----------------------------------------------------
health_code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$MGOV_BASE/health" || echo 000)"
[ "$health_code" = "200" ] || fail "MGOV /health returned HTTP $health_code"

repos_json="$(curl -s --max-time 60 -H "x-admin-token: $MGOV_TOKEN" \
  "$MGOV_BASE/apps/product/installations/$CANARY_INSTALLATION_ID/repositories" || echo '')"
echo "$repos_json" | python3 -c '
import json, sys
try:
    payload = json.load(sys.stdin)
except Exception:
    sys.exit(1)
repos = payload.get("repositories") or []
sys.exit(0 if any(r.get("fullName") for r in repos) else 1)
' || fail "MGOV installation repositories probe failed (token mint or GitHub read rejected)"

if [ "$TIER" = "probe" ]; then
  write_status true "mgov healthy; installation token mint + repository read OK"
  echo "CANARY OK (probe)"
  exit 0
fi

# --- Tier: full ------------------------------------------------------
[ -r "$RECIPES_ADMIN_TOKEN_FILE" ] || fail "recipes admin token file unreadable: $RECIPES_ADMIN_TOKEN_FILE"
RECIPES_TOKEN="$(cat "$RECIPES_ADMIN_TOKEN_FILE")"
[ -d "$CANARY_FIXTURE_DIR/.git" ] || fail "fixture checkout missing: $CANARY_FIXTURE_DIR"

export HOME="${HOME:-/root}"
export GH_REPO="$CANARY_FIXTURE_REPO"
SEED_SHA=""
PR_NUMBER=""
BRANCH_NAME=""

cleanup() {
  # Best-effort, always: close the canary PR, delete its branch,
  # revert the seed commit so the fixture returns to its clean state.
  if [ -n "$PR_NUMBER" ]; then
    gh api -X PATCH "repos/$CANARY_FIXTURE_REPO/pulls/$PR_NUMBER" -f state=closed >/dev/null 2>&1 || true
  fi
  if [ -n "$BRANCH_NAME" ]; then
    gh api -X DELETE "repos/$CANARY_FIXTURE_REPO/git/refs/heads/$BRANCH_NAME" >/dev/null 2>&1 || true
  fi
  if [ -n "$SEED_SHA" ]; then
    ( cd "$CANARY_FIXTURE_DIR" && git revert --no-edit "$SEED_SHA" >/dev/null 2>&1 && git push -q origin main >/dev/null 2>&1 ) || true
  fi
}
trap cleanup EXIT

cd "$CANARY_FIXTURE_DIR" || fail "cannot cd to fixture checkout"
git fetch -q origin || fail "fixture fetch failed"
git reset -q --hard origin/main || fail "fixture reset failed"

# Seed: strip the license header from the target file and flip the
# license-headers recipe to fix mode (restored by the cleanup revert).
python3 - "$CANARY_TARGET_FILE" <<'PYEOF' || fail "seed edit failed"
import json, sys
target = sys.argv[1]
lines = open(target).read().split("\n")
assert lines[0].startswith("// Copyright"), "target file head is not the expected header"
open(target, "w").write("\n".join(lines[2:]).lstrip("\n"))
cfg_path = ".github/solvelang-recipes.json"
cfg = json.load(open(cfg_path))
cfg["recipes"]["license-headers"]["options"]["mode"] = "fix"
with open(cfg_path, "w") as fh:
    json.dump(cfg, fh, indent=2)
    fh.write("\n")
PYEOF

git add -A || fail "seed stage failed"
git -c user.name="SolveLang Canary" -c user.email="hello@solve-lang.com" \
  commit -q -m "CANARY SEED: strip license header; license-headers to fix mode" || fail "seed commit failed"
git push -q origin main || fail "seed push failed"
SEED_SHA="$(git rev-parse HEAD)"

response="$(curl -s --max-time 120 -X POST "$RECIPES_BASE/dispatch/manual" \
  -H 'content-type: application/json' -H "x-admin-token: $RECIPES_TOKEN" \
  -d "{\"repo\":\"$CANARY_FIXTURE_REPO\",\"recipeId\":\"license-headers\",\"baseSha\":\"$SEED_SHA\"}" || echo '')"
RUN_ID="$(echo "$response" | python3 -c '
import json, sys
try:
    payload = json.load(sys.stdin)
except Exception:
    sys.exit(1)
rid = (payload.get("record") or {}).get("id")
print(rid if rid else "")
' || true)"
[ -n "$RUN_ID" ] || fail "recipes dispatch returned no run record"
BRANCH_NAME="solvelang-recipes/license-headers/${RUN_ID:0:8}"

pr_json=""
for _ in 1 2 3 4 5 6; do
  pr_json="$(gh api "repos/$CANARY_FIXTURE_REPO/pulls?head=saiidz:$BRANCH_NAME" 2>/dev/null || echo '')"
  count="$(echo "$pr_json" | python3 -c '
import json, sys
try:
    print(len(json.load(sys.stdin)))
except Exception:
    print(0)
' || echo 0)"
  [ "$count" != "0" ] && break
  sleep 5
done
[ "$count" != "0" ] || fail "fix dispatch opened no PR (run $RUN_ID) — the fix leg is down"

PR_NUMBER="$(echo "$pr_json" | python3 -c '
import json, sys
print(json.load(sys.stdin)[0]["number"])
')"
author="$(echo "$pr_json" | python3 -c '
import json, sys
print(json.load(sys.stdin)[0]["user"]["login"])
')"
[ "$author" = "$EXPECTED_AUTHOR" ] || fail "canary PR #$PR_NUMBER author is $author, expected $EXPECTED_AUTHOR"

files_json="$(gh api "repos/$CANARY_FIXTURE_REPO/pulls/$PR_NUMBER/files" 2>/dev/null || echo '[]')"
echo "$files_json" | python3 -c '
import json, sys
files = json.load(sys.stdin)
target = "'"$CANARY_TARGET_FILE"'"
match = [f for f in files if f.get("filename") == target and "Copyright" in (f.get("patch") or "")]
sys.exit(0 if match else 1)
' || fail "canary PR #$PR_NUMBER does not restore the header on $CANARY_TARGET_FILE"

write_status true "full dispatch OK: PR #$PR_NUMBER by $EXPECTED_AUTHOR restored the seeded header defect (run $RUN_ID)"
echo "CANARY OK (full): PR #$PR_NUMBER"
# Cleanup runs via the EXIT trap.
exit 0
