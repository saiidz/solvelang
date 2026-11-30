import assert from "node:assert/strict";
import test from "node:test";

import { createSecurityReviewExecutor, securityReviewFile } from "../src/security-review.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 8 security-review executor: each rule
// fires on its dangerous pattern, safe idioms (parameterized
// queries, https, localhost, CSPRNG) do not fire, and grading
// matches a seeded ground truth.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";

const SAFE = `${HEADER}\n\nexport async function load(db, id) {\n  const rows = await db.query("SELECT * FROM t WHERE id = ?", [id]);\n  const url = "https://api.example.com/v1";\n  const local = "http://localhost:3000/health";\n  const token = crypto.randomUUID();\n  return { rows, url, local, token };\n}\n`;
const RISKY = `${HEADER}\n\nimport { exec } from "node:child_process";\n\nexport function risky(name, dir) {\n  const out = eval("1 + 1");\n  document.title = name;\n  const el = {};\n  el.innerHTML = name;\n  const token = Math.random().toString(36);\n  const api = "http://api.example.com/v1";\n  exec("ls " + dir);\n  return { out, token, api };\n}\n`;

const FILES = {
  "security/safe.js": SAFE,
  "security/risky.js": RISKY,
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

const DEF = createRegistry().get("security-review");

test("rules: dangerous patterns fire; safe idioms do not", () => {
  assert.deepEqual(securityReviewFile(SAFE), []);
  const hits = new Map(securityReviewFile(RISKY).map((h) => [h.rule, h.lines]));
  assert.deepEqual(hits.get("eval-usage"), [7]);
  assert.deepEqual(hits.get("innerhtml-assignment"), [10]);
  assert.deepEqual(hits.get("weak-randomness"), [11]);
  assert.deepEqual(hits.get("insecure-url"), [12]);
  assert.deepEqual(hits.get("dynamic-command-exec"), [13]);
  assert.equal(hits.size, 5);
  // Static exec and parameterized SQL do not fire the dynamic rules.
  assert.deepEqual(securityReviewFile('exec("ls -la");\ndb.query("SELECT 1", []);\n'), []);
  // SQL string building fires.
  assert.deepEqual(
    securityReviewFile('db.query("SELECT * FROM t WHERE id = " + id);\n').map((h) => h.rule),
    ["sql-string-building"]
  );
});

test("scan grading: counts match the seeded ground truth exactly", async () => {
  const execute = createSecurityReviewExecutor({ source: fakeSource() });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { includePrefixes: ["security/"] },
  });
  assert.equal(outcome.conclusion, "failure");
  // safe verified; risky: 5 rule findings; digest failed.
  assert.deepEqual(
    outcome.findings.map((f) => f.label).sort(),
    ["failed", "failed", "failed", "failed", "failed", "failed", "verified"]
  );
  const digest = outcome.findings[outcome.findings.length - 1];
  assert.match(digest.text, /2 file\(s\) reviewed, 5 rule hit\(s\)/);
});

test("clean repo: success with a verified digest", async () => {
  const source = fakeSource();
  source.listBlobPaths = async () => ["security/safe.js"];
  const execute = createSecurityReviewExecutor({ source });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { includePrefixes: ["security/"] },
  });
  assert.equal(outcome.conclusion, "success");
  assert.equal(outcome.findings[outcome.findings.length - 1].label, "verified");
});
