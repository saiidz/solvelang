import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { verifyLocalChange } from "../src/verify-change.js";

// Flow tests for solvelang_verify_change: a real git fixture, the
// real shared grader (the verify kit compiled from the canonical
// sources at build time), and the honesty rules of the local
// evidence collection — config read at the base, untracked files
// included by default, no CI/review evidence claimed.

const execFileAsync = promisify(execFile);

const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "Verify Fixture",
  GIT_AUTHOR_EMAIL: "verify-fixture@example.invalid",
  GIT_COMMITTER_NAME: "Verify Fixture",
  GIT_COMMITTER_EMAIL: "verify-fixture@example.invalid",
};

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd, env: GIT_ENV });
  return stdout.trim();
}

async function write(root: string, relative: string, text: string): Promise<void> {
  const absolute = path.join(root, relative);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, text);
}

async function makeFixture(config?: Record<string, unknown>): Promise<{ parent: string; repo: string }> {
  const parent = await mkdtemp(path.join(os.tmpdir(), "solvelang-verify-fixture-"));
  const repo = path.join(parent, "repo");
  await mkdir(repo, { recursive: true });
  await git(repo, ["init", "-b", "main"]);
  await write(repo, "src/b.ts", "export const b = 1;\n");
  await write(repo, "src/a.ts", "import { b } from \"./b\";\nexport const a = b;\n");
  await write(repo, "src/main.ts", "import { a } from \"./a\";\nexport const main = a;\n");
  await write(repo, "README.md", "# fixture\n");
  if (config) {
    await write(repo, ".github/solvelang-verification.json", JSON.stringify(config) + "\n");
  }
  await git(repo, ["add", "-A"]);
  await git(repo, ["-c", "commit.gpgsign=false", "commit", "-m", "base"]);
  return { parent, repo };
}

async function applyChange(repo: string): Promise<void> {
  await write(repo, "src/a.ts", "import { b } from \"./b\";\nimport { c } from \"./c\";\nexport const a = b + c;\n");
  await write(repo, "src/c.ts", "export const c = 2;\n");
}

async function withWorkspace<T>(parent: string, run: () => Promise<T>): Promise<T> {
  const previous = process.env.SOLVELANG_WORKSPACE_ROOT;
  process.env.SOLVELANG_WORKSPACE_ROOT = parent;
  try {
    return await run();
  } finally {
    if (previous === undefined) delete process.env.SOLVELANG_WORKSPACE_ROOT;
    else process.env.SOLVELANG_WORKSPACE_ROOT = previous;
  }
}

test("grades a local change set with the shared grader", async () => {
  const { parent, repo } = await makeFixture();
  try {
    await applyChange(repo);
    const result = await withWorkspace(parent, () => verifyLocalChange({ path: "repo" }));

    assert.equal(result.schema, "solvelang.verify-change.v1");
    assert.equal(result.baseRef, "HEAD");
    assert.equal(result.config.mode, "report-only");
    assert.equal(result.config.present, false);

    const receipt = result.receipt as {
      findings: { label: string; text: string }[];
      grading: { verified: number; failed: number; unverified: number };
      affectedAreas: { area: string; files: string[] }[];
    };
    // The gate route ran on the tree (not a stub): a blast-radius
    // finding exists, labeled from real gate output.
    const blast = receipt.findings.find((finding) => finding.text.includes("Blast radius"));
    assert.ok(blast, "expected a blast-radius finding from the real gate run");
    // The diff touches no test files — the verified no-tests finding
    // and its warning annotations are the service's own semantics.
    const noTests = receipt.findings.find((finding) => finding.text.startsWith("No tests in the diff:"));
    assert.ok(noTests, "expected the no-tests finding");
    assert.equal(noTests.label, "verified");
    assert.ok(result.annotations.length >= 2, "expected no-tests warning annotations on the changed files");
    // Grading counts are the receipt's own and they add up.
    assert.equal(
      receipt.grading.verified + receipt.grading.failed + receipt.grading.unverified,
      receipt.findings.length
    );
    assert.deepEqual(result.grading, receipt.grading);
    // Honest local evidence: CI recorded as absent, runtime unverified.
    assert.ok(receipt.findings.some((finding) => finding.text.includes("No CI evidence exists for the head")));
    assert.equal(result.blocked, false);
    assert.equal(result.conclusion, "success");
    assert.match(result.receiptMarkdown, /# Change Impact Receipt/);
    // Both changed files (one tracked edit, one untracked add) are in.
    const areas = receipt.affectedAreas.flatMap((area) => area.files);
    assert.ok(areas.includes("src/a.ts"));
    assert.ok(areas.includes("src/c.ts"));
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

test("untracked files are excluded when includeUntracked is false", async () => {
  const { parent, repo } = await makeFixture();
  try {
    await applyChange(repo);
    const result = await withWorkspace(parent, () =>
      verifyLocalChange({ path: "repo", includeUntracked: false })
    );
    const receipt = result.receipt as { affectedAreas: { files: string[] }[] };
    const areas = receipt.affectedAreas.flatMap((area) => area.files);
    assert.ok(areas.includes("src/a.ts"));
    assert.ok(!areas.includes("src/c.ts"));
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

test("the config is read at the base — a worktree edit cannot weaken the gate", async () => {
  const { parent, repo } = await makeFixture({ version: 1, mode: "enforce", requiredChecks: ["Tests"] });
  try {
    await applyChange(repo);
    // The change tries to weaken its own gate in the working tree.
    await write(repo, ".github/solvelang-verification.json", JSON.stringify({ version: 1, mode: "report-only" }) + "\n");
    const result = await withWorkspace(parent, () => verifyLocalChange({ path: "repo" }));
    assert.equal(result.config.mode, "enforce");
    assert.equal(result.config.present, true);
    assert.deepEqual(result.config.requiredChecks, ["Tests"]);
    // No CI has run locally, so the required check is honestly
    // reported missing and enforce mode concludes failure.
    assert.equal(result.blocked, true);
    assert.ok(result.blockedReasons.some((reason) => reason.includes("Required check not present on the head: Tests")));
    assert.equal(result.conclusion, "failure");
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

test("a committed change set grades against a named base ref", async () => {
  const { parent, repo } = await makeFixture();
  try {
    const baseSha = await git(repo, ["rev-parse", "HEAD"]);
    await applyChange(repo);
    await git(repo, ["add", "-A"]);
    await git(repo, ["-c", "commit.gpgsign=false", "commit", "-m", "change"]);
    const result = await withWorkspace(parent, () => verifyLocalChange({ path: "repo", baseRef: baseSha }));
    assert.equal(result.baseSha, baseSha);
    assert.notEqual(result.headSha, baseSha);
    const receipt = result.receipt as { affectedAreas: { files: string[] }[] };
    const areas = receipt.affectedAreas.flatMap((area) => area.files);
    assert.ok(areas.includes("src/a.ts"));
    assert.ok(areas.includes("src/c.ts"));
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

test("an empty change set and a non-repository are honest errors", async () => {
  const { parent, repo } = await makeFixture();
  try {
    await withWorkspace(parent, async () => {
      await assert.rejects(() => verifyLocalChange({ path: "repo" }), /No changes found against HEAD/);
    });
    const notRepo = path.join(parent, "plain");
    await mkdir(notRepo, { recursive: true });
    await withWorkspace(parent, async () => {
      await assert.rejects(() => verifyLocalChange({ path: "plain" }), /not inside a git repository/);
    });
    assert.ok(repo.length > 0);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});
