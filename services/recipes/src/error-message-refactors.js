// Error-message-refactors executor — Recipes Stage 4.
//
// Deterministic only: no model calls. This recipe is CONFIG-DRIVEN:
// the per-repo config entry lists exact message replacements
// (options.messages: [{ from, to }]) — the unclear error strings
// the repo owner wants replaced, and the clearer text to replace
// them with. The recipe invents no wording of its own.
//
//   - check: scan the repo's JS/TS files at the base SHA. A file
//     with error literals is graded verified (no configured `from`
//     message present and every error literal rewritable), failed
//     (a configured `from` message is present), or unverified
//     (the file could not be read/decoded, or it builds an error
//     message this recipe does not rewrite: a template literal, a
//     concatenation, or a literal that does not close on the line
//     where the Error is constructed). Files with no error
//     literals produce no finding.
//   - fix: the same scan, then ONE governed fix PR replacing each
//     configured `from` message with its `to` text inside the
//     string literal only. Delivery modes are the license-headers
//     ones (direct token, or MGOV dispatch as
//     solvelang-process-solution[bot]). No silent fallback.
//
// Detection scope (v1, stated honestly): single-line constructions
//   new Error("...") / new TypeError("...") / RangeError /
//   ReferenceError / SyntaxError with a single- or double-quoted
//   literal that closes on the same line. The literal's RAW source
//   text (escapes untouched) is compared to the configured `from`.
//
// THE STRING-ONLY DIFF GUARD (this stage's named guard): a fix
// may change ONLY the contents of string literals. The executor
// verifies, for every changed file, that the string skeleton —
// the file with every string literal's contents blanked — is
// byte-identical before and after, and that the literal count is
// unchanged (isStringOnlyChange). A failed guard grades the file
// unverified and dispatches nothing for it.
//
// Options (config entry options):
//   mode              "check" | "fix" (default "check")
//   messages          [{ from, to }] exact replacements (required;
//                     without them the run grades unverified —
//                     the recipe has nothing configured to apply)
//   extensions        file extensions to scan (default below)
//   includePrefixes   only paths under these prefixes (default: all)
//   excludePrefixes   skip paths under these prefixes
//                     (default: ["node_modules/", ".git/"])

import { decodeText, selectFiles } from "./license-headers.js";

export const DEFAULT_ERROR_EXTENSIONS = Object.freeze([".js", ".mjs", ".cjs", ".ts"]);

const ERROR_CTOR = /\b(?:Error|TypeError|RangeError|ReferenceError|SyntaxError)\(\s*(["'`])/g;
const ERROR_LITERAL = /\b(?:Error|TypeError|RangeError|ReferenceError|SyntaxError)\(\s*(["'])((?:\\.|(?!\1).)*)\1\s*\)/g;

// Scans one text for error literals. Returns
// { literals: [{ raw, quote, index }], unrewritable: boolean } —
// a literal is one whose raw source text sits inside a matched
// Error("...") construction; unrewritable is true when an Error
// construction opens a string that this recipe does not rewrite
// (backtick template, or a quote that never closes on the line).
export function scanErrorLiterals(text) {
  const literals = [];
  let unrewritable = false;
  for (const line of String(text ?? "").split("\n")) {
    ERROR_CTOR.lastIndex = 0;
    let ctor;
    while ((ctor = ERROR_CTOR.exec(line)) !== null) {
      if (ctor[1] === "`") {
        unrewritable = true;
        continue;
      }
      // Does a full literal close on this line from here?
      const rest = line.slice(ctor.index);
      const match = new RegExp(ERROR_LITERAL.source).exec(rest);
      if (!match || match.index !== 0) {
        unrewritable = true;
      }
    }
  }
  ERROR_LITERAL.lastIndex = 0;
  let m;
  const whole = String(text ?? "");
  while ((m = ERROR_LITERAL.exec(whole)) !== null) {
    literals.push({ raw: m[2], quote: m[1] });
  }
  return { literals, unrewritable };
}

export function applyErrorMessageFixes(text, messages) {
  const byFrom = new Map((messages ?? []).map((entry) => [entry.from, entry.to]));
  return String(text ?? "").replace(ERROR_LITERAL, (wholeMatch, quote, raw) => {
    if (!byFrom.has(raw)) return wholeMatch;
    // Rebuild preserving everything outside the literal's contents
    // byte-exactly: prefix through the opening quote, the clearer
    // text, then the remainder from the closing quote on.
    const start = wholeMatch.indexOf(quote);
    return (
      wholeMatch.slice(0, start + 1) +
      byFrom.get(raw) +
      wholeMatch.slice(start + 1 + raw.length)
    );
  });
}

// The string skeleton: the text with every string literal's
// contents removed (quotes kept). Handles '...', "..." and
// `...` with backslash escapes; template ${} nesting is treated
// as literal content (a simplification that can only make the
// guard fail closed on exotic files, never pass a bad change).
export function stringSkeleton(text) {
  const s = String(text ?? "");
  let out = "";
  let i = 0;
  let count = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      count += 1;
      out += ch;
      i += 1;
      while (i < s.length) {
        if (s[i] === "\\") {
          i += 2;
          continue;
        }
        if (s[i] === ch) {
          i += 1;
          break;
        }
        i += 1;
      }
      out += ch;
      continue;
    }
    out += ch;
    i += 1;
  }
  return { skeleton: out, literals: count };
}

// The guard: skeletons byte-identical and literal counts equal.
export function isStringOnlyChange(beforeRaw, afterRaw) {
  const before = stringSkeleton(beforeRaw);
  const after = stringSkeleton(afterRaw);
  return before.skeleton === after.skeleton && before.literals === after.literals;
}

function normalizeMessages(options) {
  if (!Array.isArray(options?.messages)) return [];
  return options.messages.filter(
    (entry) =>
      entry &&
      typeof entry.from === "string" &&
      entry.from !== "" &&
      typeof entry.to === "string" &&
      entry.to !== "" &&
      entry.from !== entry.to
  );
}

// createErrorMessageRefactorsExecutor({ source, createId,
// dispatchFix, fixViaMgov }) — same injected surfaces as the
// license-headers executor.
export function createErrorMessageRefactorsExecutor({
  source,
  createId = () => "run",
  dispatchFix = null,
  fixViaMgov = false,
} = {}) {
  return async function executeErrorMessageRefactors({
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
    const messages = normalizeMessages(options);
    if (messages.length === 0) {
      return {
        conclusion: "failure",
        findings: [
          {
            label: "unverified",
            text: "error-message-refactors: no message replacements are configured (options.messages), so the recipe has nothing to check or apply. This recipe is config-driven and invents no wording.",
          },
        ],
      };
    }
    const froms = new Set(messages.map((entry) => entry.from));
    const [owner, name] = String(repo).split("/");
    const extensions =
      Array.isArray(options.extensions) && options.extensions.length > 0
        ? options.extensions
        : DEFAULT_ERROR_EXTENSIONS;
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
          text: `error-message-refactors: ${path} could not be read or decoded at the base SHA.`,
        });
        continue;
      }
      const { literals, unrewritable } = scanErrorLiterals(text);
      if (literals.length === 0 && !unrewritable) continue;
      if (unrewritable) {
        findings.push({
          label: "unverified",
          text: `error-message-refactors: ${path} builds an error message this recipe does not rewrite (template literal, concatenation, or a literal that does not close on one line).`,
        });
        continue;
      }
      const hits = literals.filter((literal) => froms.has(literal.raw));
      if (hits.length === 0) {
        findings.push({
          label: "verified",
          evidence: true,
          text: `error-message-refactors: ${path} contains no configured unclear error message.`,
        });
        continue;
      }
      const fixed = applyErrorMessageFixes(text, messages);
      if (!isStringOnlyChange(text, fixed)) {
        findings.push({
          label: "unverified",
          text: `error-message-refactors: ${path} could not be rewritten as a string-only change, so no change was proposed for it.`,
        });
        continue;
      }
      failed.push({ path, content: fixed });
      findings.push({
        label: "failed",
        evidence: true,
        text: `error-message-refactors: ${path} contains ${hits.length} configured unclear error message(s) with clearer replacements configured.`,
      });
    }

    if (mode === "check" || failed.length === 0) {
      return { conclusion: failed.length > 0 ? "failure" : "success", findings };
    }

    const changes = failed;
    const title = "recipes(error-message-refactors): clearer error messages";
    const body =
      "Opened by the SolveLang Recipes error-message-refactors recipe (Stage 4). " +
      "String-only changes: each configured unclear error message was replaced with the " +
      "clearer text configured in `.github/solvelang-recipes.json`. Nothing outside the " +
      "string literals was touched (verified by the string-only diff guard).";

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
            `error-message-refactors: fix dispatch via MGOV failed (${code}) — no fix PR was opened ` +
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
          `error-message-refactors: fix PR #${pr.number} opened (${pr.url}) by ${pr.authorLogin ?? "unknown"} ` +
          `covering ${changes.length} file(s), string-only changes, via MGOV fix dispatch.`,
      });
      return { conclusion: "success", findings, fixPullRequest: pr };
    }

    const branch = `recipes/error-message-refactors-${String(createId()).slice(0, 8)}`;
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
        `error-message-refactors: fix PR #${pr.number} opened (${pr.url}) by ${pr.authorLogin ?? "unknown"} ` +
        `covering ${changes.length} file(s), string-only changes.`,
    });
    return { conclusion: "success", findings, fixPullRequest: pr };
  };
}
