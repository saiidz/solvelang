import assert from "node:assert/strict";
import test from "node:test";

import {
  applyLintFixes,
  createLintAutofixExecutor,
  isFormattingOnlyChange,
  lintClean,
} from "../src/lint-autofix.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 3 lint-autofix executor: the five
// whitespace-only rules, the formatting-only guard, grading counts
// against a seeded ground truth, fix-PR creation under the
// token's ACTUAL identity, and idempotency.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";

const TIDY = `${HEADER}\n\nexport function tidy() {\n  return 1;\n}\n`;
const MESSY_TRAILING = `${HEADER}\n\nexport function messy() {   \n  return 2;  \n}`;
const MESSY_TRAILING_FIXED = `${HEADER}\n\nexport function messy() {\n  return 2;\n}\n`;
const MESSY_TABS = `${HEADER}\n\nexport function tabbed() {\n\treturn 3;\n}\n\n\n\nexport const after = 4;\n`;
const MESSY_TABS_FIXED = `${HEADER}\n\nexport function tabbed() {\n  return 3;\n}\n\nexport const after = 4;\n`;

const FILES = {
  "src/lint/tidy.js": TIDY,
  "src/lint/messy-trailing.js": MESSY_TRAILING,
  "src/lint/messy-tabs.js": MESSY_TABS,
  "src/other.js": MESSY_TRAILING, // outside the include prefix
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
      return { number: 11, url: "https://github.com/octo/widgets/pull/11", authorLogin: prAuthor, commitSha: "cafe" };
    },
  };
}

const DEF = createRegistry().get("lint-autofix");
const OPTS = { includePrefixes: ["src/lint/"] };

test("the five rules: CRLF, trailing whitespace, leading tabs, blank runs, final newline", () => {
  assert.equal(lintClean(TIDY), true);
  assert.equal(applyLintFixes(MESSY_TRAILING), MESSY_TRAILING_FIXED);
  assert.equal(applyLintFixes(MESSY_TABS), MESSY_TABS_FIXED);
  assert.equal(applyLintFixes("a\r\nb\r\n"), "a\nb\n");
  assert.equal(applyLintFixes("a\n\n\n\nb"), "a\n\nb\n");
  assert.equal(applyLintFixes(""), "\n");
  // Content tabs (not leading) are never touched.
  assert.equal(applyLintFixes('const s = "a\tb";\n'), 'const s = "a\tb";\n');
});

test("guard: formatting changes pass, any content change fails", () => {
  assert.equal(isFormattingOnlyChange(MESSY_TABS, MESSY_TABS_FIXED), true);
  assert.equal(isFormattingOnlyChange(MESSY_TABS, MESSY_TABS_FIXED.replace("return 3", "return 4")), false);
  assert.equal(isFormattingOnlyChange("a b", "ab"), true); // whitespace-only difference
});

test("scan grading: counts match the seeded ground truth exactly", async () => {
  const source = fakeSource();
  const execute = createLintAutofixExecutor({ source, createId: () => "run-abcdef123456" });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { ...OPTS },
  });
  assert.equal(outcome.findings.length, 3);
  assert.deepEqual(outcome.findings.map((f) => f.label).sort(), ["failed", "failed", "verified"]);
  assert.equal(outcome.conclusion, "failure");
  assert.equal(source.created.length, 0);
});

test("fix run: one PR, whitespace-only changes, actual author stated", async () => {
  const source = fakeSource();
  const execute = createLintAutofixExecutor({ source, createId: () => "run-abcdef123456" });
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
  assert.deepEqual(changes.map((c) => c.path).sort(), ["src/lint/messy-tabs.js", "src/lint/messy-trailing.js"]);
  for (const change of changes) {
    assert.equal(isFormattingOnlyChange(FILES[change.path], change.content), true, change.path);
    assert.equal(lintClean(change.content), true, change.path);
  }
  const fixFinding = outcome.findings[outcome.findings.length - 1];
  assert.equal(fixFinding.label, "verified");
  assert.match(fixFinding.text, /solvelang-process-solution\[bot\]/);
});

test("fix run on a tidy repo opens no PR (idempotent)", async () => {
  const source = fakeSource();
  source.listBlobPaths = async () => ["src/lint/tidy.js"];
  const execute = createLintAutofixExecutor({ source, createId: () => "run-abcdef123456" });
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
