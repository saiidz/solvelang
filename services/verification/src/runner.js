// Verification run pipeline — orchestration only, every effectful
// dependency injected (token minting, GitHub client, tree fetch, gate
// spawn, receipt collection/building, audit posting), so the whole
// loop is unit-testable with fakes and the production wiring lives in
// server.js.
//
// One run, end to end:
//   1. open the Check Run (in_progress) on the PR head SHA;
//   2. read the repo's verification config at the BASE sha (a PR
//      cannot weaken its own gate);
//   3. wait for the head's other check runs to settle (bounded) —
//      registered runs finished, and expected runs given a grace
//      window to register at all — so the receipt's CI evidence
//      reflects finished CI, not a snapshot of a still-running (or
//      not-yet-started) pipeline;
//   4. fetch the head tree (tarball — no token ever rides a process
//      argument), run the PR Gate CLI report-only on it with the
//      config's ignorePaths removed from the changed set;
//   5. collect the receipt input (GitHub collector, gate result
//      embedded), build the receipt with the site's own builder;
//      when the repo's config opts into runtime smoke, the repo's
//      own smoke command (named at the base SHA) runs once on the
//      extracted tree before the build and its evidence rides in
//      the receipt input;
//   6. compute the verdict + annotations, post/update the sticky
//      receipt comment, THEN complete the Check Run (full receipt
//      markdown in the output text) — comment first, so a comment
//      failure can never overwrite the graded verdict;
//   7. append the audit record through the governance audit route.
// Any operational failure completes the check as "failure" with a
// sanitized error class (mirroring the gate CLI's exit code 2) and
// still writes the audit record with conclusion "error".

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { CHECK_RUN_NAME, COMMENT_MARKER } from "./github.js";
import {
  attachDismissals,
  collectRunFindings,
  countDismissals,
} from "./findings.js";
import {
  buildQueueGateRoute,
  composeQueueReceipt,
  gradeFindings,
} from "./queue.js";
import {
  computeAnnotations,
  computeBlocking,
  composeCheckSummary,
  parseVerificationConfig,
} from "./verdict.js";

const execFileAsync = promisify(execFile);
const CONFIG_PATH = ".github/solvelang-verification.json";
const POLICY_PATH = "pr-gate.policy.json";
const CHECK_TEXT_LIMIT = 65_000;

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createVerificationRunner(deps) {
  const {
    getToken,
    createClient,
    collectReceiptInput,
    buildReceipt,
    renderReceiptMarkdown,
    runGate,
    runSmoke = createSmokeRunner(),
    fetchTree,
    listChangedFiles,
    matchGlob,
    postAudit,
    onAudit,
    listDismissals,
    listCompareFiles,
    listRuns,
    workRoot,
    settleTimeoutMs = 180_000,
    settlePollMs = 10_000,
    settleRegistrationMs = 60_000,
    sleep = defaultSleep,
    log = () => {},
  } = deps;

  // Settle means two things, not one: every run that has registered
  // has finished, AND the runs we expect have had the chance to
  // register at all. The old loop read an empty list as "settled", so
  // a run could grade a head whose CI had not even appeared yet (the
  // enforce proof legs completed before the repo's Tests run
  // registered). Expected names (the config's requiredChecks) are
  // awaited until the settle deadline; with none expected, the first
  // registration gets a bounded grace window so a repo with no CI at
  // all does not wait forever.
  async function waitForChecksToSettle(client, owner, repo, headSha, expectedCheckNames = []) {
    const startedAt = Date.now();
    const deadline = startedAt + settleTimeoutMs;
    const registrationDeadline = startedAt + settleRegistrationMs;
    const expected = [
      ...new Set(
        (expectedCheckNames ?? []).filter(
          (name) => typeof name === "string" && name !== "" && name !== CHECK_RUN_NAME
        )
      ),
    ];
    for (;;) {
      const runs = await client.listCheckRuns(owner, repo, headSha);
      const others = runs.filter((run) => run.name !== CHECK_RUN_NAME);
      const pending = others.filter((run) => run.status !== "completed");
      const presentNames = new Set(others.map((run) => run.name));
      const missingExpected = expected.filter((name) => !presentNames.has(name));
      const nowMs = Date.now();
      if (pending.length === 0 && missingExpected.length === 0) {
        if (others.length > 0 || nowMs >= registrationDeadline) return;
      }
      if (nowMs >= deadline) {
        log(
          "checks_settle_timeout",
          `${owner}/${repo}@${headSha.slice(0, 12)} pending=${pending.length} missing=${missingExpected.join(",") || "none"}`
        );
        return;
      }
      await sleep(settlePollMs);
    }
  }

  // One audit path for every run outcome: post the record to the
  // governance log (existing behavior — a failed post never fails
  // the run), carry the returned MGOV decision + its id (the 1:1
  // reconciliation key) on the record, then dual-write the record
  // to the service's own audit store when one is wired. A store
  // failure is likewise non-fatal.
  async function emitAudit(record, installationId) {
    const audit = await postAudit(auditBody(record, installationId)).catch(() => null);
    record.auditOk = Boolean(audit?.ok);
    record.decisionId = audit?.decision?.id ?? audit?.decision?.decisionId ?? null;
    record.decision = audit?.decision ?? null;
    if (onAudit) await onAudit({ ...record }).catch(() => {});
    return audit;
  }

  async function runVerification({ installationId, owner, repo, prNumber, headSha, baseSha }) {
    const startedAt = Date.now();
    const fullName = `${owner}/${repo}`;
    const record = {
      repo: fullName,
      pr: prNumber,
      headSha,
      mode: "report-only",
      conclusion: "error",
      checkRunId: null,
      checkRunUrl: null,
      grading: null,
      blockedReasons: [],
      annotations: 0,
      dismissedFindings: 0,
      commentOk: null,
      commentError: null,
      auditOk: false,
      findings: null,
      smoke: null,
      decisionId: null,
      decision: null,
      durationMs: 0,
    };

    let client = null;
    let checkRunId = null;
    let verdictCompleted = false;
    try {
      const token = await getToken(installationId);
      client = createClient(token);
      const created = await client.createCheckRun(owner, repo, {
        headSha,
        title: "Verification running",
        summary: "SolveLang Verification is collecting graded evidence for this pull request.",
      });
      checkRunId = created?.id ?? null;
      record.checkRunId = checkRunId;
      record.checkRunUrl = created?.html_url ?? null;

      const configText = await client.getFileTextAtRef(owner, repo, CONFIG_PATH, baseSha);
      const { config, invalid: configInvalid } = parseVerificationConfig(configText);
      record.mode = config.mode;

      await waitForChecksToSettle(client, owner, repo, headSha, config.requiredChecks);

      const workDir = path.join(workRoot, `${owner}-${repo}-${prNumber}-${headSha.slice(0, 12)}`);
      await mkdir(workDir, { recursive: true });
      try {
        const treeDir = path.join(workDir, "tree");
        await fetchTree({ token, owner, repo, sha: headSha, destDir: treeDir });

        const pr = await client.getPullRequest(owner, repo, prNumber);
        const labels = Array.isArray(pr?.labels)
          ? pr.labels.map((label) => label?.name).filter(Boolean)
          : [];

        const allChanged = await listChangedFiles({ token, owner, repo, prNumber });
        const ignored = allChanged.filter((filePath) =>
          config.ignorePaths.some((glob) => matchGlob(glob, filePath))
        );
        const gateChanged = allChanged.filter((filePath) => !ignored.includes(filePath));

        const outDir = path.join(workDir, "gate-out");
        await runGate({
          root: treeDir,
          changedFiles: gateChanged,
          labels,
          repo: fullName,
          revision: headSha,
          outDir,
          policyPath: existsSync(path.join(treeDir, POLICY_PATH)) ? POLICY_PATH : undefined,
        });
        const gateResultPath = path.join(outDir, "result.json");
        const gateResult = existsSync(gateResultPath)
          ? JSON.parse(await readFile(gateResultPath, "utf8"))
          : null;

        const input = await collectReceiptInput({
          baseUrl: "https://api.github.com",
          owner,
          repo,
          pr: prNumber,
          token,
          gateResultPath: gateResult ? gateResultPath : undefined,
        });

        if (input.pr.headSha !== headSha) {
          // A newer push landed mid-run; this check belongs to the
          // old SHA and must not present the new head's evidence as
          // its own. The synchronize event for the new head starts a
          // fresh run.
          await client.completeCheckRun(owner, repo, checkRunId, {
            conclusion: "neutral",
            title: "Superseded by a newer push",
            summary: "A newer commit was pushed while this verification run was in progress. A fresh run covers the new head.",
          });
          record.conclusion = "error";
          record.durationMs = Date.now() - startedAt;
          await emitAudit(record, installationId);
          return record;
        }

        // Runtime smoke (opt-in, Slice 4): the repo's own smoke
        // command from its BASE-sha config runs once on the
        // extracted head tree, with a scrubbed environment (the
        // factory below). Its evidence rides in the receipt input
        // and the verdict layer blocks on a failed run. Never runs
        // unless the config opted in — the read-only default is
        // unchanged. Runs after the supersede check so a replaced
        // head never spends a billed smoke run.
        if (config.runtimeSmoke?.enabled && config.runtimeSmoke.command) {
          const smokeRun = await runSmoke({
            root: treeDir,
            command: config.runtimeSmoke.command,
            timeoutMs: config.runtimeSmoke.timeoutMs,
          });
          const assertion = config.runtimeSmoke.assertContains
            ? {
                marker: config.runtimeSmoke.assertContains,
                observed: (smokeRun.output ?? "").includes(config.runtimeSmoke.assertContains),
              }
            : null;
          const smokeFailed =
            smokeRun.timedOut === true ||
            smokeRun.exitCode === null ||
            smokeRun.exitCode !== 0 ||
            (assertion !== null && !assertion.observed);
          record.smoke = {
            status: smokeFailed ? "failed" : "passed",
            command: config.runtimeSmoke.command,
            exitCode: smokeRun.exitCode,
            timedOut: smokeRun.timedOut === true,
            durationMs: smokeRun.durationMs,
            billed: true,
          };
          input.runtimeSmoke = {
            command: config.runtimeSmoke.command,
            exitCode: smokeRun.exitCode,
            timedOut: smokeRun.timedOut === true,
            durationMs: smokeRun.durationMs,
            assertion,
            provenance: `SolveLang Verification runtime smoke on the extracted head tree at ${headSha}, read ${new Date().toISOString()}.`,
          };
        }

        const receipt = buildReceipt(input);
        // Dismissal learning (Slice 3): load this repo's recorded
        // dismissals and attach their state to the findings. Grades
        // are never changed by this — the dismissal state rides
        // alongside the finding for the receipt history and the
        // annotation tuning below. A store read failure degrades to
        // "no dismissals known", never to a failed run.
        let dismissalEvents = [];
        if (listDismissals) {
          dismissalEvents = await listDismissals(fullName).catch(() => []);
        }
        const dismissalCounts = countDismissals(dismissalEvents);
        record.findings = attachDismissals(
          collectRunFindings({ receipt, gateResult }),
          dismissalEvents
        );
        const dismissedFindings = record.findings.filter(
          (finding) => finding.dismissal
        );
        record.dismissedFindings = dismissedFindings.length;
        record.grading = {
          verified: receipt.grading.verified,
          failed: receipt.grading.failed,
          unverified: receipt.grading.unverified,
        };
        const { blocked, reasons } = computeBlocking({
          gateRoute: input.prGate,
          checkRuns: input.checkRuns,
          requiredChecks: config.requiredChecks,
          ownCheckName: CHECK_RUN_NAME,
          smoke: record.smoke ? { status: record.smoke.status } : null,
          configInvalid,
        });
        record.blockedReasons = reasons;
        const annotations = computeAnnotations({
          receipt,
          gateResult,
          dismissals: dismissalCounts,
        });
        record.annotations = annotations.length;
        const durationMs = Date.now() - startedAt;
        record.durationMs = durationMs;
        const composed = composeCheckSummary({
          mode: config.mode,
          blocked,
          reasons,
          grading: record.grading,
          configInvalid,
          ignoredCount: ignored.length,
          durationMs,
          dismissed: dismissedFindings.map((finding) => ({
            text: finding.text,
            count: finding.dismissal.count,
            reason: finding.dismissal.lastReason,
          })),
          smoke: record.smoke,
        });
        const title = composed.title;
        let summary = composed.summary;
        const conclusion =
          config.mode === "enforce" && blocked ? "failure" : "success";
        record.conclusion = conclusion;

        let receiptMd = renderReceiptMarkdown(receipt);
        if (receiptMd.length > CHECK_TEXT_LIMIT) {
          receiptMd =
            receiptMd.slice(0, CHECK_TEXT_LIMIT) +
            "\n\n_Receipt truncated at the check-run output limit; the full receipt is in the PR comment._\n";
        }

        // The receipt comment goes BEFORE the check run is completed,
        // and its failure is non-fatal to the verdict: the old order
        // completed the check with the graded verdict and then let a
        // throwing comment call fall into the run-level error path,
        // which re-completed the check as "Verification run failed"
        // and erased the evidence. A failed comment is recorded on
        // the run record, noted in the check summary and carried
        // into the audit record — visible, never silently swallowed.
        const commentBody = [
          COMMENT_MARKER,
          `## SolveLang Verification — ${title}`,
          "",
          summary,
          "",
          record.checkRunUrl ? `Check run: ${record.checkRunUrl}` : "",
          "",
          "---",
          "",
          renderReceiptMarkdown(receipt),
        ]
          .filter((line) => line !== "")
          .join("\n");
        try {
          await client.upsertReceiptComment(owner, repo, prNumber, commentBody);
          record.commentOk = true;
        } catch (commentErr) {
          record.commentOk = false;
          record.commentError = `${commentErr?.name || "Error"}${
            commentErr?.status ? ` ${commentErr.status}` : ""
          }`;
          log("receipt_comment_failed", `${fullName}#${prNumber} ${record.commentError}`);
          summary += `\n\n**Receipt comment not posted:** GitHub refused the pull request comment (${record.commentError}). The full receipt is in this check run's output; the failure is recorded in the audit log.`;
        }

        await client.completeCheckRun(owner, repo, checkRunId, {
          conclusion,
          title,
          summary,
          text: receiptMd,
          annotations,
        });
        verdictCompleted = true;
      } finally {
        await rm(workDir, { recursive: true, force: true }).catch(() => {});
      }

      await emitAudit(record, installationId);
      return record;
    } catch (err) {
      record.conclusion = "error";
      record.durationMs = Date.now() - startedAt;
      const errorName = err?.name || "Error";
      log("verification_run_failed", `${fullName}#${prNumber} ${errorName}`);
      if (client && checkRunId && !verdictCompleted) {
        await client
          .completeCheckRun(owner, repo, checkRunId, {
            conclusion: "failure",
            title: "Verification run failed",
            summary: `The verification run itself failed (${errorName}). No graded evidence is claimed for this run; the failure is recorded in the audit log.`,
          })
          .catch(() => {});
      }
      await emitAudit(record, installationId);
      return record;
    }
  }

  // Merge-queue run (Slice 3, item 1): grade the COMBINED tree a
  // merge group would land. Same discipline as a PR run — config at
  // the base SHA, settle wait, gate on the fetched tree, honest
  // enforce conclusion — but the evidence is the combination: the
  // changed set is the base...head comparison, the findings come
  // from the gate on the combined tree, and the receipt states
  // plainly how the per-PR runs on record concluded and whether
  // the combined tree passes.
  async function runQueueVerification({
    installationId,
    owner,
    repo,
    headSha,
    baseSha,
    prNumbers = [],
  }) {
    const startedAt = Date.now();
    const fullName = `${owner}/${repo}`;
    const record = {
      repo: fullName,
      pr: prNumbers.length === 1 ? prNumbers[0] : null,
      mergeGroup: { prNumbers, baseSha },
      headSha,
      mode: "report-only",
      conclusion: "error",
      checkRunId: null,
      checkRunUrl: null,
      grading: null,
      blockedReasons: [],
      annotations: 0,
      dismissedFindings: 0,
      commentOk: null,
      commentError: null,
      auditOk: false,
      findings: null,
      decisionId: null,
      decision: null,
      durationMs: 0,
    };

    let client = null;
    let checkRunId = null;
    let verdictCompleted = false;
    try {
      const token = await getToken(installationId);
      client = createClient(token);
      const created = await client.createCheckRun(owner, repo, {
        headSha,
        title: "Verification running — merge queue",
        summary:
          "SolveLang Verification is grading the combined tree this merge group would land.",
      });
      checkRunId = created?.id ?? null;
      record.checkRunId = checkRunId;
      record.checkRunUrl = created?.html_url ?? null;

      const configText = await client.getFileTextAtRef(owner, repo, CONFIG_PATH, baseSha);
      const { config, invalid: configInvalid } = parseVerificationConfig(configText);
      record.mode = config.mode;

      await waitForChecksToSettle(client, owner, repo, headSha, config.requiredChecks);

      const workDir = path.join(workRoot, `${owner}-${repo}-queue-${headSha.slice(0, 12)}`);
      await mkdir(workDir, { recursive: true });
      try {
        const treeDir = path.join(workDir, "tree");
        await fetchTree({ token, owner, repo, sha: headSha, destDir: treeDir });

        const allChanged = await listCompareFiles({
          token,
          owner,
          repo,
          baseSha,
          headSha,
        });
        const gateChanged = allChanged.filter(
          (filePath) =>
            !config.ignorePaths.some((glob) => matchGlob(glob, filePath))
        );

        const outDir = path.join(workDir, "gate-out");
        await runGate({
          root: treeDir,
          changedFiles: gateChanged,
          labels: [],
          repo: fullName,
          revision: headSha,
          outDir,
          policyPath: existsSync(path.join(treeDir, POLICY_PATH)) ? POLICY_PATH : undefined,
        });
        const gateResultPath = path.join(outDir, "result.json");
        const gateResult = existsSync(gateResultPath)
          ? JSON.parse(await readFile(gateResultPath, "utf8"))
          : null;

        record.findings = collectRunFindings({ gateResult });
        record.grading = gradeFindings(record.findings);
        const gateRoute = buildQueueGateRoute(gateResult);
        const headRuns = await client.listCheckRuns(owner, repo, headSha);
        const { blocked, reasons } = computeBlocking({
          gateRoute,
          checkRuns: headRuns,
          requiredChecks: config.requiredChecks,
          ownCheckName: CHECK_RUN_NAME,
          configInvalid,
        });
        record.blockedReasons = reasons;
        const annotations = computeAnnotations({
          receipt: { findings: [] },
          gateResult,
        });
        record.annotations = annotations.length;
        record.durationMs = Date.now() - startedAt;

        let perPrReceipts = prNumbers.map((pr) => ({ pr, conclusion: null }));
        if (listRuns) {
          const stored = await listRuns(fullName).catch(() => []);
          perPrReceipts = prNumbers.map((pr) => {
            const mine = stored.filter(
              (run) => run.pr === pr && !run.mergeGroup
            );
            const latest = mine[mine.length - 1];
            return { pr, conclusion: latest?.conclusion ?? null };
          });
        }

        const text = composeQueueReceipt({
          prNumbers,
          perPrReceipts,
          grading: record.grading,
          blocked,
          reasons,
          findings: record.findings,
          mode: config.mode,
        });
        const conclusion =
          config.mode === "enforce" && blocked ? "failure" : "success";
        record.conclusion = conclusion;
        await client.completeCheckRun(owner, repo, checkRunId, {
          conclusion,
          title: blocked
            ? "Merge queue — combined tree verification failed"
            : "Merge queue — combined tree verified",
          summary:
            text.length <= 4000
              ? text
              : `${text.slice(0, 4000)}\n\n_Full queue receipt in the check output._`,
          text,
          annotations,
        });
        verdictCompleted = true;
      } finally {
        await rm(workDir, { recursive: true, force: true }).catch(() => {});
      }

      await emitAudit(record, installationId);
      return record;
    } catch (err) {
      record.conclusion = "error";
      record.durationMs = Date.now() - startedAt;
      const errorName = err?.name || "Error";
      log("verification_queue_run_failed", `${fullName} ${errorName}`);
      if (client && checkRunId && !verdictCompleted) {
        await client
          .completeCheckRun(owner, repo, checkRunId, {
            conclusion: "failure",
            title: "Verification run failed",
            summary: `The merge-queue verification run itself failed (${errorName}). No graded evidence is claimed for the combined tree; the failure is recorded in the audit log.`,
          })
          .catch(() => {});
      }
      await emitAudit(record, installationId);
      return record;
    }
  }

  return { runVerification, runQueueVerification };
}

function auditBody(record, installationId) {
  return {
    repo: record.repo,
    pr: record.pr,
    mode: record.mode,
    conclusion: record.conclusion,
    grading: record.grading ?? undefined,
    checkRunId: record.checkRunId ?? undefined,
    ...(record.commentOk !== null && record.commentOk !== undefined
      ? { commentOk: record.commentOk }
      : {}),
    ...(record.commentError ? { commentError: record.commentError } : {}),
    ...(record.smoke ? { smoke: record.smoke } : {}),
    headSha: record.headSha,
    installationId: installationId ?? undefined,
    durationMs: record.durationMs,
  };
}

// --- Production dependency factories (wired by server.js) ---

// Downloads the repo tarball for a SHA with the installation token
// and extracts it. The token travels in the first request's header
// only; the redirect target (a signed codeload URL) is fetched
// without it.
export function createTarballTreeFetcher({ fetchImpl = fetch } = {}) {
  return async function fetchTree({ token, owner, repo, sha, destDir }) {
    const first = await fetchImpl(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tarball/${encodeURIComponent(sha)}`,
      {
        headers: {
          accept: "application/vnd.github+json",
          authorization: "Bearer " + token,
          "user-agent": "solvelang-verification",
        },
        redirect: "manual",
      }
    );
    let bytes;
    if (first.status >= 300 && first.status < 400) {
      const location = first.headers.get("location");
      if (!location) throw new Error("tarball_redirect_missing");
      const second = await fetchImpl(location);
      if (!second.ok) throw new Error("tarball_download_failed");
      bytes = Buffer.from(await second.arrayBuffer());
    } else if (first.ok) {
      bytes = Buffer.from(await first.arrayBuffer());
    } else {
      throw new Error("tarball_download_failed");
    }
    await mkdir(destDir, { recursive: true });
    const tarPath = path.join(destDir, "tree.tar.gz");
    await writeFile(tarPath, bytes);
    await execFileAsync("tar", ["-xzf", tarPath, "-C", destDir, "--strip-components=1"]);
    await rm(tarPath, { force: true });
  };
}

// Spawns the PR Gate CLI (report-only — the service's verdict layer
// owns the enforce decision) on an extracted tree.
export function createGateCliRunner({ cliPath }) {
  return async function runGate({ root, changedFiles, labels, repo, revision, outDir, policyPath }) {
    const args = [
      cliPath,
      "--root", root,
      "--changed", changedFiles.join(","),
      "--mode", "report-only",
      "--out", outDir,
      "--repo", repo,
      "--revision", revision,
    ];
    if (labels && labels.length > 0) args.push("--labels", labels.join(","));
    if (policyPath) args.push("--policy", policyPath);
    try {
      await execFileAsync("node", args, { maxBuffer: 32 * 1024 * 1024 });
      return { exitCode: 0 };
    } catch (err) {
      // Exit 1 cannot occur in report-only mode; exit 2 is an
      // operational failure — the missing/garbled result.json makes
      // the collector record the route as failed, which is the
      // honest evidence state.
      return { exitCode: typeof err?.code === "number" ? err.code : 2 };
    }
  };
}

// Runs the repository's own smoke command (opt-in runtime smoke,
// Slice 4) once on the extracted head tree. Deliberate safety
// shape: the child gets a SCRUBBED environment (PATH only — no
// service credentials, no installation token, nothing from the
// service's own env), a hard timeout clamped to the factory cap,
// and a bounded output buffer. The command string comes from the
// repo's verification config at the BASE sha (the runner reads it
// there), so a pull request cannot introduce the command that
// grades it. Any spawn failure is reported as evidence
// (exitCode null), never thrown into the run.
export function createSmokeRunner({ maxTimeoutMs = 300_000 } = {}) {
  return async function runSmoke({ root, command, timeoutMs }) {
    const startedAt = Date.now();
    const requested = typeof timeoutMs === "number" ? timeoutMs : 120_000;
    const timeout = Math.max(1_000, Math.min(requested, maxTimeoutMs));
    const env = {
      PATH: process.env.PATH ?? "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    };
    try {
      const { stdout, stderr } = await execFileAsync("sh", ["-c", command], {
        cwd: root,
        timeout,
        maxBuffer: 4 * 1024 * 1024,
        env,
      });
      return {
        exitCode: 0,
        timedOut: false,
        durationMs: Date.now() - startedAt,
        output: `${stdout}\n${stderr}`,
      };
    } catch (err) {
      return {
        exitCode: typeof err?.code === "number" ? err.code : null,
        timedOut: err?.killed === true && err?.signal === "SIGTERM",
        durationMs: Date.now() - startedAt,
        output: `${err?.stdout ?? ""}\n${err?.stderr ?? ""}`,
      };
    }
  };
}

export function createCompareFilesReader({ fetchImpl = fetch } = {}) {
  return async function listCompareFiles({ token, owner, repo, baseSha, headSha }) {
    const response = await fetchImpl(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/compare/${encodeURIComponent(baseSha)}...${encodeURIComponent(headSha)}`,
      {
        headers: {
          accept: "application/vnd.github+json",
          authorization: ["Bearer", token].join(" "),
          "user-agent": "solvelang-verification",
        },
      }
    );
    if (!response.ok) throw new Error("compare_files_read_failed");
    const payload = await response.json();
    const files = Array.isArray(payload?.files) ? payload.files : [];
    return files.map((entry) => entry?.filename).filter(Boolean);
  };
}

// The PR's changed-file list, read from the API (the same endpoint
// the collector reads; the gate needs the list before the collector
// runs so its result can be embedded in the receipt).
export function createChangedFilesReader({ fetchImpl = fetch } = {}) {
  return async function listChangedFiles({ token, owner, repo, prNumber }) {
    const files = [];
    for (let page = 1; ; page += 1) {
      const response = await fetchImpl(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/files?per_page=100&page=${page}`,
        {
          headers: {
            accept: "application/vnd.github+json",
            authorization: "Bearer " + token,
            "user-agent": "solvelang-verification",
          },
        }
      );
      if (!response.ok) throw new Error("changed_files_read_failed");
      const batch = await response.json();
      if (!Array.isArray(batch)) throw new Error("changed_files_read_failed");
      files.push(...batch.map((entry) => entry?.filename).filter(Boolean));
      if (batch.length < 100) return files;
    }
  };
}
