// Security review executor — Recipes Stage 8.
//
// Deterministic only: no model calls. This is an ANALYSIS recipe:
// it never changes code and never opens a PR, in either mode. Its
// artifact is the graded receipt — a security review digest
// computed from the repo tree at the base SHA.
//
// The rules (line-based, documented — patterns that are dangerous
// on sight in review):
//   eval-usage             eval(...) executes strings as code
//   function-constructor   new Function(...) — the same, disguised
//   innerhtml-assignment   element.innerHTML = ... (DOM XSS sink)
//   document-write         document.write(...) (DOM XSS sink)
//   dynamic-command-exec   exec/execSync called with a template
//                          literal or a concatenated argument
//                          (command-injection shape)
//   sql-string-building    a .query(...) call whose argument is
//                          built with + or ${} (SQL-injection shape)
//   weak-randomness        Math.random() — not a CSPRNG; flagged
//                          wherever it appears so a human can judge
//                          whether the context is security-relevant
//   insecure-url           a literal http:// URL (localhost and
//                          the W3C namespace URIs are allowed)
//
// Findings mirror the code-review shape: one failed finding per
// (file, rule) with line numbers, one verified per clean file, a
// digest summary. These are pattern findings for a human to
// confirm — the receipt says "review" because context decides
// severity; nothing here claims exploitability.
//
// Options (config entry options):
//   extensions        file extensions to scan (default below)
//   includePrefixes   only paths under these prefixes (default: all)
//   excludePrefixes   skip paths under these prefixes
//                     (default: ["node_modules/", ".git/"])

import { decodeText, selectFiles } from "./license-headers.js";

export const DEFAULT_SECURITY_EXTENSIONS = Object.freeze([".js", ".mjs", ".cjs", ".ts"]);

export const SECURITY_RULES = Object.freeze([
  {
    id: "eval-usage",
    description: "eval() executes a string as code",
    testLine: (line) => /\beval\s*\(/.test(line),
  },
  {
    id: "function-constructor",
    description: "new Function() builds code from a string",
    testLine: (line) => /\bnew\s+Function\s*\(/.test(line),
  },
  {
    id: "innerhtml-assignment",
    description: "innerHTML assignment is a DOM XSS sink",
    testLine: (line) => /\.innerHTML\s*=(?!=)/.test(line),
  },
  {
    id: "document-write",
    description: "document.write() is a DOM XSS sink",
    testLine: (line) => /\bdocument\.write\s*\(/.test(line),
  },
  {
    id: "dynamic-command-exec",
    description: "child_process exec with a dynamically built command (command-injection shape)",
    testLine: (line) =>
      /\bexec(?:Sync)?\s*\(/.test(line) && (line.includes("`") || line.includes("+")),
  },
  {
    id: "sql-string-building",
    description: "SQL query built by string concatenation or interpolation (SQL-injection shape)",
    testLine: (line) =>
      /\.query\s*\(/.test(line) && (line.includes("+") || line.includes("${")),
  },
  {
    id: "weak-randomness",
    description: "Math.random() is not a CSPRNG — confirm the context is not security-relevant",
    testLine: (line) => /\bMath\.random\s*\(/.test(line),
  },
  {
    id: "insecure-url",
    description: "literal http:// URL (plaintext transport)",
    testLine: (line) =>
      /http:\/\//.test(line) &&
      !/http:\/\/(localhost|127\.0\.0\.1)\b/.test(line) &&
      !/http:\/\/www\.w3\.org\//.test(line),
  },
]);

export function securityReviewFile(text) {
  const lines = String(text ?? "").split("\n");
  const hits = new Map();
  lines.forEach((line, index) => {
    for (const rule of SECURITY_RULES) {
      if (rule.testLine(line)) {
        if (!hits.has(rule.id)) hits.set(rule.id, []);
        hits.get(rule.id).push(index + 1);
      }
    }
  });
  return [...hits.entries()].map(([rule, ruleLines]) => ({ rule, lines: ruleLines }));
}

export const SECURITY_RULE_DESCRIPTIONS = Object.freeze(
  Object.fromEntries(SECURITY_RULES.map((rule) => [rule.id, rule.description]))
);

// createSecurityReviewExecutor({ source }) — analysis only.
export function createSecurityReviewExecutor({ source } = {}) {
  return async function executeSecurityReview({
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
        : DEFAULT_SECURITY_EXTENSIONS;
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
          text: `security-review: ${path} could not be read or decoded at the base SHA.`,
        });
        continue;
      }
      filesReviewed += 1;
      const hits = securityReviewFile(text);
      if (hits.length === 0) {
        findings.push({
          label: "verified",
          evidence: true,
          text: `security-review: ${path} — no security rule hits.`,
        });
        continue;
      }
      for (const hit of hits) {
        totalHits += hit.lines.length;
        perRule.set(hit.rule, (perRule.get(hit.rule) ?? 0) + hit.lines.length);
        findings.push({
          label: "failed",
          evidence: true,
          text: `security-review: ${path} line(s) ${hit.lines.join(", ")}: ${SECURITY_RULE_DESCRIPTIONS[hit.rule]}.`,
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
        `security-review: digest — ${filesReviewed} file(s) reviewed, ${totalHits} rule hit(s)${ruleSummary ? ` (${ruleSummary})` : ""}. ` +
        `Pattern findings for a human to confirm; context decides severity. Analysis only: this recipe proposes no changes.`,
    });
    return { conclusion: totalHits > 0 ? "failure" : "success", findings };
  };
}
