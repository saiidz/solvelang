import assert from "node:assert/strict";
import test from "node:test";

import { createErrorMessageRefactorsExecutor } from "../src/error-message-refactors.js";
import { createRegistry } from "../src/registry.js";

// QA pins for the Stage 4 error-message-refactors executor in
// MGOV dispatch mode: governed dispatch only, the returned author
// is the stated author, changes are string-only, and a failed
// dispatch is graded honestly with NO fallback PR.

const HEADER = "// Copyright (c) 2026 SolveLang Recipes Proof\n// SPDX-License-Identifier: MIT";
const UNCLEAR = `${HEADER}\n\nexport function parseInput(value) {\n  if (!value) throw new Error("bad input");\n  return value;\n}\n`;
const MESSAGES = [{ from: "bad input", to: "Invalid request: the input must be a non-empty string" }];
const FILES = { "src/errors/unclear.js": UNCLEAR };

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

const DEF = createRegistry().get("error-message-refactors");

test("dispatch mode: PR requested via MGOV, bot author stated, branch from run id", async () => {
  const source = fakeSource();
  const requests = [];
  const dispatchFix = async (request) => {
    requests.push(request);
    return {
      ok: true,
      prNumber: 16,
      prUrl: "https://github.com/octo/widgets/pull/16",
      authorLogin: "solvelang-process-solution[bot]",
      headBranch: request.branchName,
      plan: { batchId: "b1", status: "proposed" },
    };
  };
  const execute = createErrorMessageRefactorsExecutor({ source, createId: () => "unused", dispatchFix, fixViaMgov: true });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    runId: "12345678-aaaa-bbbb-cccc-dddddddddddd",
    tenantId: "acct_test",
    options: { mode: "fix", messages: MESSAGES },
  });
  assert.equal(outcome.conclusion, "success");
  assert.equal(source.created.length, 0);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].recipeId, "error-message-refactors");
  assert.equal(requests[0].branchName, "solvelang-recipes/error-message-refactors/12345678");
  const decoded = Buffer.from(requests[0].changes[0].contentBase64, "base64").toString("utf8");
  assert.ok(decoded.includes('Error("Invalid request: the input must be a non-empty string")'));
  const fixFinding = outcome.findings[outcome.findings.length - 1];
  assert.equal(fixFinding.label, "verified");
  assert.match(fixFinding.text, /fix PR #16 .* by solvelang-process-solution\[bot\]/);
});

test("dispatch failure: graded unverified, no fallback PR under another identity", async () => {
  const source = fakeSource();
  const dispatchFix = async () => ({ ok: false, error: "github_api_error" });
  const execute = createErrorMessageRefactorsExecutor({ source, dispatchFix, fixViaMgov: true });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    runId: "12345678-aaaa-bbbb-cccc-dddddddddddd",
    options: { mode: "fix", messages: MESSAGES },
  });
  assert.equal(outcome.conclusion, "failure");
  assert.equal(source.created.length, 0);
  const last = outcome.findings[outcome.findings.length - 1];
  assert.equal(last.label, "unverified");
  assert.match(last.text, /github_api_error/);
  assert.match(last.text, /no fallback identity was used/);
});

test("dispatch unconfigured: same honest failure, nothing opened", async () => {
  const source = fakeSource();
  const execute = createErrorMessageRefactorsExecutor({ source, dispatchFix: null, fixViaMgov: true });
  const outcome = await execute({
    definition: DEF,
    repo: "octo/widgets",
    trigger: "manual",
    baseSha: "base",
    runId: "12345678-aaaa-bbbb-cccc-dddddddddddd",
    options: { mode: "fix", messages: MESSAGES },
  });
  assert.equal(outcome.conclusion, "failure");
  assert.equal(source.created.length, 0);
  const last = outcome.findings[outcome.findings.length - 1];
  assert.match(last.text, /fix_dispatch_unconfigured/);
});
