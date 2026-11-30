// Lint-autofix executor — Recipes Stage 3.
//
// Deterministic only: no model calls, no parser. Two modes,
// selected by the per-repo config entry's options.mode ("check"
// default, "fix"):
//   - check: scan the repo's JS/TS files at the base SHA and grade
//     each — verified (the file already satisfies every formatting
//     rule below), failed (a rule would change it), unverified
//     (the file could not be read or decoded).
//   - fix: the same scan, then ONE governed fix PR carrying the
//     formatted text for the failed files. Delivery modes are the
//     license-headers ones (direct under the injected token, or
//     dispatch via MGOV so MGOV opens the PR as
//     solvelang-process-solution[bot]). No silent fallback.
//
// The formatting rules (the complete v1 set — whitespace only):
//   1. Line endings are LF (CRLF/CR normalize to LF).
//   2. No trailing whitespace on any line.
//   3. Leading indentation uses spaces: each leading tab becomes
//      two spaces. (Tabs elsewhere on a line are content and are
//      never touched.)
//   4. At most one consecutive blank line (runs of 2+ blank lines
//      collapse to one).
//   5. The file ends with exactly one newline.
// Because every rule is whitespace-only, a fix can never change a
// file's non-whitespace content — and the executor VERIFIES that
// (isFormattingOnlyChange: the two texts with all whitespace
// removed must be identical) before any fix is dispatched. A
// failed self-check grades the file unverified and dispatches
// nothing for it. The map's "tests re-run before the PR" leg is
// served by the governed PR itself: the PR runs the target repo's
// own CI before a human merges, and this program's closure proof
// re-grades the repo after merge. The executor claims nothing
// more.
//
// Options (config entry options):
//   mode              "check" | "fix" (default "check")
//   extensions        file extensions to scan (default below)
//   includePrefixes   only paths under these prefixes (default: all)
//   excludePrefixes   skip paths under these prefixes
//                     (default: ["node_modules/", ".git/"])

import { decodeText, selectFiles } from "./license-headers.js";

export const DEFAULT_LINT_EXTENSIONS = Object.freeze([".js", ".mjs", ".cjs", ".ts"]);

export function applyLintFixes(rawText) {
  let text = String(rawText ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = text.split("\n");
  const out = [];
  let blankRun = 0;
  for (const rawLine of lines) {
    let line = rawLine.replace(/[ \t]+$/, "");
    line = line.replace(/^\t+/, (tabs) => "  ".repeat(tabs.length));
    if (line === "") {
      blankRun += 1;
      if (blankRun > 1) continue;
      out.push("");
      continue;
    }
    blankRun = 0;
    out.push(line);
  }
  // Exactly one trailing newline: drop trailing blank entries the
  // split produced, then terminate once.
  while (out.length > 0 && out[out.length - 1] === "") out.pop();
  return out.join("\n") + "\n";
}

export function lintClean(text) {
  return applyLintFixes(text) === String(text ?? "");
}

// The fix safety guard: whitespace-stripped texts must be equal.
export function isFormattingOnlyChange(beforeRaw, afterRaw) {
  const strip = (t) => String(t ?? "").replace(/\s/g, "");
  return strip(beforeRaw) === strip(afterRaw);
}

// createLintAutofixExecutor({ source, createId, dispatchFix,
// fixViaMgov }) — same injected surfaces as the license-headers
// executor (see license-headers.js for the delivery-mode contract).
export function createLintAutofixExecutor({
  source,
  createId = () => "run",
  dispatchFix = null,
  fixViaMgov = false,
} = {}) {
  return async function executeLintAutofix({
    definition,
    repo,
    trigger,
    baseSha,
    options = {},
    runId = null,
    tenantId = null,
    baseBranch = "main",
  }) {
    const mode = options.mode === "fix" ? "fix" : "check";
    const [owner, name] = String(repo).split("/");
    const extensions =
      Array.isArray(options.extensions) && options.extensions.length > 0
        ? options.extensions
        : DEFAULT_LINT_EXTENSIONS;
    const paths = selectFiles(await source.listBlobPaths(owner, name, baseSha), {
      extensions,
      includePrefixes: options.includePrefixes,
      excludePrefixes: options.excludePrefixes,
    });

    const findings = [];
    const failed = [];
    for (const path of paths) {
      const bytes = await source.getFileBytesAtRef(owner, name, path, baseSha);
      const text = bytes === null ? null : decodeText(bytes);
      if (text === null) {
        findings.push({
          label: "unverified",
          text: `lint-autofix: ${path} could not be read or decoded at the base SHA.`,
        });
        continue;
      }
      const fixed = applyLintFixes(text);
      if (fixed === text) {
        findings.push({
          label: "verified",
          evidence: true,
          text: `lint-autofix: ${path} already satisfies the formatting rules (LF endings, no trailing whitespace, space indentation, at most one consecutive blank line, single trailing newline).`,
        });
      } else if (!isFormattingOnlyChange(text, fixed)) {
        findings.push({
          label: "unverified",
          text: `lint-autofix: ${path} could not be formatted as a whitespace-only change, so no change was proposed for it.`,
        });
      } else {
        failed.push({ path, content: fixed });
        findings.push({
          label: "failed",
          evidence: true,
          text: `lint-autofix: ${path} violates the formatting rules (LF endings, no trailing whitespace, space indentation, at most one consecutive blank line, single trailing newline).`,
        });
      }
    }

    if (mode === "check" || failed.length === 0) {
      return { conclusion: failed.length > 0 ? "failure" : "success", findings };
    }

    const changes = failed;
    const title = "recipes(lint-autofix): formatting fixes";
    const body =
      "Opened by the SolveLang Recipes lint-autofix recipe (Stage 3). " +
      "Whitespace-only changes: LF line endings, trailing whitespace removed, leading tabs " +
      "converted to spaces, blank-line runs collapsed to one, exactly one trailing newline. " +
      "No non-whitespace character was added, removed, or reordered in any file.";

    if (fixViaMgov) {
      const effectiveRunId = runId ?? createId();
      const branchName = `solvelang-recipes/${definition.id}/${String(effectiveRunId).slice(0, 8)}`;
      let result;
      try {
        result =
          typeof dispatchFix === "function"
            ? await dispatchFix({
                recipeId: definition.id,
                runId: effectiveRunId,
                tenantId: tenantId ?? undefined,
                repo,
                baseBranch,
                baseSha,
                branchName,
                title,
                body,
                changes: changes.map((change) => ({
                  path: change.path,
                  contentBase64: Buffer.from(change.content, "utf8").toString("base64"),
                })),
              })
            : { ok: false, error: "fix_dispatch_unconfigured" };
      } catch {
        result = { ok: false, error: "fix_dispatch_request_failed" };
      }
      if (!result?.ok) {
        const code = typeof result?.error === "string" && result.error ? result.error : "fix_dispatch_failed";
        findings.push({
          label: "unverified",
          text:
            `lint-autofix: fix dispatch via MGOV failed (${code}) — no fix PR was opened ` +
            `for ${changes.length} file(s), and no fallback identity was used.`,
        });
        return { conclusion: "failure", findings };
      }
      const pr = {
        number: result.prNumber ?? null,
        url: result.prUrl ?? null,
        authorLogin: result.authorLogin ?? null,
        headBranch: result.headBranch ?? branchName,
        plan: result.plan ?? null,
      };
      findings.push({
        label: "verified",
        evidence: true,
        text:
          `lint-autofix: fix PR #${pr.number} opened (${pr.url}) by ${pr.authorLogin ?? "unknown"} ` +
          `covering ${changes.length} file(s), whitespace-only changes, via MGOV fix dispatch.`,
      });
      return { conclusion: "success", findings, fixPullRequest: pr };
    }

    const branch = `recipes/lint-autofix-${String(createId()).slice(0, 8)}`;
    const pr = await source.createFixPullRequest(owner, name, {
      baseSha,
      branch,
      changes,
      title,
      body,
    });
    findings.push({
      label: "verified",
      evidence: true,
      text:
        `lint-autofix: fix PR #${pr.number} opened (${pr.url}) by ${pr.authorLogin ?? "unknown"} ` +
        `covering ${changes.length} file(s), whitespace-only changes.`,
    });
    return { conclusion: "success", findings, fixPullRequest: pr };
  };
}
