// Run findings — the normalized finding list stored on every audit
// run record (Slice 3, Leg 1).
//
// Sources:
//   - the receipt's graded findings ({label, text, provenance} — see
//     site/app/change-impact-receipt/core/receipt.ts), classified to
//     a stable rule slug from their text so the same kind of finding
//     is recognizable across runs (dismissal learning keys on this);
//   - the PR Gate policy verdicts (gateResult.policy.evaluation
//     .verdicts[] = {rule, status, detail}), which already carry a
//     rule name.
//
// A finding's identity for dismissal purposes is findingKey(): the
// rule plus the single file it honestly attributes to (or ""). Only
// the protected-paths verdict yields an honest path — its detail
// names the violating files ("Changed protected path(s): a, b.").
// Receipt findings carry no single-file attribution, so their path
// stays null rather than being guessed.

export function findingKey({ rule, path: findingPath }) {
  return `${rule}|${findingPath ?? ""}`;
}

function slugify(text) {
  const slug = String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return slug || "finding";
}

// Classifies a receipt finding's text to a stable rule slug. The
// explicit prefixes are the receipt builder's real text shapes
// (receipt.ts section comments: state, mergeability, CI, reviews,
// tests, gate / blast radius, runtime); anything unrecognized falls
// back to a slug of the text's first clause.
export function classifyFindingText(text) {
  if (typeof text !== "string" || text === "") return "finding";
  if (text.startsWith("No tests in the diff:")) return "no-tests-in-diff";
  if (text.includes("PR Gate policy")) return "pr-gate-policy";
  if (text.startsWith("No CI evidence exists")) return "ci-evidence";
  // State / staleness.
  if (text.startsWith("Base comparison:") || text.startsWith("Base drift was not checked")) {
    return "base-comparison";
  }
  // Mergeability.
  if (
    text.startsWith("The PR is reported not mergeable") ||
    text.startsWith("The PR is reported mergeable") ||
    text.startsWith("Mergeable / conflict status is not established")
  ) {
    return "mergeability";
  }
  // CI evidence.
  if (
    text.startsWith("CI is ") ||
    text.startsWith("CI has ") ||
    text.startsWith("CI state on the head")
  ) {
    return "ci-state";
  }
  // Review evidence.
  if (
    text.startsWith("No review exists") ||
    text.startsWith("Changes were requested") ||
    text.startsWith("Review record as read")
  ) {
    return "review-evidence";
  }
  // Tests in the diff (the no-tests case is pinned above).
  if (text.startsWith("The diff touches")) return "tests-in-diff";
  // PR Gate route.
  if (text.includes("PR Gate / context-index route")) return "pr-gate-route";
  // Blast radius / affected validations.
  if (text.includes("Blast radius")) return "blast-radius";
  // Runtime behaviour.
  if (text.startsWith("Runtime behaviour")) return "runtime-behaviour";
  const firstClause = text.split(/[:.]/)[0] ?? "";
  return slugify(firstClause);
}

// The protected-paths detail names the violating files; the first
// one is the finding's honest path attribution (the same regex the
// verdict layer uses for annotations).
function protectedPathFromDetail(detail) {
  if (typeof detail !== "string") return null;
  const match = detail.match(/^Changed protected path\(s\): (.+)\.$/);
  if (!match) return null;
  const first = match[1].split(", ").map((entry) => entry.trim()).filter(Boolean)[0];
  return first ?? null;
}

export function collectRunFindings({ receipt, gateResult } = {}) {
  const findings = [];
  for (const finding of receipt?.findings ?? []) {
    findings.push({
      label: finding.label,
      rule: classifyFindingText(finding.text),
      path: null,
      text: finding.text,
      source: "receipt",
    });
  }
  const verdicts = gateResult?.policy?.evaluation?.verdicts ?? [];
  for (const verdict of verdicts) {
    findings.push({
      label: verdict.status === "fail" ? "failed" : verdict.status === "pass" ? "verified" : "unverified",
      rule: verdict.rule,
      path: verdict.rule === "protected-paths" ? protectedPathFromDetail(verdict.detail) : null,
      text:
        `PR Gate policy rule ${verdict.rule}: ${verdict.status}.` +
        (verdict.detail ? ` ${verdict.detail}` : ""),
      source: "policy",
    });
  }
  return findings;
}

// --- Dismissal learning (Slice 3, item 4) ---
//
// Dismissals live in the audit store as events of kind "dismissal"
// carrying the findingKey they address. Learning from them is
// deliberately narrow (plan a5/M9): a dismissal is RECORDED and
// SHOWN, it feeds per-repo noise tuning through annotation levels,
// and it NEVER changes a finding's grade or suppresses failed
// evidence. The helpers below are the whole mechanism: count the
// dismissals per finding key, and annotate findings with their
// dismissal state for the receipt history.

export function countDismissals(events) {
  const counts = new Map();
  for (const event of events ?? []) {
    if (!event || event.kind !== "dismissal" || typeof event.findingKey !== "string") {
      continue;
    }
    counts.set(event.findingKey, (counts.get(event.findingKey) ?? 0) + 1);
  }
  return counts;
}

// Returns copies of the findings with a `dismissal` field: null when
// the finding was never dismissed, otherwise { count, lastReason,
// lastActor, lastAt } taken from the most recent dismissal event for
// the finding's key. The finding's label (its grade) and every other
// field pass through untouched.
export function attachDismissals(findings, events) {
  const latest = new Map();
  const counts = countDismissals(events);
  for (const event of events ?? []) {
    if (!event || event.kind !== "dismissal" || typeof event.findingKey !== "string") {
      continue;
    }
    const previous = latest.get(event.findingKey);
    if (!previous || String(event.storedAt ?? "") >= String(previous.storedAt ?? "")) {
      latest.set(event.findingKey, event);
    }
  }
  return (findings ?? []).map((finding) => {
    const key = findingKey(finding);
    const event = latest.get(key);
    if (!event) return { ...finding, dismissal: null };
    return {
      ...finding,
      dismissal: {
        count: counts.get(key) ?? 1,
        lastReason: event.reason ?? null,
        lastActor: event.actor ?? null,
        lastAt: event.storedAt ?? null,
      },
    };
  });
}
