import assert from "node:assert/strict";
import test from "node:test";

import { createImportOrganizationExecutor } from "../src/import-organization.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 2 import-organization executor in MGOV
// dispatch mode: the fix PR is requested through the governed
// fix-dispatch route, the author MGOV returns is the author the
// receipt states, the changes are import-block permutations only,
// and a failed dispatch is graded honestly with NO fallback PR
// under any other identity.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";
const MESSY = `${HEADER}\n\nimport { b } from "./b.js";\nimport { a } from "./a.js";\n\nexport const x = a + b;\n`;

const FILES = { "src/imports/messy.js": MESSY };

function fakeSource() {
  const created = [];
  return {
    created,
    async listBlobPaths() {
      return Object.keys(FILES);
    },
    async getFileBytesAtRef(owner, repo, path) {
      const text = FILES[path];
      return text === undefined ? null : Buffer.from(text, "utf8");
    },
    async createFixPullRequest(owner, repo, args) {
      created.push(args);
      return { number: 99, url: "https://example.invalid/pr/99", authorLogin: "someone-else", commitSha: "x" };
    },
  };
}

const DEF = createRegistry().get("import-organization");

test("dispatch mode: PR requested via MGOV, bot author stated, branch from run id", async () => {
  const source = fakeSource();
  const requests = [];
  const dispatchFix = async (request) => {
    requests.push(request);
    return {
      ok: true,
      prNumber: 12,
      prUrl: "https://github.com/octo/widgets/pull/12",
      authorLogin: "solvelang-process-solution[bot]",
      headBranch: request.branchName,
      plan: { batchId: "b1", status: "proposed" },
    };
  };
  const execute = createImportOrganizationExecutor({
    source,
    createId: () => "unused",
    dispatchFix,
    fixViaMgov: true,
  });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    runId: "12345678-aaaa-bbbb-cccc-dddddddddddd",
    tenantId: "acct_test",
    options: { mode: "fix" },
  });
  assert.equal(outcome.conclusion, "success");
  assert.equal(source.created.length, 0); // never the direct path
  assert.equal(requests.length, 1);
  const request = requests[0];
  assert.equal(request.recipeId, "import-organization");
  assert.equal(request.branchName, "solvelang-recipes/import-organization/12345678");
  assert.equal(request.tenantId, "acct_test");
  assert.equal(request.changes.length, 1);
  const decoded = Buffer.from(request.changes[0].contentBase64, "base64").toString("utf8");
  assert.ok(decoded.indexOf("./a.js") < decoded.indexOf("./b.js"));
  const fixFinding = outcome.findings[outcome.findings.length - 1];
  assert.equal(fixFinding.label, "verified");
  assert.match(fixFinding.text, /fix PR #12 .* by solvelang-process-solution\[bot\]/);
  assert.equal(outcome.fixPullRequest.authorLogin, "solvelang-process-solution[bot]");
});

test("dispatch failure: graded unverified, no fallback PR under another identity", async () => {
  const source = fakeSource();
  const dispatchFix = async () => ({ ok: false, error: "repo_not_bound" });
  const execute = createImportOrganizationExecutor({
    source,
    dispatchFix,
    fixViaMgov: true,
  });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    runId: "12345678-aaaa-bbbb-cccc-dddddddddddd",
    options: { mode: "fix" },
  });
  assert.equal(outcome.conclusion, "failure");
  assert.equal(source.created.length, 0);
  const last = outcome.findings[outcome.findings.length - 1];
  assert.equal(last.label, "unverified");
  assert.match(last.text, /repo_not_bound/);
  assert.match(last.text, /no fallback identity was used/);
});

test("dispatch unconfigured: same honest failure, nothing opened", async () => {
  const source = fakeSource();
  const execute = createImportOrganizationExecutor({
    source,
    dispatchFix: null,
    fixViaMgov: true,
  });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    runId: "12345678-aaaa-bbbb-cccc-dddddddddddd",
    options: { mode: "fix" },
  });
  assert.equal(outcome.conclusion, "failure");
  assert.equal(source.created.length, 0);
  const last = outcome.findings[outcome.findings.length - 1];
  assert.match(last.text, /fix_dispatch_unconfigured/);
});
