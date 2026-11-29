// Audit-log export (Slice 3, item 2) — the verification audit trail
// as a downloadable, reconcilable document.
//
// Every run record carries the MGOV governance decision id it was
// dual-written with (audit-store.js), and that id is the 1:1
// reconciliation key against the governance decision log: the export
// lists every run with its decision id and states plainly how many
// runs have one and how many do not, so an exporter can prove the
// two logs describe the same history — or see exactly where they
// do not. Pure builder; the HTTP route lives in server.js.

function byStoredAt(a, b) {
  return String(a?.storedAt ?? "").localeCompare(String(b?.storedAt ?? ""));
}

export function buildAuditExport({ repo, runs = [], events = [], generatedAt }) {
  const sortedRuns = [...runs].sort(byStoredAt);
  const sortedEvents = [...events].sort(byStoredAt);
  const decisionIds = [];
  let runsWithDecisionId = 0;
  for (const run of sortedRuns) {
    if (run && typeof run.decisionId === "string" && run.decisionId !== "") {
      runsWithDecisionId += 1;
      if (!decisionIds.includes(run.decisionId)) {
        decisionIds.push(run.decisionId);
      }
    }
  }
  return {
    schema: "solvelang.verification.audit-export.v1",
    repo,
    generatedAt: generatedAt ?? null,
    runs: sortedRuns,
    events: sortedEvents,
    reconciliation: {
      runCount: sortedRuns.length,
      runsWithDecisionId,
      runsWithoutDecisionId: sortedRuns.length - runsWithDecisionId,
      decisionIds,
      eventCount: sortedEvents.length,
      dismissalCount: sortedEvents.filter(
        (event) => event?.kind === "dismissal"
      ).length,
    },
  };
}
