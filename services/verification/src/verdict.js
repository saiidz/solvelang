// Verdict layer for the verification service — pure functions only.
//
// Inputs are the run's graded artifacts: the Change Impact Receipt
// (built by the site's own builder), the PR Gate result document
// (solvelang.pr-gate.result.v1), the head's check runs as collected
// for the receipt, and the repo's verification config. Outputs: the
// blocking determination, the check-run annotations, and the check
// title/summary text.
//
// Enforce semantics (non-negotiable, teardown U2): when the repo's
// mode is "enforce" and blocking evidence exists, the check concludes
// "failure" — never "neutral", never success-with-warnings — so
// branch protection can require it. In "report-only" mode a completed
// run concludes "success" with the same evidence stated in the
// summary (mirroring the PR Gate Action's report-only semantics).
//
// What blocks (each is a *failed* evidence state, never a mere
// unverified one — unverified means "not established", and blocking
// on it would block every PR, since a read-only receipt always
// carries unverified findings):
//   1. the PR Gate policy evaluation failed (a rule verdict of
//      "fail" — overridden and skipped rules do not block). A
//      policy result that reports failure while supplying NO
//      verdicts or reasons is an inconsistency, not a pass: it
//      blocks with the inconsistency named, because a failed
//      policy that cannot say which rule failed cannot be read
//      as unblocked evidence;
//   2. the PR Gate route failed or did not run (blast-radius evidence
//      unusable — the receipt records the route as a failed finding);
//   3. the head's own CI has failing or timed-out check runs
//      (excluding this service's check) as read for the receipt;
//   4. a config-named required check is absent, unfinished, or not
//      successful on the head;
//   5. the opt-in runtime smoke run failed (the repo's own smoke
//      command, named in its base-SHA config, did not complete
//      cleanly on the head tree);
//   6. the repo's verification config is present but INVALID: no
//      verification policy was applied for the run. A missing
//      config is the deliberate zero-config default (report-only);
//      a malformed one is an error, never a silent fall back to
//      report-only defaults.

export const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  mode: "report-only",
  requiredChecks: [],
  ignorePaths: [],
});

// Runtime smoke defaults (Verification Slice 4): OFF unless the
// repo's config opts in with a command. The command is read at the
// base SHA like every other config value — a PR cannot introduce
// the command that grades it.
export const DEFAULT_RUNTIME_SMOKE = Object.freeze({
  enabled: false,
  command: null,
  assertContains: null,
  timeoutMs: 120_000,
});

const MODES = new Set(["report-only", "enforce"]);

// Parses .github/solvelang-verification.json (read at the PR's base
// SHA by the runner — a PR cannot weaken its own gate). A MISSING
// file is not an error: it yields the report-only defaults with
// invalid: false (the deliberate zero-config first run). A file
// that is present but defective — unparseable, wrong version,
// wrong shapes — yields invalid: true, and the verdict layer
// treats that as blocking evidence with an explicit config error
// in the check summary: no verification policy is applied for the
// run, and the broken file is never silently replaced by the
// report-only defaults.
export function parseVerificationConfig(text) {
  if (text === null || text === undefined) {
    return { config: { ...DEFAULT_CONFIG, runtimeSmoke: { ...DEFAULT_RUNTIME_SMOKE } }, invalid: false, present: false };
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { config: { ...DEFAULT_CONFIG, runtimeSmoke: { ...DEFAULT_RUNTIME_SMOKE } }, invalid: true, present: true };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.version !== 1) {
    return { config: { ...DEFAULT_CONFIG, runtimeSmoke: { ...DEFAULT_RUNTIME_SMOKE } }, invalid: true, present: true };
  }
  const config = { ...DEFAULT_CONFIG };
  if (raw.mode !== undefined) {
    if (!MODES.has(raw.mode)) {
      return { config: { ...DEFAULT_CONFIG, runtimeSmoke: { ...DEFAULT_RUNTIME_SMOKE } }, invalid: true, present: true };
    }
    config.mode = raw.mode;
  }
  for (const key of ["requiredChecks", "ignorePaths"]) {
    if (raw[key] !== undefined) {
      if (
        !Array.isArray(raw[key]) ||
        raw[key].some((entry) => typeof entry !== "string" || entry === "")
      ) {
        return { config: { ...DEFAULT_CONFIG, runtimeSmoke: { ...DEFAULT_RUNTIME_SMOKE } }, invalid: true, present: true };
      }
      config[key] = [...raw[key]];
    }
  }
  config.runtimeSmoke = { ...DEFAULT_RUNTIME_SMOKE };
  if (raw.runtimeSmoke !== undefined) {
    const smoke = raw.runtimeSmoke;
    const validSmoke =
      smoke !== null &&
      typeof smoke === "object" &&
      !Array.isArray(smoke) &&
      (smoke.enabled === undefined || typeof smoke.enabled === "boolean") &&
      (smoke.command === undefined ||
        (typeof smoke.command === "string" && smoke.command !== "" && smoke.command.length <= 512)) &&
      (smoke.assertContains === undefined ||
        (typeof smoke.assertContains === "string" && smoke.assertContains !== "" && smoke.assertContains.length <= 256)) &&
      (smoke.timeoutMs === undefined ||
        (Number.isInteger(smoke.timeoutMs) && smoke.timeoutMs >= 1_000 && smoke.timeoutMs <= 600_000)) &&
      // An enabled smoke run without a command is a config defect,
      // not a quiet no-op.
      (smoke.enabled !== true || typeof smoke.command === "string");
    if (!validSmoke) {
      return { config: { ...DEFAULT_CONFIG, runtimeSmoke: { ...DEFAULT_RUNTIME_SMOKE } }, invalid: true, present: true };
    }
    config.runtimeSmoke = {
      enabled: smoke.enabled === true,
      command: typeof smoke.command === "string" ? smoke.command : null,
      assertContains: typeof smoke.assertContains === "string" ? smoke.assertContains : null,
      timeoutMs: Number.isInteger(smoke.timeoutMs) ? smoke.timeoutMs : DEFAULT_RUNTIME_SMOKE.timeoutMs,
    };
  }
  return { config, invalid: false, present: true };
}

// Mirrors TEST_PATH in site/app/change-impact-receipt/core/receipt.ts
// (the receipt builder's own test-file classifier). The QA pins keep
// the two in step on sample paths.
export const TEST_PATH =
  /(^|\/)(tests?|__tests__|spec|specs)(\/|$)|\.(test|spec)\.[a-z]+$/i;

export function isTestPath(filePath) {
  return TEST_PATH.test(filePath);
}

// The blocking determination. checkRuns are the receipt's collected
// runs (the settle wait has already run); ownCheckName is excluded —
// our own in-progress check is not evidence about the PR. `smoke` is
// the run's runtime-smoke outcome ({ status: "passed" | "failed" })
// when the repo opted in, else null/absent: a failed smoke run is a
// failed evidence state (the change does not start under its own
// smoke command) and blocks exactly like the other failed states;
// a passed smoke run never blocks.
export function computeBlocking({ gateRoute, checkRuns, requiredChecks, ownCheckName, smoke, configInvalid }) {
  const reasons = [];

  if (configInvalid) {
    reasons.push(
      "Verification config error: `.github/solvelang-verification.json` at the base SHA is invalid — no verification policy was applied for this run."
    );
  }

  if (gateRoute?.status === "failed") {
    reasons.push(
      "PR Gate route failed — blast-radius and policy evidence is unusable (the receipt records this as a failed finding)."
    );
  } else if (gateRoute?.status === "not-run") {
    reasons.push("PR Gate route was not run — blast-radius evidence was not produced.");
  } else if (gateRoute?.status === "ran") {
    const summary = gateRoute.summary;
    const failedRules = (summary?.policyVerdicts ?? [])
      .filter((verdict) => verdict.status === "fail")
      .map((verdict) => verdict.rule);
    if (summary && summary.policyPassed === false) {
      if (failedRules.length > 0) {
        reasons.push(`PR Gate policy failed: ${failedRules.join(", ")}.`);
      } else {
        reasons.push(
          "PR Gate policy failed but supplied no verdicts or reasons — an inconsistent policy result. A failed policy that names no failed rule is treated as blocking evidence, never as a pass."
        );
      }
    }
    if (summary && summary.integrityVerified === false) {
      reasons.push("Solve Graph integrity did not verify — the blast-radius output is not relied on.");
    }
  }

  const others = (checkRuns ?? []).filter((run) => run.name !== ownCheckName);
  const failing = others.filter(
    (run) => run.conclusion === "failure" || run.conclusion === "timed_out"
  );
  if (failing.length > 0) {
    reasons.push(
      `Head CI has failing check run(s): ${failing.map((run) => `${run.name} (${run.conclusion})`).join(", ")}.`
    );
  }

  for (const name of requiredChecks ?? []) {
    const run = others.find((candidate) => candidate.name === name);
    if (!run) {
      reasons.push(`Required check not present on the head: ${name}.`);
    } else if (run.status !== "completed") {
      reasons.push(`Required check not completed: ${name} (${run.status}).`);
    } else if (run.conclusion !== "success") {
      reasons.push(`Required check not successful: ${name} (${run.conclusion ?? "no conclusion"}).`);
    }
  }

  if (smoke && smoke.status === "failed") {
    reasons.push(
      "Runtime smoke failed — the change does not start cleanly under the repository's own smoke command (the receipt records this as a failed finding)."
    );
  }

  return { blocked: reasons.length > 0, reasons };
}

// Check-run annotations: only findings with exact file attribution
// are annotated (teardown U1) —
//   - protected-path failures: the policy verdict's own detail names
//     the violating files ("Changed protected path(s): a, b."), and
//     each becomes a failure annotation on that file;
//   - the receipt's "No tests in the diff" verified finding: a
//     warning annotation on each changed non-test file.
// Everything else (blast-radius ceiling, affected validations, CI
// state) has no honest single-file attribution and stays in the
// summary + receipt comment. Failures sort before warnings; the
// total is capped at GitHub's 50-per-request limit.
export function computeAnnotations({ receipt, gateResult, dismissals }) {
  const failures = [];
  const warnings = [];

  // Dismissal learning (Slice 3): repeat dismissals of the same rule
  // on the same path lower that finding's annotation level — failure
  // becomes warning — and nothing else. The finding's grade is not
  // touched here or anywhere; the blocking determination never reads
  // dismissals, so failed evidence is never silently suppressed.
  const dismissalCount = (key) => {
    if (!dismissals) return 0;
    if (typeof dismissals.get === "function") return dismissals.get(key) ?? 0;
    return dismissals[key] ?? 0;
  };

  const verdicts = gateResult?.policy?.evaluation?.verdicts ?? [];
  const protectedVerdict = verdicts.find(
    (verdict) => verdict.rule === "protected-paths" && verdict.status === "fail"
  );
  if (protectedVerdict && typeof protectedVerdict.detail === "string") {
    const match = protectedVerdict.detail.match(/^Changed protected path\(s\): (.+)\.$/);
    if (match) {
      for (const filePath of match[1].split(", ").map((entry) => entry.trim()).filter(Boolean)) {
        const repeats = dismissalCount(`protected-paths|${filePath}`);
        if (repeats >= 2) {
          warnings.push({
            path: filePath,
            start_line: 1,
            end_line: 1,
            annotation_level: "warning",
            title: "SolveLang Verification — protected path (repeat dismissal)",
            message:
              `This file is matched by the repository's pr-gate.policy.json protected paths, and the PR Gate policy verdict failed. Reviewers have dismissed this finding ${repeats} times with recorded reasons, so its annotation level is lowered; its grade is unchanged and the failed evidence still stands. See the SolveLang Verification check and receipt comment for the full graded evidence.`,
          });
        } else {
          failures.push({
            path: filePath,
            start_line: 1,
            end_line: 1,
            annotation_level: "failure",
            title: "SolveLang Verification — protected path",
            message:
              "This file is matched by the repository's pr-gate.policy.json protected paths, and the PR Gate policy verdict failed. See the SolveLang Verification check and receipt comment for the full graded evidence.",
          });
        }
      }
    }
  }

  const noTests = (receipt?.findings ?? []).find(
    (finding) =>
      finding.label === "verified" && finding.text.startsWith("No tests in the diff:")
  );
  if (noTests) {
    const files = (gateResult?.changedFiles ?? []).map((entry) => entry.path);
    for (const filePath of files) {
      if (!isTestPath(filePath)) {
        warnings.push({
          path: filePath,
          start_line: 1,
          end_line: 1,
          annotation_level: "warning",
          title: "SolveLang Verification — no tests in this diff",
          message: noTests.text,
        });
      }
    }
  }

  return [...failures, ...warnings].slice(0, 50);
}

// The check's title + summary. The full receipt markdown rides in
// the check output text and in the PR comment; the summary is the
// at-a-glance graded state.
export function composeCheckSummary({
  mode,
  blocked,
  reasons,
  grading,
  configInvalid,
  ignoredCount,
  durationMs,
  dismissed = [],
  smoke = null,
}) {
  const title =
    mode === "enforce"
      ? blocked
        ? "Verification failed — blocking evidence"
        : "Verification passed"
      : blocked
        ? "Verification (report-only) — blocking evidence found"
        : "Verification (report-only) — no blocking evidence";
  const lines = [];
  lines.push(
    `Graded findings: **${grading.verified} verified · ${grading.failed} failed · ${grading.unverified} unverified** (falseVerifiedLabel: false). Mode: \`${mode}\`.`
  );
  if (blocked) {
    lines.push("");
    lines.push("Blocking evidence:");
    for (const reason of reasons) lines.push(`- ${reason}`);
    if (mode === "report-only") {
      lines.push("");
      lines.push("Report-only mode: this check does not block merging. Switch `.github/solvelang-verification.json` to enforce to make it blocking.");
    }
  } else {
    lines.push("");
    lines.push("No blocking evidence in this run.");
  }
  if (dismissed.length > 0) {
    lines.push("");
    lines.push("Dismissed findings (recorded in the audit log; grades unchanged):");
    for (const entry of dismissed) {
      lines.push(
        `- ${entry.text} — dismissed \u00d7${entry.count}, latest reason: ${entry.reason ?? "not recorded"}`
      );
    }
  }
  if (smoke) {
    lines.push("");
    lines.push(
      `Runtime smoke (opt-in, billed as verification usage): ${smoke.status === "failed" ? "FAILED" : "passed"} — the repository's configured smoke command ran on the head tree in ${(smoke.durationMs / 1000).toFixed(1)}s (exit ${smoke.exitCode === null || smoke.exitCode === undefined ? "not started" : smoke.exitCode}); the smoke entry is recorded in this run's audit record.`
    );
  }
  if (configInvalid) {
    lines.push("");
    lines.push("**Config error:** `.github/solvelang-verification.json` at the base SHA is invalid — no verification policy was applied for this run. The file was NOT silently replaced with report-only defaults: the config's mode, required checks, and ignore paths were not used, and this error stands as blocking evidence until the config is valid. (A missing config file is different: that is the deliberate zero-config default and runs report-only.)");
  }
  if (ignoredCount > 0) {
    lines.push("");
    lines.push(`${ignoredCount} changed file(s) were excluded from the PR Gate run by the config's ignorePaths. The receipt's file evidence remains complete.`);
  }
  if (typeof durationMs === "number") {
    lines.push("");
    lines.push(`Run duration: ${(durationMs / 1000).toFixed(1)}s.`);
  }
  return { title, summary: lines.join("\n") };
}
