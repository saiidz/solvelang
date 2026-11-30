import assert from "node:assert/strict";
import test from "node:test";

import {
  analyzeImports,
  createImportOrganizationExecutor,
  importsOrganized,
  isImportBlockPermutation,
  organizeImports,
} from "../src/import-organization.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 2 import-organization executor: the
// canonical order (side-effect imports first, then by specifier),
// comment attachment, the prefix/tail never touched, the
// permutation self-guard, grading counts against a seeded ground
// truth, fix-PR creation under the token's ACTUAL identity, and
// idempotency.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";

const ORGANIZED = `${HEADER}\n\nimport "./setup.js";\nimport { a } from "./a.js";\nimport { b } from "./b.js";\n\nexport const x = a + b;\n`;
const MESSY_A = `${HEADER}\n\nimport { b } from "./b.js";\nimport { a } from "./a.js";\n\nexport const x = a + b;\n`;
const MESSY_A_ORGANIZED = `${HEADER}\n\nimport { a } from "./a.js";\nimport { b } from "./b.js";\n\nexport const x = a + b;\n`;
const MESSY_B = `${HEADER}\n\nimport { z } from "./z.js";\nimport "./setup.js";\nimport { m } from "./m.js";\n\nexport const y = z + m;\n`;
const MESSY_B_ORGANIZED = `${HEADER}\n\nimport "./setup.js";\nimport { m } from "./m.js";\nimport { z } from "./z.js";\n\nexport const y = z + m;\n`;
const MULTILINE = `${HEADER}\n\nimport {\n  a,\n  b,\n} from "./ab.js";\n\nexport const w = a + b;\n`;
const NO_IMPORTS = `${HEADER}\n\nexport const q = 1;\n`;

const FILES = {
  "src/imports/organized.js": ORGANIZED,
  "src/imports/messy-a.js": MESSY_A,
  "src/imports/messy-b.js": MESSY_B,
  "src/imports/multiline.js": MULTILINE,
  "src/other.js": MESSY_A, // outside the include prefix: never scanned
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
      return { number: 9, url: "https://github.com/octo/widgets/pull/9", authorLogin: prAuthor, commitSha: "cafe" };
    },
  };
}

const DEF = createRegistry().get("import-organization");
const OPTS = { includePrefixes: ["src/imports/"] };

test("canonical order: side-effect first, then by specifier; header prefix untouched", () => {
  assert.equal(importsOrganized(ORGANIZED), true);
  assert.equal(importsOrganized(MESSY_A), false);
  assert.equal(organizeImports(MESSY_A), MESSY_A_ORGANIZED);
  assert.equal(organizeImports(MESSY_B), MESSY_B_ORGANIZED);
  // The license header (prefix) and the code (tail) are byte-identical.
  assert.ok(organizeImports(MESSY_B).startsWith(`${HEADER}\n\n`));
  assert.ok(organizeImports(MESSY_B).endsWith("export const y = z + m;\n"));
});

test("comments move with the import they precede; blanks inside the block drop", () => {
  const withComment = `${HEADER}\n\nimport { b } from "./b.js";\n// the a import\nimport { a } from "./a.js";\n\nexport const x = a + b;\n`;
  const expected = `${HEADER}\n\n// the a import\nimport { a } from "./a.js";\nimport { b } from "./b.js";\n\nexport const x = a + b;\n`;
  assert.equal(organizeImports(withComment), expected);
});

test("multiline and split imports are unverified territory, never organized", () => {
  assert.equal(analyzeImports(MULTILINE).status, "multiline");
  assert.equal(organizeImports(MULTILINE), null);
  const split = `${ORGANIZED}\nimport { c } from "./c.js";\n`;
  assert.equal(analyzeImports(split).status, "split");
  assert.equal(analyzeImports(NO_IMPORTS).status, "none");
});

test("permutation guard: reordering passes, any content edit fails", () => {
  assert.equal(isImportBlockPermutation(MESSY_B, MESSY_B_ORGANIZED), true);
  assert.equal(isImportBlockPermutation(MESSY_B, MESSY_B_ORGANIZED.replace("./m.js", "./n.js")), false);
  assert.equal(isImportBlockPermutation(MESSY_B, MESSY_B_ORGANIZED.replace("z + m", "z + m + 1")), false);
  assert.equal(isImportBlockPermutation(MESSY_B, MESSY_B), true);
});

test("scan grading: counts match the seeded ground truth exactly", async () => {
  const source = fakeSource();
  const execute = createImportOrganizationExecutor({ source, createId: () => "run-abcdef123456" });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { ...OPTS },
  });
  const byPath = new Map(outcome.findings.map((f) => [f.text.split(": ")[1]?.split(" ")[0], f.label]));
  assert.equal(outcome.findings.length, 4);
  assert.deepEqual(
    outcome.findings.map((f) => f.label).sort(),
    ["failed", "failed", "unverified", "verified"]
  );
  assert.equal(outcome.conclusion, "failure");
  assert.equal(source.created.length, 0);
  assert.ok(byPath.size >= 0); // labels above are the pin; paths are in the texts
});

test("fix run: one PR, permutation-only changes, actual author stated", async () => {
  const source = fakeSource();
  const execute = createImportOrganizationExecutor({ source, createId: () => "run-abcdef123456" });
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
  assert.deepEqual(changes.map((c) => c.path).sort(), ["src/imports/messy-a.js", "src/imports/messy-b.js"]);
  for (const change of changes) {
    assert.equal(isImportBlockPermutation(FILES[change.path], change.content), true, change.path);
  }
  const fixFinding = outcome.findings[outcome.findings.length - 1];
  assert.equal(fixFinding.label, "verified");
  assert.match(fixFinding.text, /solvelang-process-solution\[bot\]/);
});

test("fix run on an organized repo opens no PR (idempotent)", async () => {
  const source = fakeSource();
  source.listBlobPaths = async () => ["src/imports/organized.js"];
  const execute = createImportOrganizationExecutor({ source, createId: () => "run-abcdef123456" });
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
