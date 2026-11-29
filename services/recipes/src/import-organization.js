// Import-organization executor — Recipes Stage 2.
//
// Deterministic only: no model calls. Two modes, selected by the
// per-repo config entry's options.mode ("check" default, "fix"):
//   - check: scan the repo's JS/TS files at the base SHA and grade
//     each file that HAS imports — verified (its head import block
//     is already in the canonical order below), failed (the block
//     differs from the canonical order), unverified (the file could
//     not be read/decoded, uses multi-line import statements, or
//     has imports outside the head block — none of which this
//     recipe rewrites). Files with no import statements at all are
//     outside this recipe's domain and produce no finding.
//   - fix: the same scan, then ONE governed fix PR carrying the
//     organized text for the failed files. Delivery modes are the
//     license-headers ones (see license-headers.js): direct under
//     the injected token, or dispatch via MGOV
//     (RECIPES_FIX_VIA_MGOV=1) so MGOV opens the PR as
//     solvelang-process-solution[bot]. No silent fallback.
//
// The canonical organization (documented, deterministic):
//   The head import block is the run of lines starting at the
//   file's first import statement and ending at its last import
//   statement, where every line in between is a single-line import
//   statement, a // comment line, or a blank line. Everything
//   before the block (e.g. a license header) and after it is never
//   touched. Inside the block: side-effect imports
//   (import "./x";) come first, then all other imports; each group
//   is sorted by module specifier (code-unit order), ties broken
//   by the full statement text. // comment lines directly above an
//   import (blank lines do not break the attachment) move with
//   that import; blank lines inside the block are dropped. The
//   organized block is therefore a permutation of the original
//   block's non-blank lines — and the executor VERIFIES that
//   (isImportBlockPermutation) before any fix is dispatched: a
//   failed self-check grades the file unverified and dispatches
//   nothing for it. No statement is ever edited, merged, or
//   removed; specifiers and bindings are byte-identical.
//
// Scope limits (v1, stated honestly): JS/TS modules only
// (.js/.mjs/.cjs/.ts); single-line import statements only;
// CRLF files are analyzed and written with LF endings (the same
// normalization the license-headers fix applies).
//
// Options (config entry options):
//   mode              "check" | "fix" (default "check")
//   extensions        file extensions to scan (default below)
//   includePrefixes   only paths under these prefixes (default: all)
//   excludePrefixes   skip paths under these prefixes
//                     (default: ["node_modules/", ".git/"])

import { decodeText, selectFiles } from "./license-headers.js";

export const DEFAULT_IMPORT_EXTENSIONS = Object.freeze([".js", ".mjs", ".cjs", ".ts"]);

const IMPORT_LINE = /^import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"];?\s*$/;
const SIDE_EFFECT_LINE = /^import\s*['"][^'"]+['"];?\s*$/;
const IMPORT_START = /^import\s/;
const COMMENT_LINE = /^\s*\/\//;

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Analyzes one file's import block. Returns one of:
//   { status: "none" }                          no import statements
//   { status: "multiline" }                     an import statement
//                                               spans lines
//   { status: "split" }                         imports exist after
//                                               the head block
//   { status: "ok", organizedText, blockStart, blockEnd }
// `text` is LF-normalized by the caller-visible helpers below.
export function analyzeImports(rawText) {
  const text = String(rawText ?? "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");

  let firstImport = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (IMPORT_LINE.test(lines[i])) {
      firstImport = i;
      break;
    }
    if (IMPORT_START.test(lines[i])) {
      return { status: "multiline" };
    }
  }
  if (firstImport === -1) return { status: "none" };

  const entries = [];
  let pendingComments = [];
  let lastImport = firstImport;
  let i = firstImport;
  for (; i < lines.length; i += 1) {
    const line = lines[i];
    const match = IMPORT_LINE.exec(line);
    if (match) {
      entries.push({
        specifier: match[1],
        sideEffect: SIDE_EFFECT_LINE.test(line),
        comments: pendingComments,
        text: line.replace(/\s+$/, ""),
      });
      pendingComments = [];
      lastImport = i;
      continue;
    }
    if (IMPORT_START.test(line)) return { status: "multiline" };
    if (COMMENT_LINE.test(line)) {
      pendingComments.push(line.replace(/\s+$/, ""));
      continue;
    }
    if (line.trim() === "") continue;
    break;
  }

  // Imports after the head block are outside this recipe's reach.
  for (let j = i; j < lines.length; j += 1) {
    if (IMPORT_LINE.test(lines[j]) || IMPORT_START.test(lines[j])) {
      return { status: "split" };
    }
  }

  const organized = [...entries].sort((a, b) => {
    if (a.sideEffect !== b.sideEffect) return a.sideEffect ? -1 : 1;
    return compareText(a.specifier, b.specifier) || compareText(a.text, b.text);
  });
  const blockLines = [];
  for (const entry of organized) {
    blockLines.push(...entry.comments, entry.text);
  }
  const organizedText = [
    ...lines.slice(0, firstImport),
    ...blockLines,
    ...lines.slice(lastImport + 1),
  ].join("\n");
  return { status: "ok", organizedText, blockStart: firstImport, blockEnd: lastImport };
}

export function organizeImports(text) {
  const analysis = analyzeImports(text);
  return analysis.status === "ok" ? analysis.organizedText : null;
}

export function importsOrganized(text) {
  const analysis = analyzeImports(text);
  return analysis.status === "ok" && analysis.organizedText === String(text ?? "").replace(/\r\n/g, "\n");
}

// The fix safety guard: `after` must be exactly `before` with only
// the head import block's non-blank lines permuted — same prefix,
// same tail, same multiset of non-blank lines overall.
export function isImportBlockPermutation(beforeRaw, afterRaw) {
  const before = analyzeImports(beforeRaw);
  const after = analyzeImports(afterRaw);
  if (before.status !== "ok" || after.status !== "ok") return false;
  const beforeLines = String(beforeRaw ?? "").replace(/\r\n/g, "\n").split("\n");
  const afterLines = String(afterRaw ?? "").replace(/\r\n/g, "\n").split("\n");
  const prefix = (ls, end) => ls.slice(0, end).join("\n");
  const tail = (ls, start) => ls.slice(start).join("\n");
  if (prefix(beforeLines, before.blockStart) !== prefix(afterLines, after.blockStart)) return false;
  if (tail(beforeLines, before.blockEnd + 1) !== tail(afterLines, after.blockEnd + 1)) return false;
  const nonBlankSorted = (ls) => ls.filter((l) => l.trim() !== "").sort();
  return (
    JSON.stringify(nonBlankSorted(beforeLines)) === JSON.stringify(nonBlankSorted(afterLines))
  );
}

// createImportOrganizationExecutor({ source, createId, dispatchFix,
// fixViaMgov }) — same injected surfaces as the license-headers
// executor (see license-headers.js for the delivery-mode contract).
export function createImportOrganizationExecutor({
  source,
  createId = () => "run",
  dispatchFix = null,
  fixViaMgov = false,
} = {}) {
  return async function executeImportOrganization({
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
        : DEFAULT_IMPORT_EXTENSIONS;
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
          text: `import-organization: ${path} could not be read or decoded at the base SHA.`,
        });
        continue;
      }
      const analysis = analyzeImports(text);
      if (analysis.status === "none") continue;
      if (analysis.status === "multiline") {
        findings.push({
          label: "unverified",
          text: `import-organization: ${path} uses a multi-line import statement, which this recipe does not rewrite.`,
        });
        continue;
      }
      if (analysis.status === "split") {
        findings.push({
          label: "unverified",
          text: `import-organization: ${path} has import statements outside its head import block, which this recipe does not rewrite.`,
        });
        continue;
      }
      const normalized = text.replace(/\r\n/g, "\n");
      if (analysis.organizedText === normalized) {
        findings.push({
          label: "verified",
          evidence: true,
          text: `import-organization: ${path} imports are in the canonical order.`,
        });
      } else if (!isImportBlockPermutation(text, analysis.organizedText)) {
        // The organizer's own self-check failed: claim nothing and
        // never dispatch a change that is not a pure permutation.
        findings.push({
          label: "unverified",
          text: `import-organization: ${path} could not be organized as a pure import-block permutation, so no change was proposed for it.`,
        });
      } else {
        failed.push({ path, content: analysis.organizedText });
        findings.push({
          label: "failed",
          evidence: true,
          text: `import-organization: ${path} imports are not in the canonical order (side-effect imports first, then by module specifier).`,
        });
      }
    }

    if (mode === "check" || failed.length === 0) {
      // Idempotency, stated plainly (same rule as license-headers):
      // a fix run with nothing to fix opens NO PR.
      return { conclusion: failed.length > 0 ? "failure" : "success", findings };
    }

    const changes = failed;
    const title = "recipes(import-organization): organize imports";
    const body =
      "Opened by the SolveLang Recipes import-organization recipe (Stage 2). " +
      "Import-block-only changes: within each file's head import block, statements were " +
      "reordered to the canonical order configured in `.github/solvelang-recipes.json` " +
      "(side-effect imports first, then by module specifier). No statement was edited, " +
      "merged, or removed, and nothing outside the import blocks was touched.";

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
            `import-organization: fix dispatch via MGOV failed (${code}) — no fix PR was opened ` +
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
          `import-organization: fix PR #${pr.number} opened (${pr.url}) by ${pr.authorLogin ?? "unknown"} ` +
          `covering ${changes.length} file(s), import-block permutations only, via MGOV fix dispatch.`,
      });
      return { conclusion: "success", findings, fixPullRequest: pr };
    }

    const branch = `recipes/import-organization-${String(createId()).slice(0, 8)}`;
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
        `import-organization: fix PR #${pr.number} opened (${pr.url}) by ${pr.authorLogin ?? "unknown"} ` +
        `covering ${changes.length} file(s), import-block permutations only.`,
    });
    return { conclusion: "success", findings, fixPullRequest: pr };
  };
}
