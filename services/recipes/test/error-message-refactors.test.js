import assert from "node:assert/strict";
import test from "node:test";

import {
  applyErrorMessageFixes,
  createErrorMessageRefactorsExecutor,
  isStringOnlyChange,
  scanErrorLiterals,
  stringSkeleton,
} from "../src/error-message-refactors.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 4 error-message-refactors executor: the
// config-driven replacements, the string-only diff guard,
// detection of unrewritable message constructions, grading counts
// against a seeded ground truth, fix-PR creation under the
// token's ACTUAL identity, and idempotency.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";
const MESSAGES = [
  { from: "bad input", to: "Invalid request: the input must be a non-empty string" },
  { from: "it broke", to: "Upstream request failed: see the attached cause" },
];

const UNCLEAR = `${HEADER}\n\nexport function parseInput(value) {\n  if (!value) throw new Error("bad input");\n  return value;\n}\n\nexport function fetchThing() {\n  throw new Error("it broke");\n}\n`;
const UNCLEAR_FIXED = `${HEADER}\n\nexport function parseInput(value) {\n  if (!value) throw new Error("Invalid request: the input must be a non-empty string");\n  return value;\n}\n\nexport function fetchThing() {\n  throw new Error("Upstream request failed: see the attached cause");\n}\n`;
const CLEAR = `${HEADER}\n\nexport function parseInput(value) {\n  if (!value) throw new Error("Invalid request: the input must be a non-empty string");\n  return value;\n}\n`;
const DYNAMIC = `${HEADER}\n\nexport function failWith(code) {\n  throw new Error(\`request failed with code \${code}\`);\n}\n`;
const NO_ERRORS = `${HEADER}\n\nexport const plain = "bad input";\n`;

const FILES = {
  "src/errors/unclear.js": UNCLEAR,
  "src/errors/clear.js": CLEAR,
  "src/errors/dynamic.js": DYNAMIC,
  "src/errors/plain.js": NO_ERRORS,
};

function fakeSource({ prAuthor = "solvelang-process-solution[bot]" } = {}) {
  const created = [];
  return {
    created,
    async listBlobPaths() {
      return [...Object.keys(FILES), "README.md"];
    },
    async getFileBytesAtRef(owner, repo, path) {
      const text = FILES[path];
      return text === undefined ? null : Buffer.from(text, "utf8");
    },
    async createFixPullRequest(owner, repo, args) {
      created.push(args);
      return { number: 15, url: "https://github.com/octo/widgets/pull/15", authorLogin: prAuthor, commitSha: "cafe" };
    },
  };
}

const DEF = createRegistry().get("error-message-refactors");
const OPTS = { includePrefixes: ["src/errors/"], messages: MESSAGES };

test("scan: literals found with raw text; template construction is unrewritable", () => {
  const scan = scanErrorLiterals(UNCLEAR);
  assert.deepEqual(scan.literals.map((l) => l.raw), ["bad input", "it broke"]);
  assert.equal(scan.unrewritable, false);
  assert.equal(scanErrorLiterals(DYNAMIC).unrewritable, true);
  // A plain string that is not an error message is not a literal here.
  assert.equal(scanErrorLiterals(NO_ERRORS).literals.length, 0);
});

test("fix: only the configured messages change, everything else byte-identical", () => {
  assert.equal(applyErrorMessageFixes(UNCLEAR, MESSAGES), UNCLEAR_FIXED);
  assert.equal(applyErrorMessageFixes(CLEAR, MESSAGES), CLEAR);
});

test("string-only guard: skeleton equality decides", () => {
  assert.equal(isStringOnlyChange(UNCLEAR, UNCLEAR_FIXED), true);
  assert.equal(isStringOnlyChange(UNCLEAR, UNCLEAR_FIXED.replace("return value", "return 42")), false);
  assert.equal(isStringOnlyChange(UNCLEAR, UNCLEAR_FIXED.replace('Error("Upstream', 'Error("Changed')), true);
  const skel = stringSkeleton('const a = "x"; // "not a string in a comment, still counted naively"');
  assert.equal(skel.literals, 2); // naive by design: fails closed, never open
});

test("scan grading: counts match the seeded ground truth exactly", async () => {
  const source = fakeSource();
  const execute = createErrorMessageRefactorsExecutor({ source, createId: () => "run-abcdef123456" });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { ...OPTS },
  });
  // plain.js has no error literals -> no finding.
  assert.equal(outcome.findings.length, 3);
  assert.deepEqual(outcome.findings.map((f) => f.label).sort(), ["failed", "unverified", "verified"]);
  assert.equal(outcome.conclusion, "failure");
  assert.equal(source.created.length, 0);
});

test("no configured messages: honest unverified, nothing scanned or opened", async () => {
  const source = fakeSource();
  const execute = createErrorMessageRefactorsExecutor({ source, createId: () => "run-abcdef123456" });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { includePrefixes: ["src/errors/"] },
  });
  assert.equal(outcome.conclusion, "failure");
  assert.equal(outcome.findings.length, 1);
  assert.equal(outcome.findings[0].label, "unverified");
  assert.equal(source.created.length, 0);
});

test("fix run: one PR, string-only changes, actual author stated", async () => {
  const source = fakeSource();
  const execute = createErrorMessageRefactorsExecutor({ source, createId: () => "run-abcdef123456" });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { ...OPTS, mode: "fix" },
  });
  assert.equal(outcome.conclusion, "success");
  assert.equal(source.created.length, 1);
  const changes = source.created[0].changes;
  assert.deepEqual(changes.map((c) => c.path), ["src/errors/unclear.js"]);
  assert.equal(changes[0].content, UNCLEAR_FIXED);
  assert.equal(isStringOnlyChange(UNCLEAR, changes[0].content), true);
  const fixFinding = outcome.findings[outcome.findings.length - 1];
  assert.equal(fixFinding.label, "verified");
  assert.match(fixFinding.text, /solvelang-process-solution\[bot\]/);
});

test("fix run with nothing unclear opens no PR (idempotent)", async () => {
  const source = fakeSource();
  source.listBlobPaths = async () => ["src/errors/clear.js"];
  const execute = createErrorMessageRefactorsExecutor({ source, createId: () => "run-abcdef123456" });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { ...OPTS, mode: "fix" },
  });
  assert.equal(outcome.conclusion, "success");
  assert.equal(source.created.length, 0);
});
