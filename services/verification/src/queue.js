// Merge-queue honesty mode (Slice 3, item 1) — pure helpers.
//
// Per-PR verification grades each pull request's own head. A merge
// queue lands a COMBINED tree no per-PR run ever saw, and per-PR
// green says nothing about it: two changes that are each fine alone
// can break together. The queue run (runner.js runQueueVerification)
// grades the combined tree itself, and its receipt says plainly —
// in the text below — when every per-PR check was green but the
// combined tree had never been verified, and what its own grading
// found.
//
// The trigger is GitHub's merge_group webhook event
// (checks_requested): the payload's merge_group object carries the
// group's head_sha (the combined tree) and base_sha, and its
// head_ref names the queued pull request(s).

export function parseMergeGroupTrigger(payload) {
  if (!payload || payload.action !== "checks_requested") return null;
  const group = payload.merge_group;
  if (!group || typeof group.head_sha !== "string" || typeof group.base_sha !== "string") {
    return null;
  }
  const repository = payload.repository;
  if (!repository?.name || !repository?.owner?.login) return null;
  const prNumbers = [];
  const ref = typeof group.head_ref === "string" ? group.head_ref : "";
  for (const match of ref.matchAll(/pr-(\d+)-/g)) {
    const n = Number(match[1]);
    if (Number.isSafeInteger(n) && !prNumbers.includes(n)) prNumbers.push(n);
  }
  return {
    owner: repository.owner.login,
    repo: repository.name,
    installationId: payload.installation?.id ?? null,
    headSha: group.head_sha,
    baseSha: group.base_sha,
    headRef: ref,
    prNumbers,
  };
}

// The gate-route shape computeBlocking consumes, derived from the
// gate CLI's result document for the combined tree (no PR collector
// is involved in a queue run — there is no single PR to collect).
export function buildQueueGateRoute(gateResult) {
  if (!gateResult) return { status: "failed", summary: null };
  const verdicts = gateResult.policy?.evaluation?.verdicts ?? [];
  return {
    status: "ran",
    summary: {
      policyPassed: !verdicts.some((verdict) => verdict.status === "fail"),
      policyVerdicts: verdicts.map((verdict) => ({
        rule: verdict.rule,
        status: verdict.status,
      })),
      integrityVerified: gateResult.integrity?.verified !== false,
    },
  };
}

export function gradeFindings(findings) {
  const grading = { verified: 0, failed: 0, unverified: 0 };
  for (const finding of findings ?? []) {
    if (Object.hasOwn(grading, finding.label)) grading[finding.label] += 1;
  }
  return grading;
}

// The queue receipt text. perPrReceipts: [{ pr, conclusion|null }]
// read from the audit store — the latest recorded run per queued PR.
export function composeQueueReceipt({
  prNumbers = [],
  perPrReceipts = [],
  grading,
  blocked,
  reasons = [],
  findings = [],
  mode,
}) {
  const lines = [];
  lines.push("## SolveLang Verification — merge queue");
  lines.push("");
  lines.push(
    "This check grades the **combined tree** this merge group would land. " +
      "Per-pull-request verification grades each PR's own head only; the combined tree is a different tree that no per-PR run has seen."
  );
  lines.push("");
  lines.push("Per-pull-request verification on record:");
  if (perPrReceipts.length === 0) {
    lines.push("- No per-PR verification runs are on record for this group.");
  }
  for (const entry of perPrReceipts) {
    lines.push(
      entry.conclusion
        ? `- PR #${entry.pr}: latest recorded conclusion — ${entry.conclusion}.`
        : `- PR #${entry.pr}: no verification run on record.`
    );
  }
  lines.push("");
  lines.push(
    `Combined-tree graded findings: **${grading.verified} verified · ${grading.failed} failed · ${grading.unverified} unverified** (falseVerifiedLabel: false). Mode: \`${mode}\`.`
  );
  const allPerPrGreen =
    perPrReceipts.length > 0 &&
    perPrReceipts.every((entry) => entry.conclusion === "success");
  lines.push("");
  if (blocked) {
    if (allPerPrGreen) {
      lines.push(
        "**Every pull request in this group was verified green on its own head — but the combined tree was never verified until this run, and it does not pass.** " +
          "The blocking evidence below exists only in the combination; no per-PR check could have seen it."
      );
    } else {
      lines.push("**The combined tree does not pass verification.**");
    }
    lines.push("");
    lines.push("Blocking evidence:");
    for (const reason of reasons) lines.push(`- ${reason}`);
  } else {
    lines.push(
      "The combined tree is verified by this run: no blocking evidence in the combination."
    );
  }
  if (findings.length > 0) {
    lines.push("");
    lines.push("Combined-tree findings:");
    for (const finding of findings) {
      lines.push(`- [${finding.label}] ${finding.text}`);
    }
  }
  if (prNumbers.length > 0) {
    lines.push("");
    lines.push(`Merge group pull requests: ${prNumbers.map((n) => `#${n}`).join(", ")}.`);
  }
  return lines.join("\n");
}
