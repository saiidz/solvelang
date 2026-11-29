import assert from "node:assert/strict";
import test from "node:test";

import { createLintAutofixExecutor } from "../src/lint-autofix.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 3 lint-autofix executor in MGOV dispatch
// mode: governed dispatch only, the returned author is the stated
// author, changes are whitespace-only, and a failed dispatch is
// graded honestly with NO fallback PR under another identity.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";
const MESSY = `${HEADER}\n\nexport function messy() {   \n  return 2;  \n}`;
const FILES = { "src/lint/messy.js": MESSY };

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

const DEF = createRegistry().get("lint-autofix");

test("dispatch mode: PR requested via MGOV, bot author stated, branch from run id", async () => {
  const source = fakeSource();
  const requests = [];
  const dispatchFix = async (request) => {
    requests.push(request);
    return {
      ok: true,
      prNumber: 14,
      prUrl: "https://github.com/octo/widgets/pull/14",
      authorLogin: "solvelang-process-solution[bot]",
      headBranch: request.branchName,
      plan: { batchId: "b1", status: "proposed" },
    };
  };
  const execute = createLintAutofixExecutor({ source, createId: () => "unused", dispatchFix, fixViaMgov: true });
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
  assert.equal(source.created.length, 0);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].recipeId, "lint-autofix");
  assert.equal(requests[0].branchName, "solvelang-recipes/lint-autofix/12345678");
  const decoded = Buffer.from(requests[0].changes[0].contentBase64, "base64").toString("utf8");
  assert.ok(!decoded.includes("   \n"));
  assert.ok(decoded.endsWith("}\n"));
  const fixFinding = outcome.findings[outcome.findings.length - 1];
  assert.equal(fixFinding.label, "verified");
  assert.match(fixFinding.text, /fix PR #14 .* by solvelang-process-solution\[bot\]/);
  assert.equal(outcome.fixPullRequest.authorLogin, "solvelang-process-solution[bot]");
});

test("dispatch failure: graded unverified, no fallback PR under another identity", async () => {
  const source = fakeSource();
  const dispatchFix = async () => ({ ok: false, error: "repo_not_bound" });
  const execute = createLintAutofixExecutor({ source, dispatchFix, fixViaMgov: true });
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
  const execute = createLintAutofixExecutor({ source, dispatchFix: null, fixViaMgov: true });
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
