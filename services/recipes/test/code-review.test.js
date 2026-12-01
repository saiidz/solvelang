import assert from "node:assert/strict";
import test from "node:test";

import { createCodeReviewExecutor, reviewFile } from "../src/code-review.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 7 code-review executor: each rule fires
// on its pattern and only its pattern, the == null idiom is
// allowed, empty catches are caught in both brace forms, and the
// grading matches a seeded ground truth.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";

const CLEAN = `${HEADER}\n\nexport function ok(value) {\n  if (value === null) return 0;\n  try {\n    return JSON.parse(value);\n  } catch {\n    return -1;\n  }\n}\n`;
const SLOPPY = `${HEADER}\n\n// TODO: remove before shipping\nexport function messy(a, b) {\n  console.log("debug", a);\n  debugger;\n  if (a == b) return 1;\n  try { risky(); } catch (err) {}\n  try {\n    other();\n  } catch {\n  }\n  return 0;\n}\n`;

const FILES = {
  "review/clean.js": CLEAN,
  "review/sloppy.js": SLOPPY,
};

function fakeSource() {
  return {
    async listBlobPaths() {
      return [...Object.keys(FILES), "README.md"];
    },
    async getFileBytesAtRef(owner, repo, path) {
      const text = FILES[path];
      return text === undefined ? null : Buffer.from(text, "utf8");
    },
  };
}

const DEF = createRegistry().get("code-review");

test("rules: each pattern fires, the == null idiom and handled catches do not", () => {
  assert.deepEqual(reviewFile(CLEAN), []);
  const hits = new Map(reviewFile(SLOPPY).map((h) => [h.rule, h.lines]));
  assert.deepEqual(hits.get("leftover-marker"), [4]);
  assert.deepEqual(hits.get("debug-logging"), [6]);
  assert.deepEqual(hits.get("debugger-statement"), [7]);
  assert.deepEqual(hits.get("loose-equality"), [8]);
  assert.deepEqual(hits.get("empty-catch"), [9, 12]);
  // Strict equality and the null/undefined idioms never fire.
  assert.deepEqual(reviewFile("if (a === b && c == null && d != undefined) {}\n"), []);
  assert.deepEqual(reviewFile("if (a != b) {}\n"), [{ rule: "loose-equality", lines: [1] }]);
});

test("scan grading: counts match the seeded ground truth exactly", async () => {
  const execute = createCodeReviewExecutor({ source: fakeSource() });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { includePrefixes: ["review/"] },
  });
  assert.equal(outcome.conclusion, "failure");
  // clean verified; sloppy: 5 rule findings; digest failed.
  assert.deepEqual(
    outcome.findings.map((f) => f.label).sort(),
    ["failed", "failed", "failed", "failed", "failed", "failed", "verified"]
  );
  const digest = outcome.findings[outcome.findings.length - 1];
  assert.match(digest.text, /2 file\(s\) reviewed, 6 rule hit\(s\)/);
});

test("clean repo: success with a verified digest", async () => {
  const source = fakeSource();
  source.listBlobPaths = async () => ["review/clean.js"];
  const execute = createCodeReviewExecutor({ source });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { includePrefixes: ["review/"] },
  });
  assert.equal(outcome.conclusion, "success");
  assert.equal(outcome.findings[outcome.findings.length - 1].label, "verified");
});
