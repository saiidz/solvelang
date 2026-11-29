// Dependency + secret scanner executor — Recipes Stage 6.
//
// Deterministic only: no model calls. This is an ADVISORY recipe:
// it never changes code and never opens a PR, in either mode. Its
// artifact is the graded receipt — a secret-hygiene + dependency-
// hygiene digest computed from the repo tree at the base SHA:
//
//   SECRETS — every in-scope text file is scanned for a small set
//   of high-confidence credential patterns (exported below). A
//   hit grades the file failed. Findings name the pattern and the
//   line numbers ONLY — a secret's value is never copied into a
//   finding, a receipt, or a log.
//
//   DEPENDENCIES — every package.json is parsed; the digest
//   counts exact-pinned vs ranged version specifiers and whether
//   a lockfile exists beside it. Ranged specifiers grade the file
//   failed (hygiene), an unparsable package.json grades it
//   unverified.
//
//   CVE HONESTY: no vulnerability database is bundled or consulted
//   by this version, so the digest makes NO CVE claims — it is a
//   hygiene inventory (secrets, pinning, lockfiles), and says so.
//
// Options (config entry options):
//   extensions        file extensions to scan (default below)
//   includePrefixes   only paths under these prefixes (default: all)
//   excludePrefixes   skip paths under these prefixes
//                     (default: ["node_modules/", ".git/"])
// (mode is accepted for config symmetry and ignored: advisory
// only, stated in the digest finding of every run.)

import { decodeText, selectFiles } from "./license-headers.js";

export const DEFAULT_SCAN_EXTENSIONS = Object.freeze([
  ".js", ".mjs", ".cjs", ".ts", ".json", ".txt", ".md",
  ".yml", ".yaml", ".env", ".sh",
]);

export const SECRET_PATTERNS = Object.freeze([
  { id: "aws-access-key-id", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { id: "github-token", regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{22,}\b/g },
  { id: "private-key-header", regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g },
  { id: "generic-credential-assignment", regex: /\b(?:api[_-]?key|apikey|secret|passwd|password)\b\s*[:=]\s*["'][^"'\s]{8,}["']/gi },
]);

// Returns [{ pattern, line }] — pattern ids and 1-based line
// numbers only, never the matched text.
export function scanSecrets(text) {
  const hits = [];
  const lines = String(text ?? "").split("\n");
  for (const { id, regex } of SECRET_PATTERNS) {
    lines.forEach((line, index) => {
      regex.lastIndex = 0;
      if (regex.test(line)) hits.push({ pattern: id, line: index + 1 });
    });
  }
  return hits.sort((a, b) => a.line - b.line || (a.pattern < b.pattern ? -1 : 1));
}

const EXACT_PIN = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

export function dependencyHygiene(parsed) {
  const deps = {
    ...(parsed?.dependencies ?? {}),
    ...(parsed?.devDependencies ?? {}),
  };
  const entries = Object.entries(deps).filter(([, v]) => typeof v === "string");
  const ranged = entries
    .filter(([, v]) => !EXACT_PIN.test(v.trim()))
    .map(([name, v]) => ({ name, specifier: v }));
  return { total: entries.length, pinned: entries.length - ranged.length, ranged };
}

const LOCKFILES = Object.freeze(["package-lock.json", "yarn.lock", "pnpm-lock.yaml"]);

// createDependencySecretScannerExecutor({ source }) — analysis
// surface only; no dispatch exists for this recipe.
export function createDependencySecretScannerExecutor({ source } = {}) {
  return async function executeDependencySecretScanner({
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
        : DEFAULT_SCAN_EXTENSIONS;
    const paths = selectFiles(await source.listBlobPaths(owner, name, baseSha), {
      extensions,
      includePrefixes: options.includePrefixes,
      excludePrefixes: options.excludePrefixes,
    });
    const tree = await source.listBlobPaths(owner, name, baseSha);

    const findings = [];
    let filesScanned = 0;
    let filesSkipped = 0;
    let secretHits = 0;
    let depTotal = 0;
    let depPinned = 0;
    let depRanged = 0;
    let anyFailed = false;

    for (const path of paths) {
      const bytes = await source.getFileBytesAtRef(owner, name, path, baseSha);
      const text = bytes === null ? null : decodeText(bytes);
      if (text === null) {
        filesSkipped += 1;
        continue;
      }
      filesScanned += 1;

      const hits = scanSecrets(text);
      if (hits.length > 0) {
        secretHits += hits.length;
        anyFailed = true;
        const where = hits.map((hit) => `${hit.pattern} (line ${hit.line})`).join(", ");
        findings.push({
          label: "failed",
          evidence: true,
          text: `dependency-secret-scanner: ${path} contains likely credential material: ${where}. Values are never reproduced in this receipt — rotate the credential and remove it from the repository.`,
        });
      }

      if (path === "package.json" || path.endsWith("/package.json")) {
        let parsed = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
        if (!parsed || typeof parsed !== "object") {
          findings.push({
            label: "unverified",
            text: `dependency-secret-scanner: ${path} could not be parsed as JSON, so its dependencies were not inventoried.`,
          });
          continue;
        }
        const hygiene = dependencyHygiene(parsed);
        depTotal += hygiene.total;
        depPinned += hygiene.pinned;
        depRanged += hygiene.ranged.length;
        const dir = path.slice(0, path.length - "package.json".length);
        const hasLockfile = LOCKFILES.some((lock) => tree.includes(dir + lock));
        if (hygiene.ranged.length > 0) {
          anyFailed = true;
          const list = hygiene.ranged.map((dep) => `${dep.name}@${dep.specifier}`).join(", ");
          findings.push({
            label: "failed",
            evidence: true,
            text: `dependency-secret-scanner: ${path} has ${hygiene.ranged.length} ranged dependency specifier(s): ${list}. Exact pins plus a lockfile make builds reproducible.`,
          });
        }
        findings.push({
          label: "verified",
          evidence: true,
          text: `dependency-secret-scanner: ${path} inventoried — ${hygiene.total} dependencies (${hygiene.pinned} exact-pinned, ${hygiene.ranged.length} ranged), lockfile ${hasLockfile ? "present" : "ABSENT"} in ${dir || "./"}.`,
        });
      }
    }

    findings.push({
      label: anyFailed ? "failed" : "verified",
      evidence: true,
      text:
        `dependency-secret-scanner: digest — ${filesScanned} file(s) scanned (${filesSkipped} skipped as undecodable), ` +
        `${secretHits} likely-credential hit(s), ${depTotal} dependencies (${depPinned} exact-pinned, ${depRanged} ranged). ` +
        `Advisory only: this recipe proposes no changes, and no CVE database is consulted by this version, so no CVE claims are made.`,
    });
    return { conclusion: anyFailed ? "failure" : "success", findings };
  };
}
