// Trust surfaces (Slice 3, items 3 + 5) — the public false-label
// ledger and the per-repo analytics dashboard, both generated from
// the audit store and nothing else. No hand edits: every number on
// these pages is derived from recorded runs and events by the pure
// functions below, and the dashboard's figures reconcile with the
// audit export (src/export.js) for the same window because both
// read the same records.
//
// The ledger is the honesty instrument: findings graded, and the
// labels later proven wrong — with their corrections — published,
// never hidden. A label is "proven wrong" two ways, both recorded:
//   - a correction event in the audit log (a reviewer or the owner
//     records that a specific finding's label was wrong, with the
//     corrected label and the reason), or
//   - a later run on the same pull request grading the same finding
//     (same rule + path key) with a different label — the service's
//     own later evidence superseding its earlier label.
// A corrected "verified" label is a false-verified breach and is
// counted at the top of the page, not buried.
//
// Cost per verified PR is deliberately ABSENT: Slice 2's pricing
// measurement requires a cost table over >=100 real runs, and that
// table is not met yet, so the dashboard states the position
// instead of printing a figure.

import { findingKey } from "./findings.js";

function byStoredAt(a, b) {
  return String(a?.storedAt ?? "").localeCompare(String(b?.storedAt ?? ""));
}

export function deriveCorrections({ runs = [], events = [] } = {}) {
  const corrections = [];
  for (const event of events) {
    if (!event || event.kind !== "correction") continue;
    corrections.push({
      repo: event.repo ?? null,
      pr: event.pr ?? null,
      findingKey: event.findingKey ?? null,
      originalLabel: event.originalLabel ?? null,
      correctedLabel: event.correctedLabel ?? null,
      reason: event.reason ?? null,
      source: "recorded",
      at: event.storedAt ?? null,
    });
  }
  // Cross-run label flips on the same PR: group findings by
  // (repo, pr, findingKey) in stored order and record each change.
  const groups = new Map();
  for (const run of [...runs].sort(byStoredAt)) {
    for (const finding of run?.findings ?? []) {
      const key = `${run.repo}#${run.pr}|${findingKey(finding)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ run, finding });
    }
  }
  for (const entries of groups.values()) {
    for (let i = 1; i < entries.length; i += 1) {
      const prev = entries[i - 1].finding;
      const curr = entries[i].finding;
      if (prev.label !== curr.label) {
        corrections.push({
          repo: entries[i].run.repo ?? null,
          pr: entries[i].run.pr ?? null,
          findingKey: findingKey(curr),
          originalLabel: prev.label,
          correctedLabel: curr.label,
          reason:
            "A later run on the same pull request graded this finding differently; the later evidence supersedes the earlier label.",
          source: "rerun",
          at: entries[i].run.storedAt ?? null,
        });
      }
    }
  }
  return corrections.sort((a, b) =>
    String(a.at ?? "").localeCompare(String(b.at ?? ""))
  );
}

export function deriveFalseLabelLedger({ repo, runs = [], events = [] } = {}) {
  const byLabel = { verified: 0, failed: 0, unverified: 0 };
  let findingsGraded = 0;
  for (const run of runs) {
    for (const finding of run?.findings ?? []) {
      findingsGraded += 1;
      if (Object.hasOwn(byLabel, finding.label)) {
        byLabel[finding.label] += 1;
      }
    }
  }
  const corrections = deriveCorrections({ runs, events }).filter(
    (correction) => correction.repo === repo
  );
  return {
    repo,
    runCount: runs.length,
    findingsGraded,
    byLabel,
    corrections,
    falseVerifiedCount: corrections.filter(
      (correction) => correction.originalLabel === "verified"
    ).length,
  };
}

export function deriveAnalytics({ repo, runs = [], events = [] } = {}) {
  const sorted = [...runs].sort(byStoredAt);
  const byDay = new Map();
  const failingRules = new Map();
  let totalFindings = 0;
  let dismissedFindings = 0;
  for (const run of sorted) {
    const day = String(run?.storedAt ?? "").slice(0, 10) || "unknown";
    if (!byDay.has(day)) {
      byDay.set(day, { day, verified: 0, failed: 0, unverified: 0 });
    }
    const bucket = byDay.get(day);
    bucket.verified += run?.grading?.verified ?? 0;
    bucket.failed += run?.grading?.failed ?? 0;
    bucket.unverified += run?.grading?.unverified ?? 0;
    for (const finding of run?.findings ?? []) {
      totalFindings += 1;
      if (finding.dismissal) dismissedFindings += 1;
      if (finding.label === "failed") {
        failingRules.set(
          finding.rule,
          (failingRules.get(finding.rule) ?? 0) + 1
        );
      }
    }
  }
  const dismissalEvents = events.filter(
    (event) => event?.kind === "dismissal"
  ).length;
  return {
    repo,
    runCount: sorted.length,
    gradesOverTime: [...byDay.values()],
    topFailingRules: [...failingRules.entries()]
      .map(([rule, count]) => ({ rule, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    dismissals: {
      events: dismissalEvents,
      dismissedFindings,
      totalFindings,
      rate:
        totalFindings > 0
          ? Math.round((dismissedFindings / totalFindings) * 1000) / 1000
          : 0,
    },
    // Absent on purpose — see the header. Null, never a figure.
    costPerVerifiedPr: null,
  };
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const PAGE_CSS =
  "body{font-family:system-ui,sans-serif;margin:2rem auto;max-width:52rem;padding:0 1rem;line-height:1.5;color:#111}" +
  "table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:.35rem .5rem;text-align:left}" +
  "h1{font-size:1.4rem}h2{font-size:1.1rem;margin-top:2rem}.muted{color:#555}";

export function renderLedgerPage(ledger) {
  const rows = ledger.corrections
    .map(
      (c) =>
        `<tr><td>${esc(c.at)}</td><td>#${esc(c.pr)}</td><td>${esc(c.findingKey)}</td>` +
        `<td>${esc(c.originalLabel)} → ${esc(c.correctedLabel)}</td><td>${esc(c.source)}</td><td>${esc(c.reason)}</td></tr>`
    )
    .join("\n");
  return [
    "<!doctype html>",
    `<html><head><meta charset="utf-8"><title>False-label ledger — ${esc(ledger.repo)}</title><style>${PAGE_CSS}</style></head><body>`,
    `<h1>False-label ledger — ${esc(ledger.repo)}</h1>`,
    `<p>Generated from the verification audit log. No hand edits.</p>`,
    `<p>Runs recorded: <strong>${ledger.runCount}</strong> · Findings graded: <strong>${ledger.findingsGraded}</strong> ` +
      `(verified ${ledger.byLabel.verified} · failed ${ledger.byLabel.failed} · unverified ${ledger.byLabel.unverified})</p>`,
    `<p>Labels later proven wrong: <strong>${ledger.corrections.length}</strong> · ` +
      `False "verified" labels: <strong>${ledger.falseVerifiedCount}</strong></p>`,
    "<h2>Corrections</h2>",
    ledger.corrections.length > 0
      ? `<table><tr><th>When</th><th>PR</th><th>Finding</th><th>Label</th><th>Source</th><th>Reason</th></tr>${rows}</table>`
      : '<p class="muted">No corrections recorded for this repository.</p>',
    "</body></html>",
  ].join("\n");
}

export function renderAnalyticsPage(analytics) {
  const gradeRows = analytics.gradesOverTime
    .map(
      (g) =>
        `<tr><td>${esc(g.day)}</td><td>${g.verified}</td><td>${g.failed}</td><td>${g.unverified}</td></tr>`
    )
    .join("\n");
  const ruleRows = analytics.topFailingRules
    .map((r) => `<tr><td>${esc(r.rule)}</td><td>${r.count}</td></tr>`)
    .join("\n");
  return [
    "<!doctype html>",
    `<html><head><meta charset="utf-8"><title>Verification analytics — ${esc(analytics.repo)}</title><style>${PAGE_CSS}</style></head><body>`,
    `<h1>Verification analytics — ${esc(analytics.repo)}</h1>`,
    `<p>Runs recorded: <strong>${analytics.runCount}</strong>. Figures derive from the audit log and reconcile with the audit export for the same window.</p>`,
    "<h2>Grades over time</h2>",
    `<table><tr><th>Day</th><th>Verified</th><th>Failed</th><th>Unverified</th></tr>${gradeRows}</table>`,
    "<h2>Top failing rules</h2>",
    analytics.topFailingRules.length > 0
      ? `<table><tr><th>Rule</th><th>Failed findings</th></tr>${ruleRows}</table>`
      : '<p class="muted">No failed findings recorded.</p>',
    "<h2>Dismissals</h2>",
    `<p>Dismissal events: <strong>${analytics.dismissals.events}</strong> · Findings carrying a dismissal: <strong>${analytics.dismissals.dismissedFindings}</strong> of ${analytics.dismissals.totalFindings} (rate ${analytics.dismissals.rate}).</p>`,
    "<h2>Cost per verified PR</h2>",
    '<p class="muted">Not published yet: the cost basis requires a measured table over at least 100 real runs, which is not met. No figure is shown rather than an unmeasured one.</p>',
    "</body></html>",
  ].join("\n");
}
