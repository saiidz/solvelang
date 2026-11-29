import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { verifyLocalChange } from "../src/verify-change.js";

// Grade-match proof (Verification Slice 4 acceptance): the MCP
// flow's grade on a fixture change must MATCH the Verification
// service's grade on the same change.
//
// The server side of this test is the service's real pipeline —
// createVerificationRunner from services/verification/src/runner.js
// with the production factories (createGateCliRunner) and the
// shared kit (receipt builder, policy matchGlob, gate CLI) — with
// only the transport substituted: a fixture GitHub client and a
// fixture collector that read the same fixture repository the local
// flow grades, feeding GitHub-API-shaped data through the real
// collector mappers (mapGithubPullRequest / mapGithubChangedFile /
// mapGithubCompare / mapPrGateResult). Everything that GRADES is
// the service's own code on both sides; what is compared is the
// grade itself: grading counts, the finding label+text sequence,
// blocked reasons, annotations, mode and conclusion.

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);

const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "Grade Match Fixture",
  GIT_AUTHOR_EMAIL: "grade-match@example.invalid",
  GIT_COMMITTER_NAME: "Grade Match Fixture",
  GIT_COMMITTER_EMAIL: "grade-match@example.invalid",
};

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd, env: GIT_ENV, maxBuffer: 32 * 1024 * 1024 });
  return stdout.trim();
}

async function write(root: string, relative: string, text: string): Promise<void> {
  const absolute = path.join(root, relative);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, text);
}

type Fixture = {
  parent: string;
  repo: string;
  baseSha: string;
  headSha: string;
};

async function makeFixture(config?: Record<string, unknown>): Promise<Fixture> {
  const parent = await mkdtemp(path.join(os.tmpdir(), "solvelang-grade-match-"));
  const repo = path.join(parent, "repo");
  await mkdir(repo, { recursive: true });
  await git(repo, ["init", "-b", "main"]);
  await write(repo, "src/b.ts", "export const b = 1;\n");
  await write(repo, "src/a.ts", "import { b } from \"./b\";\nexport const a = b;\n");
  await write(repo, "src/main.ts", "import { a } from \"./a\";\nexport const main = a;\n");
  if (config) {
    await write(repo, ".github/solvelang-verification.json", JSON.stringify(config) + "\n");
  }
  await git(repo, ["add", "-A"]);
  await git(repo, ["-c", "commit.gpgsign=false", "commit", "-m", "base"]);
  const baseSha = await git(repo, ["rev-parse", "HEAD"]);
  await git(repo, ["checkout", "-b", "fixture-change"]);
  await write(repo, "src/b.ts", "export const b = 2;\n");
  await git(repo, ["add", "-A"]);
  await git(repo, ["-c", "commit.gpgsign=false", "commit", "-m", "change"]);
  const headSha = await git(repo, ["rev-parse", "HEAD"]);
  return { parent, repo, baseSha, headSha };
}

function loadKit() {
  const kitDir = path.join(process.cwd(), "dist", "src", "verify-kit");
  const prGateSrc = path.join(kitDir, "pr-gate", "packages", "pr-gate", "src");
  return {
    kitDir,
    gateCliPath: path.join(prGateSrc, "cli.js"),
    receiptCore: require(path.join(kitDir, "receipt.cjs")) as {
      buildChangeImpactReceipt: (input: never) => unknown;
      renderChangeImpactReceiptMarkdown: (receipt: never) => string;
    },
    policy: require(path.join(prGateSrc, "policy.js")) as {
      matchGlob: (glob: string, filePath: string) => boolean;
    },
    githubReceipt: require(path.join(prGateSrc, "github-receipt.js")) as {
      mapGithubPullRequest: (raw: Record<string, unknown>, owner: string, repo: string) => unknown;
      mapGithubChangedFile: (raw: Record<string, unknown>) => unknown;
      mapGithubCompare: (raw: Record<string, unknown>) => unknown;
    },
    forgeReceipt: require(path.join(prGateSrc, "forge-receipt.js")) as {
      mapPrGateResult: (raw: Record<string, unknown>, provenance: string) => unknown;
    },
  };
}

type Captured = {
  receipt: { findings: { label: string; text: string }[]; grading: unknown } | null;
  completed: { conclusion: string; title: string; annotations: unknown[] } | null;
  audit: Record<string, unknown> | null;
};

// The server-side run: the service's real runner over the fixture,
// with transport fakes that read the fixture git repository exactly
// as the GitHub API would describe it.
async function runServerSide(fixture: Fixture): Promise<{ record: Record<string, unknown>; captured: Captured }> {
  const kit = loadKit();
  const repoRoot = path.resolve(process.cwd(), "..", "..");
  const runnerModule = (await import(
    pathToFileURL(path.join(repoRoot, "services", "verification", "src", "runner.js")).href
  )) as {
    createVerificationRunner: (deps: Record<string, unknown>) => {
      runVerification: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    };
    createGateCliRunner: (args: { cliPath: string }) => unknown;
  };

  const captured: Captured = { receipt: null, completed: null, audit: null };
  const { repo, baseSha, headSha } = fixture;

  const client = {
    async createCheckRun() {
      return { id: 42, html_url: "https://example.invalid/checks/42" };
    },
    async getFileTextAtRef(_owner: string, _repo: string, filePath: string, ref: string) {
      try {
        return await git(repo, ["show", `${ref}:${filePath}`]);
      } catch {
        return null;
      }
    },
    async listCheckRuns() {
      return [];
    },
    async getPullRequest() {
      return { labels: [] };
    },
    async upsertReceiptComment() {
      return {};
    },
    async completeCheckRun(
      _owner: string,
      _repo: string,
      _id: number,
      payload: { conclusion: string; title: string; annotations: unknown[] }
    ) {
      captured.completed = payload;
      return {};
    },
  };

  // The fixture collector: the real collector's mapping layer over
  // API-shaped raw data read from the fixture's git history.
  async function collectReceiptInput(options: { gateResultPath?: string }) {
    const readAt = new Date().toISOString();
    const counts = (await git(repo, ["rev-list", "--left-right", "--count", `${baseSha}...${headSha}`])).split(/\s+/);
    const behindBy = Number(counts[0] ?? 0) || 0;
    const aheadBy = Number(counts[1] ?? 0) || 0;
    const compareStatus =
      aheadBy > 0 && behindBy > 0 ? "diverged" : aheadBy > 0 ? "ahead" : behindBy > 0 ? "behind" : "identical";
    const numstat = await git(repo, ["diff", "--numstat", `${baseSha}..${headSha}`]);
    const filesRaw = numstat
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [additions, deletions, filename] = line.split("\t");
        return {
          filename,
          status: "modified",
          additions: additions === "-" ? 0 : Number(additions),
          deletions: deletions === "-" ? 0 : Number(deletions),
        };
      });
    const files = filesRaw.map((raw) => kit.githubReceipt.mapGithubChangedFile(raw));
    const additions = filesRaw.reduce((sum, file) => sum + file.additions, 0);
    const deletions = filesRaw.reduce((sum, file) => sum + file.deletions, 0);
    const commits = Number(await git(repo, ["rev-list", "--count", `${baseSha}..${headSha}`])) || 0;
    const committedAt = await git(repo, ["log", "-1", "--format=%cI", headSha]);
    const pr = kit.githubReceipt.mapGithubPullRequest(
      {
        number: 7,
        title: "fixture change",
        html_url: "",
        state: "open",
        draft: false,
        user: { login: "Grade Match Fixture" },
        created_at: committedAt,
        updated_at: committedAt,
        head: { sha: headSha, ref: "fixture-change" },
        base: { ref: "main", sha: baseSha },
        mergeable: null,
        mergeable_state: "unknown",
        changed_files: filesRaw.length,
        additions,
        deletions,
        commits,
      },
      "fixture",
      "repo"
    );
    let prGate: unknown;
    if (options.gateResultPath) {
      const raw = JSON.parse(await readFile(options.gateResultPath, "utf8")) as Record<string, unknown>;
      prGate = kit.forgeReceipt.mapPrGateResult(
        raw,
        `SolveLang PR Gate CLI (packages/pr-gate, report-only mode) result at ${options.gateResultPath}, read by solvelang-github-receipt ${readAt}.`
      );
    } else {
      prGate = {
        status: "not-run",
        reason:
          "No PR Gate result was supplied to the collector. Run the PR Gate (packages/pr-gate action or CLI) and pass --gate-result <result.json> to embed it.",
        provenance: `solvelang-github-receipt collector invocation, ${readAt}.`,
      };
    }
    return {
      pr,
      files,
      checkRuns: [],
      reviews: [],
      compare: kit.githubReceipt.mapGithubCompare({
        status: compareStatus,
        ahead_by: aheadBy,
        behind_by: behindBy,
      }),
      prGate,
      readAt,
      source: "GitHub REST API at https://api.github.com via solvelang-github-receipt (packages/pr-gate)",
    };
  }

  const runner = runnerModule.createVerificationRunner({
    getToken: async () => "fixture-token",
    createClient: () => client,
    collectReceiptInput,
    buildReceipt: (input: never) => {
      const receipt = kit.receiptCore.buildChangeImpactReceipt(input) as Captured["receipt"];
      captured.receipt = receipt;
      return receipt;
    },
    renderReceiptMarkdown: (receipt: never) => kit.receiptCore.renderChangeImpactReceiptMarkdown(receipt),
    runGate: runnerModule.createGateCliRunner({ cliPath: kit.gateCliPath }),
    fetchTree: async ({ destDir, sha }: { destDir: string; sha: string }) => {
      await mkdir(destDir, { recursive: true });
      const tarPath = path.join(destDir, "tree.tar");
      await execFileAsync("git", ["-C", repo, "archive", "-o", tarPath, sha], { env: GIT_ENV });
      await execFileAsync("tar", ["-xf", tarPath, "-C", destDir]);
      await rm(tarPath, { force: true });
    },
    listChangedFiles: async () => {
      const out = await git(repo, ["diff", "--name-only", `${baseSha}..${headSha}`]);
      return out.split("\n").filter(Boolean);
    },
    matchGlob: kit.policy.matchGlob,
    postAudit: async (body: Record<string, unknown>) => {
      captured.audit = body;
      return { ok: true };
    },
    workRoot: path.join(fixture.parent, "server-work"),
    settleTimeoutMs: 50,
    settleRegistrationMs: 0,
    settlePollMs: 1,
    sleep: async () => {},
    log: () => {},
  });

  const record = await runner.runVerification({
    installationId: 1,
    owner: "fixture",
    repo: "repo",
    prNumber: 7,
    headSha,
    baseSha,
  });
  return { record, captured };
}

async function assertGradeMatch(config?: Record<string, unknown>) {
  const fixture = await makeFixture(config);
  try {
    process.env.SOLVELANG_WORKSPACE_ROOT = fixture.parent;
    const local = await verifyLocalChange({ path: "repo", baseRef: "main" });
    const { record, captured } = await runServerSide(fixture);

    assert.ok(captured.receipt, "the server run built a receipt");
    assert.ok(captured.completed, "the server run completed its check run");
    const localReceipt = local.receipt as unknown as {
      findings: { label: string; text: string }[];
      grading: unknown;
    };

    // The grade itself: counts, findings, reasons, verdict. The
    // runner's record carries the service's trimmed grading triple;
    // the captured receipt carries the full grading object.
    assert.deepEqual(record.grading, {
      verified: local.grading.verified,
      failed: local.grading.failed,
      unverified: local.grading.unverified,
    });
    assert.deepEqual(captured.receipt.grading, localReceipt.grading);
    assert.deepEqual(
      captured.receipt.findings.map((finding) => ({ label: finding.label, text: finding.text })),
      localReceipt.findings.map((finding) => ({ label: finding.label, text: finding.text }))
    );
    assert.deepEqual(record.blockedReasons, local.blockedReasons);
    assert.deepEqual(captured.completed.annotations, local.annotations);
    assert.equal(record.mode, local.config.mode);
    assert.equal(record.conclusion, local.conclusion);
    assert.equal(captured.completed.conclusion, local.conclusion);
    assert.equal(captured.completed.title, local.title);
    return { local, record };
  } finally {
    delete process.env.SOLVELANG_WORKSPACE_ROOT;
    await rm(fixture.parent, { recursive: true, force: true });
  }
}

test("grade match: report-only fixture grades identically locally and server-side", async () => {
  const { local } = await assertGradeMatch();
  assert.equal(local.conclusion, "success");
  // The fixture's blast radius is real on both sides (b.ts is a leaf
  // dependency of a.ts, which main.ts imports).
  const receipt = local.receipt as unknown as { findings: { label: string; text: string }[] };
  const blast = receipt.findings.find((finding) => finding.text.includes("Blast radius"));
  assert.ok(blast);
  assert.equal(blast.label, "verified");
});

test("grade match: enforce fixture with a missing required check blocks identically", async () => {
  const { local, record } = await assertGradeMatch({
    version: 1,
    mode: "enforce",
    requiredChecks: ["Tests"],
  });
  assert.equal(local.blocked, true);
  assert.equal(local.conclusion, "failure");
  assert.equal(record.conclusion, "failure");
  assert.ok(local.blockedReasons.some((reason) => reason.includes("Required check not present on the head: Tests")));
});
