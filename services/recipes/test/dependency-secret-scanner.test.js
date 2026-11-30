import assert from "node:assert/strict";
import test from "node:test";

import {
  createDependencySecretScannerExecutor,
  dependencyHygiene,
  scanSecrets,
} from "../src/dependency-secret-scanner.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 6 dependency-secret-scanner executor:
// the secret patterns (values NEVER appear in findings), the
// dependency pinning hygiene, lockfile detection, the digest
// artifact, and honest grading.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";

const CLEAN = `${HEADER}\n\nexport const add = (a, b) => a + b;\n`;
const LEAKY = `${HEADER}\n\nconst apiKey = "fixture-secret-value-123";\nconst config = { password: "hunter2-hunter2" };\n`;
const PKG = JSON.stringify({
  name: "@proof/scan",
  dependencies: { "left-pad": "^1.3.0", "exact-dep": "1.2.3" },
  devDependencies: { tool: "~2.0.0" },
});

const FILES = {
  "scan/clean.js": CLEAN,
  "scan/leaky.js": LEAKY,
  "scan/package.json": PKG,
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
    async getFileTextAtRef(owner, repo, path) {
      return FILES[path] ?? null;
    },
  };
}

const DEF = createRegistry().get("dependency-secret-scanner");

test("secret patterns: hits carry pattern + line only, never the value", () => {
  const hits = scanSecrets(LEAKY);
  assert.deepEqual(
    hits.map((h) => h.pattern),
    ["generic-credential-assignment", "generic-credential-assignment"]
  );
  assert.deepEqual(hits.map((h) => h.line), [4, 5]);
  const aws = scanSecrets('const k = "AKIAIOSFODNN7EXAMPLE";\n');
  assert.equal(aws.length, 1);
  assert.equal(aws[0].pattern, "aws-access-key-id");
  const gh = scanSecrets("token = 'ghp_" + "a".repeat(36) + "';\n");
  assert.equal(gh[0].pattern, "github-token");
  const key = scanSecrets("-----BEGIN PRIVATE KEY-----\n");
  assert.equal(key[0].pattern, "private-key-header");
  assert.equal(scanSecrets(CLEAN).length, 0);
});

test("dependency hygiene: exact pins vs ranged specifiers", () => {
  const hygiene = dependencyHygiene(JSON.parse(PKG));
  assert.equal(hygiene.total, 3);
  assert.equal(hygiene.pinned, 1);
  assert.deepEqual(hygiene.ranged.map((d) => d.name), ["left-pad", "tool"]);
});

test("scan grading: ground truth counts and a value-free receipt", async () => {
  const execute = createDependencySecretScannerExecutor({ source: fakeSource() });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { includePrefixes: ["scan/"] },
  });
  assert.equal(outcome.conclusion, "failure");
  assert.deepEqual(
    outcome.findings.map((f) => f.label).sort(),
    ["failed", "failed", "failed", "verified"]
  );
  const whole = outcome.findings.map((f) => f.text).join("\n");
  assert.ok(!whole.includes("fixture-secret-value-123"), "secret value must never appear");
  assert.ok(!whole.includes("hunter2-hunter2"), "secret value must never appear");
  assert.ok(whole.includes("lockfile ABSENT"));
  assert.ok(whole.includes("no CVE claims are made"));
});

test("clean repo: success with a verified digest", async () => {
  const source = fakeSource();
  source.listBlobPaths = async () => ["scan/clean.js", "scan/package.json", "scan/package-lock.json"];
  source.getFileBytesAtRef = async (owner, repo, path) =>
    Buffer.from(path.endsWith("package.json") && !path.includes("lock") ? JSON.stringify({ name: "x", dependencies: { a: "1.0.0" } }) : path.includes("lock") ? "{}" : CLEAN, "utf8");
  const execute = createDependencySecretScannerExecutor({ source });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { includePrefixes: ["scan/"] },
  });
  assert.equal(outcome.conclusion, "success");
  const digest = outcome.findings[outcome.findings.length - 1];
  assert.equal(digest.label, "verified");
  assert.ok(outcome.findings.some((f) => f.text.includes("lockfile present")));
});
