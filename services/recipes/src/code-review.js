// Automated code review executor — Recipes Stage 7.
//
// Deterministic only: no model calls. This is an ANALYSIS recipe:
// it never changes code and never opens a PR, in either mode. Its
// artifact is the graded receipt — a review digest computed from
// the repo tree at the base SHA. (The map's "inline findings on
// every PR" delivery rides the PR surfaces a later integration
// wires; this version delivers the same findings as run receipts
// on scheduled/manual repo runs, and says so.)
//
// The review rules (line-based, documented, deliberately small —
// each is a pattern a human reviewer flags on sight):
//   debug-logging       console.log/debug/info calls left in code
//   leftover-marker     TODO / FIXME / XXX / HACK markers
//   empty-catch         catch blocks with an empty body (same-line
//                       or brace-on-next-line form)
//   loose-equality      == / != comparisons (the == null /
//                       == undefined idiom is allowed)
//   debugger-statement  a bare `debugger;` line
//
// Findings: one failed finding per (file, rule) with the line
// numbers, one verified finding per clean file, and a digest
// summary (failed when any rule hit). Undecodable files grade
// unverified. Nothing about style beyond these rules is claimed.
//
// Options (config entry options):
//   extensions        file extensions to scan (default below)
//   includePrefixes   only paths under these prefixes (default: all)
//   excludePrefixes   skip paths under these prefixes
//                     (default: ["node_modules/", ".git/"])

import { decodeText, selectFiles } from "./license-headers.js";

export const DEFAULT_REVIEW_EXTENSIONS = Object.freeze([".js", ".mjs", ".cjs", ".ts"]);

export const REVIEW_RULES = Object.freeze([
  {
    id: "debug-logging",
    description: "console logging left in code",
    testLine: (line) => /\bconsole\.(log|debug|info)\s*\(/.test(line),
  },
  {
    id: "leftover-marker",
    description: "TODO/FIXME/XXX/HACK marker",
    testLine: (line) => /\b(TODO|FIXME|XXX|HACK)\b/.test(line),
  },
  {
    id: "debugger-statement",
    description: "debugger statement left in code",
    testLine: (line) => /^\s*debugger\s*;?\s*$/.test(line),
  },
  {
    id: "loose-equality",
    description: "loose equality (== or !=) instead of strict equality",
    testLine: (line) => {
      const cleaned = line
        .replace(/==\s*null\b/g, "")
        .replace(/==\s*undefined\b/g, "")
        .replace(/!=\s*null\b/g, "")
        .replace(/!=\s*undefined\b/g, "");
      return /(?<![=!<>])==(?!=)/.test(cleaned) || /!=(?!=)/.test(cleaned);
    },
  },
]);

const EMPTY_CATCH_LINE = /catch\s*(\([^)]*\))?\s*\{\s*\}/;
const CATCH_OPEN_LINE = /catch\s*(\([^)]*\))?\s*\{\s*$/;

// Returns [{ rule, lines: [n, ...] }] for one file's text.
export function reviewFile(text) {
  const lines = String(text ?? "").split("\n");
  const hits = new Map();
  const add = (rule, lineNo) => {
    if (!hits.has(rule)) hits.set(rule, []);
    hits.get(rule).push(lineNo);
  };
  lines.forEach((line, index) => {
    for (const rule of REVIEW_RULES) {
      if (rule.testLine(line)) add(rule.id, index + 1);
    }
    if (EMPTY_CATCH_LINE.test(line)) add("empty-catch", index + 1);
    else if (CATCH_OPEN_LINE.test(line)) {
      const next = lines[index + 1] ?? "";
      if (/^\s*\}\s*$/.test(next)) add("empty-catch", index + 1);
    }
  });
  return [...hits.entries()].map(([rule, ruleLines]) => ({ rule, lines: ruleLines }));
}

export const REVIEW_RULE_DESCRIPTIONS = Object.freeze({
  "debug-logging": "console logging left in code",
  "leftover-marker": "TODO/FIXME/XXX/HACK marker",
  "empty-catch": "catch block with an empty body swallows errors",
  "loose-equality": "loose equality (== or !=) instead of strict equality",
  "debugger-statement": "debugger statement left in code",
});

// createCodeReviewExecutor({ source }) — analysis surface only.
export function createCodeReviewExecutor({ source } = {}) {
  return async function executeCodeReview({
    definition,
    repo,
    trigger,
    baseSha,
    options = {},
  }) {
    const [owner, name] = String(repo).split("/");
    const extensions =
      Array.isArray(options.extensions) && options.extensions.length > 0
        ? options.extensions
        : DEFAULT_REVIEW_EXTENSIONS;
    const paths = selectFiles(await source.listBlobPaths(owner, name, baseSha), {
      extensions,
      includePrefixes: options.includePrefixes,
      excludePrefixes: options.excludePrefixes,
    });

    const findings = [];
    let filesReviewed = 0;
    let totalHits = 0;
    const perRule = new Map();
    for (const path of paths) {
      const bytes = await source.getFileBytesAtRef(owner, name, path, baseSha);
      const text = bytes === null ? null : decodeText(bytes);
      if (text === null) {
        findings.push({
          label: "unverified",
          text: `code-review: ${path} could not be read or decoded at the base SHA.`,
        });
        continue;
      }
      filesReviewed += 1;
      const hits = reviewFile(text);
      if (hits.length === 0) {
        findings.push({
          label: "verified",
          evidence: true,
          text: `code-review: ${path} — no review rule hits.`,
        });
        continue;
      }
      for (const hit of hits) {
        totalHits += hit.lines.length;
        perRule.set(hit.rule, (perRule.get(hit.rule) ?? 0) + hit.lines.length);
        findings.push({
          label: "failed",
          evidence: true,
          text: `code-review: ${path} line(s) ${hit.lines.join(", ")}: ${REVIEW_RULE_DESCRIPTIONS[hit.rule]}.`,
        });
      }
    }

    const ruleSummary = [...perRule.entries()]
      .sort()
      .map(([rule, count]) => `${rule}×${count}`)
      .join(", ");
    findings.push({
      label: totalHits > 0 ? "failed" : "verified",
      evidence: true,
      text:
        `code-review: digest — ${filesReviewed} file(s) reviewed, ${totalHits} rule hit(s)${ruleSummary ? ` (${ruleSummary})` : ""}. ` +
        `Analysis only: this recipe proposes no changes; findings are delivered as this run receipt.`,
    });
    return { conclusion: totalHits > 0 ? "failure" : "success", findings };
  };
}
