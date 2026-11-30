import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMatrix,
  createMatrixMonorepoAnalysisExecutor,
} from "../src/matrix-monorepo-analysis.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 5 matrix-monorepo-analysis executor: the
// per-package matrix (name, path, test presence, source count),
// malformed package.json graded unverified, node_modules never
// counted, the summary artifact finding, and the empty-repo
// failure.

const PKGS = {
  "monorepo/packages/alpha/package.json": JSON.stringify({ name: "@proof/alpha", scripts: { test: "node --test" } }),
  "monorepo/packages/beta/package.json": JSON.stringify({ name: "@proof/beta" }),
  "monorepo/apps/web/package.json": JSON.stringify({ name: "@proof/web", scripts: { test: "vitest" } }),
  "monorepo/packages/broken/package.json": "{not json",
};
const TREE = [
  ...Object.keys(PKGS),
  "monorepo/packages/alpha/src/index.js",
  "monorepo/packages/alpha/src/index.test.js",
  "monorepo/packages/beta/src/util.js",
  "monorepo/apps/web/src/main.js",
  "monorepo/node_modules/dep/package.json",
  "monorepo/node_modules/dep/index.js",
  "README.md",
];

function fakeSource() {
  return {
    async listBlobPaths() {
      return TREE;
    },
    async getFileTextAtRef(owner, repo, path) {
      return PKGS[path] ?? null;
    },
  };
}

const DEF = createRegistry().get("matrix-monorepo-analysis");

test("matrix: per-package name, path, test presence and source counts", async () => {
  const execute = createMatrixMonorepoAnalysisExecutor({ source: fakeSource() });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: { includePrefixes: ["monorepo/"] },
  });
  assert.equal(outcome.conclusion, "success");
  assert.deepEqual(
    outcome.findings.map((f) => f.label).sort(),
    ["unverified", "verified", "verified", "verified", "verified"]
  );
  const summary = outcome.findings[outcome.findings.length - 1];
  const matrix = JSON.parse(summary.text.slice(summary.text.indexOf("{"), summary.text.indexOf(" (analysis")));
  assert.deepEqual(matrix, {
    packages: [
      { name: "@proof/web", path: "monorepo/apps/web", test: true, sourceFiles: 1 },
      { name: "@proof/alpha", path: "monorepo/packages/alpha", test: true, sourceFiles: 1 },
      { name: "@proof/beta", path: "monorepo/packages/beta", test: false, sourceFiles: 1 },
    ],
  });
  // node_modules is never a package and never counted.
  assert.ok(!summary.text.includes("dep"));
});

test("buildMatrix is a pure projection of the package records", () => {
  assert.deepEqual(
    buildMatrix([{ name: "a", path: "p", hasTest: true, sourceFiles: 3, extra: "dropped" }]),
    { packages: [{ name: "a", path: "p", test: true, sourceFiles: 3 }] }
  );
});

test("no packages in scope: failure with one unverified finding", async () => {
  const source = fakeSource();
  source.listBlobPaths = async () => ["README.md", "src/index.js"];
  const execute = createMatrixMonorepoAnalysisExecutor({ source });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: {},
  });
  assert.equal(outcome.conclusion, "failure");
  assert.equal(outcome.findings.length, 1);
  assert.equal(outcome.findings[0].label, "unverified");
});

test("all package.json files malformed: failure, no matrix claimed", async () => {
  const source = fakeSource();
  source.listBlobPaths = async () => ["packages/broken/package.json"];
  source.getFileTextAtRef = async () => "{nope";
  const execute = createMatrixMonorepoAnalysisExecutor({ source });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    options: {},
  });
  assert.equal(outcome.conclusion, "failure");
  assert.equal(outcome.findings.length, 1);
  assert.equal(outcome.findings[0].label, "unverified");
});
