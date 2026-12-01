// "Verify this change" — the local, pre-push form of the SolveLang
// Verification grading (Slice 4, IDE presence).
//
// This module grades a local change set (the working tree against a
// base ref, including untracked files by default) with the SAME
// grader the Verification service runs server-side, and returns the
// same receipt shape the service posts on a pull request:
//
//   - the PR Gate CLI (packages/pr-gate) runs report-only on the
//     tree, exactly as the service spawns it;
//   - the Change Impact Receipt is built by the site's own builder
//     (site/app/change-impact-receipt/core/receipt.ts);
//   - the verdict (blocking, annotations, check title/summary) comes
//     from services/verification/src/verdict.js.
//
// None of that code is re-implemented here. scripts/build-verify-kit.mjs
// compiles/copies those canonical sources into dist/src/verify-kit/
// at build time (the same build-kit pattern the verification service
// itself uses to consume the kit), and this module loads them from
// there. What IS local to this module is only the local evidence
// collection: git stands in for the GitHub API reads the server-side
// collector performs, and every substitution is labeled as such in
// the receipt's provenance — nothing is fabricated:
//
//   - compare (ahead/behind vs the base) is computed by git itself;
//   - mergeable is null (not established before a PR exists), which
//     the builder honestly labels unverified;
//   - check runs and reviews are empty — no CI has run on an
//     unpushed change, and the builder records exactly that;
//   - the verification config is read at the BASE sha (git show),
//     mirroring the service's base-SHA read: a change cannot weaken
//     its own gate.
//
// The flow is read-only with respect to the repository: git reads,
// file reads by the gate's own bounded walk, and gate artifacts in a
// temporary directory outside the tree. No repository code is
// executed — the gate's extraction is static analysis, as it is
// server-side.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { resolveWorkspacePath } from "./workspace.js";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);

export const VERIFY_CHANGE_SCHEMA = "solvelang.verify-change.v1" as const;

const CONFIG_PATH = ".github/solvelang-verification.json";
const POLICY_PATH = "pr-gate.policy.json";
// Mirrors CHECK_RUN_NAME in services/verification/src/github.js —
// the service's own check is excluded from CI evidence.
const OWN_CHECK_NAME = "SolveLang Verification";
const MAX_CHANGED_FILES = 1_000;
const MAX_UNTRACKED_TEXT_BYTES = 2 * 1024 * 1024;
const GIT_MAX_BUFFER = 32 * 1024 * 1024;

// --- The shared grader kit (compiled from canonical sources) ------

type ReceiptCoreKit = {
  buildChangeImpactReceipt: (input: never) => unknown;
  renderChangeImpactReceiptMarkdown: (receipt: never) => string;
};
type PolicyKit = { matchGlob: (glob: string, filePath: string) => boolean };
type ForgeReceiptKit = {
  mapPrGateResult: (raw: Record<string, unknown>, provenance: string) => unknown;
};
type VerdictKit = {
  parseVerificationConfig: (text: string | null) => {
    config: { mode: string; requiredChecks: string[]; ignorePaths: string[] };
    invalid: boolean;
    present: boolean;
  };
  computeBlocking: (input: never) => { blocked: boolean; reasons: string[] };
  computeAnnotations: (input: never) => unknown[];
  composeCheckSummary: (input: never) => { title: string; summary: string };
};
type VerifyKit = {
  receiptCore: ReceiptCoreKit;
  policy: PolicyKit;
  forgeReceipt: ForgeReceiptKit;
  verdict: VerdictKit;
  gateCliPath: string;
};

let kitPromise: Promise<VerifyKit> | null = null;

function loadVerifyKit(): Promise<VerifyKit> {
  if (kitPromise) return kitPromise;
  kitPromise = (async () => {
    const kitDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "verify-kit");
    const receiptPath = path.join(kitDir, "receipt.cjs");
    const verdictPath = path.join(kitDir, "verdict.mjs");
    const gateCliPath = path.join(kitDir, "pr-gate", "packages", "pr-gate", "src", "cli.js");
    const policyPath = path.join(kitDir, "pr-gate", "packages", "pr-gate", "src", "policy.js");
    const forgeReceiptPath = path.join(
      kitDir,
      "pr-gate",
      "packages",
      "pr-gate",
      "src",
      "forge-receipt.js"
    );
    for (const artifact of [receiptPath, verdictPath, gateCliPath, policyPath, forgeReceiptPath]) {
      if (!existsSync(artifact)) {
        throw new Error(
          "The verify kit is not built (missing " +
            path.basename(artifact) +
            "). Run `npm run build` in packages/mcp-server so scripts/build-verify-kit.mjs compiles the shared grader from the repository sources."
        );
      }
    }
    const verdict = (await import(pathToFileURL(verdictPath).href)) as VerdictKit;
    return {
      receiptCore: require(receiptPath) as ReceiptCoreKit,
      policy: require(policyPath) as PolicyKit,
      forgeReceipt: require(forgeReceiptPath) as ForgeReceiptKit,
      verdict,
      gateCliPath,
    };
  })();
  return kitPromise;
}

// --- Local evidence collection (git reads only) --------------------

async function git(root: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    cwd: root,
    maxBuffer: GIT_MAX_BUFFER,
  });
  return stdout;
}

async function gitOrNull(root: string, args: string[]): Promise<string | null> {
  try {
    return await git(root, args);
  } catch {
    return null;
  }
}

type ChangedFile = {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
};

const NAME_STATUS_WORDS: Record<string, string> = {
  A: "added",
  C: "copied",
  D: "removed",
  M: "modified",
  R: "renamed",
  T: "modified",
  U: "modified",
};

async function discoverChangedFiles(
  root: string,
  baseRef: string,
  includeUntracked: boolean
): Promise<ChangedFile[]> {
  const byPath = new Map<string, ChangedFile>();

  const nameStatus = await git(root, ["diff", "--name-status", "-z", baseRef, "--"]);
  const tokens = nameStatus.split("\0");
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;
    const letter = token.charAt(0);
    const word = NAME_STATUS_WORDS[letter] ?? "modified";
    if (letter === "R" || letter === "C") {
      // Rename/copy records carry two paths (old, new); the receipt
      // names the new path, as the GitHub files endpoint does.
      i += 1; // old path — not recorded
      const newPath = tokens[i + 1];
      i += 1;
      if (newPath) byPath.set(newPath, { filename: newPath, status: word, additions: 0, deletions: 0 });
    } else {
      const filePath = tokens[i + 1];
      i += 1;
      if (filePath) byPath.set(filePath, { filename: filePath, status: word, additions: 0, deletions: 0 });
    }
  }

  const numstat = await git(root, ["diff", "--numstat", "-z", baseRef, "--"]);
  const statTokens = numstat.split("\0");
  for (let i = 0; i < statTokens.length; i += 1) {
    const token = statTokens[i];
    if (!token) continue;
    const match = token.match(/^(-|\d+)\t(-|\d+)\t(.*)$/s);
    if (!match) continue;
    let filePath = match[3];
    if (filePath === "") {
      // Rename/copy record: the paths ride as the next two tokens.
      filePath = statTokens[i + 2];
      i += 2;
    }
    const entry = byPath.get(filePath);
    if (!entry) continue;
    entry.additions = match[1] === "-" ? 0 : Number(match[1]);
    entry.deletions = match[2] === "-" ? 0 : Number(match[2]);
  }

  if (includeUntracked) {
    const untracked = await git(root, ["ls-files", "--others", "--exclude-standard", "-z"]);
    for (const filePath of untracked.split("\0")) {
      if (!filePath || byPath.has(filePath)) continue;
      let additions = 0;
      try {
        const absolute = path.join(root, filePath);
        const info = await stat(absolute);
        if (info.isFile() && info.size <= MAX_UNTRACKED_TEXT_BYTES) {
          const bytes = await readFile(absolute);
          if (!bytes.includes(0)) {
            const text = bytes.toString("utf8");
            additions = text.length === 0 ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
          }
        }
      } catch {
        additions = 0;
      }
      byPath.set(filePath, { filename: filePath, status: "added", additions, deletions: 0 });
    }
  }

  return [...byPath.values()].sort((a, b) => (a.filename < b.filename ? -1 : 1));
}

function parseGithubRemote(remoteUrl: string | null): { owner: string; repo: string; url: string } | null {
  if (!remoteUrl) return null;
  const value = remoteUrl.trim().replace(/\/+$/, "").replace(/\.git$/i, "");
  const https = value.match(/^https?:\/\/github\.com\/([^/]+)\/(.+)$/i);
  if (https) return { owner: https[1], repo: https[2], url: `https://github.com/${https[1]}/${https[2]}` };
  const scp = value.match(/^(?:[^@/:]+@)?github\.com:(.+)$/i);
  if (scp) {
    const segments = scp[1].split("/").filter(Boolean);
    if (segments.length === 2) {
      return { owner: segments[0], repo: segments[1], url: `https://github.com/${segments[0]}/${segments[1]}` };
    }
  }
  return null;
}

// --- The gate run (mirrors createGateCliRunner in the service) -----

// Spawns the PR Gate CLI report-only on the tree, exactly as the
// verification service's createGateCliRunner (services/verification/
// src/runner.js) does — same arguments, same exit-code reading: an
// operational failure surfaces as a missing/garbled result.json,
// which the collector-side mapping records as an unusable route
// rather than a silent success.
async function runGateCli(input: {
  cliPath: string;
  root: string;
  changedFiles: string[];
  repo: string;
  revision: string;
  outDir: string;
  policyPath?: string;
}): Promise<{ exitCode: number }> {
  const args = [
    input.cliPath,
    "--root", input.root,
    "--changed", input.changedFiles.join(","),
    "--mode", "report-only",
    "--out", input.outDir,
    "--repo", input.repo,
    "--revision", input.revision,
  ];
  if (input.policyPath) args.push("--policy", input.policyPath);
  try {
    await execFileAsync("node", args, { maxBuffer: GIT_MAX_BUFFER });
    return { exitCode: 0 };
  } catch (err) {
    const code = (err as { code?: unknown })?.code;
    return { exitCode: typeof code === "number" ? code : 2 };
  }
}

// --- The flow -------------------------------------------------------

export type VerifyChangeOptions = {
  /** Workspace-relative path to the repository (default "."). */
  path?: string;
  /** Base ref the working tree is graded against (default "HEAD"). */
  baseRef?: string;
  /** Include untracked files as added changes (default true). */
  includeUntracked?: boolean;
  /** Optional receipt title override. */
  title?: string;
};

export type VerifyChangeResult = {
  schema: typeof VERIFY_CHANGE_SCHEMA;
  repo: string;
  repoRoot: string;
  baseRef: string;
  baseSha: string;
  headSha: string;
  headRef: string;
  changeSet: string;
  config: { mode: string; invalid: boolean; present: boolean; requiredChecks: string[] };
  grading: { verified: number; failed: number; unverified: number; falseVerifiedLabel: false };
  blocked: boolean;
  blockedReasons: string[];
  conclusion: "success" | "failure";
  title: string;
  summary: string;
  annotations: unknown[];
  receipt: unknown;
  receiptMarkdown: string;
};

export async function verifyLocalChange(options: VerifyChangeOptions = {}): Promise<VerifyChangeResult> {
  const startedAt = Date.now();
  const kit = await loadVerifyKit();
  const baseRef = options.baseRef ?? "HEAD";
  const includeUntracked = options.includeUntracked ?? true;

  const requested = resolveWorkspacePath(options.path ?? ".");
  const requestedStat = await stat(requested).catch(() => null);
  if (!requestedStat?.isDirectory()) {
    throw new Error(`The verify path is not a directory: ${options.path ?? "."}`);
  }
  const topLevel = (await gitOrNull(requested, ["rev-parse", "--show-toplevel"]))?.trim();
  if (!topLevel) {
    throw new Error("The verify path is not inside a git repository — a local change set needs git history to grade against.");
  }
  const root = topLevel;

  const baseSha = (await gitOrNull(root, ["rev-parse", "--verify", `${baseRef}^{commit}`]))?.trim();
  if (!baseSha) {
    throw new Error(`The base ref does not resolve to a commit: ${baseRef}`);
  }
  const headSha = (await gitOrNull(root, ["rev-parse", "--verify", "HEAD^{commit}"]))?.trim();
  if (!headSha) {
    throw new Error("The repository has no HEAD commit — commit the base state before grading a change set against it.");
  }
  const headRef = (await gitOrNull(root, ["symbolic-ref", "--short", "-q", "HEAD"]))?.trim() || "HEAD";

  const files = await discoverChangedFiles(root, baseRef, includeUntracked);
  if (files.length === 0) {
    throw new Error(
      `No changes found against ${baseRef} — nothing to verify. Make a change (tracked edits${includeUntracked ? " or new files" : ""}) and run again.`
    );
  }
  if (files.length > MAX_CHANGED_FILES) {
    throw new Error(`The change set has ${files.length} files, over the ${MAX_CHANGED_FILES}-file bound for a local verify run.`);
  }

  // Config at the BASE sha — a change cannot weaken its own gate.
  const configText = await gitOrNull(root, ["show", `${baseSha}:${CONFIG_PATH}`]);
  const { config, invalid: configInvalid, present: configPresent } =
    kit.verdict.parseVerificationConfig(configText);

  const remote = parseGithubRemote(await gitOrNull(root, ["remote", "get-url", "origin"]));
  const owner = remote?.owner ?? "local";
  const repoName = remote?.repo ?? path.basename(root);
  const repoLabel = `${owner}/${repoName}`;
  const author =
    (await gitOrNull(root, ["config", "user.name"]))?.trim() ||
    (await gitOrNull(root, ["config", "user.email"]))?.trim() ||
    "local";

  const counts = (await gitOrNull(root, ["rev-list", "--left-right", "--count", `${baseRef}...HEAD`]))?.trim() ?? "";
  const [behindRaw, aheadRaw] = counts.split(/\s+/);
  const behindBy = Number(behindRaw ?? 0) || 0;
  const aheadBy = Number(aheadRaw ?? 0) || 0;
  const compareStatus =
    aheadBy > 0 && behindBy > 0 ? "diverged" : aheadBy > 0 ? "ahead" : behindBy > 0 ? "behind" : "identical";
  const commits = Number((await gitOrNull(root, ["rev-list", "--count", `${baseRef}..HEAD`]))?.trim() ?? 0) || 0;

  const ignored = files.filter((file) =>
    config.ignorePaths.some((glob) => kit.policy.matchGlob(glob, file.filename))
  );
  const gateChanged = files
    .map((file) => file.filename)
    .filter((filePath) => !ignored.some((entry) => entry.filename === filePath));

  const readAt = new Date().toISOString();
  const source = "local git working tree via solvelang_verify_change (packages/mcp-server)";

  const outRoot = await mkdtemp(path.join(os.tmpdir(), "solvelang-verify-"));
  let gateResult: Record<string, unknown> | null = null;
  let prGate: unknown;
  try {
    const outDir = path.join(outRoot, "gate-out");
    await runGateCli({
      cliPath: kit.gateCliPath,
      root,
      changedFiles: gateChanged,
      repo: repoLabel,
      revision: headSha,
      outDir,
      policyPath: existsSync(path.join(root, POLICY_PATH)) ? POLICY_PATH : undefined,
    });
    const gateResultPath = path.join(outDir, "result.json");
    if (existsSync(gateResultPath)) {
      try {
        gateResult = JSON.parse(await readFile(gateResultPath, "utf8")) as Record<string, unknown>;
      } catch {
        gateResult = null;
      }
    }
    if (gateResult) {
      prGate = kit.forgeReceipt.mapPrGateResult(
        gateResult,
        `SolveLang PR Gate CLI (packages/pr-gate, report-only mode) run locally by solvelang_verify_change on the working tree at ${root}, read ${readAt}.`
      );
    } else {
      // Mirrors the server-side collector's no-result state: the
      // route is recorded, never silently dropped.
      prGate = {
        status: "not-run",
        reason:
          "The local PR Gate run produced no result document (the gate CLI did not complete), so no blast-radius evidence is claimed for this change set.",
        provenance: `solvelang_verify_change local run, ${readAt}.`,
      };
    }
  } finally {
    await rm(outRoot, { recursive: true, force: true }).catch(() => {});
  }

  const additions = files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = files.reduce((sum, file) => sum + file.deletions, 0);
  const input = {
    pr: {
      owner,
      repo: repoName,
      number: 0,
      title: options.title ?? `local change set on ${headRef} vs ${baseRef} (no pull request exists yet)`,
      url: remote?.url ?? "",
      state: "local",
      draft: false,
      author,
      createdAt: readAt,
      updatedAt: readAt,
      headSha,
      headRef,
      baseRef,
      baseSha,
      mergeable: null,
      mergeableState: "unknown",
      changedFiles: files.length,
      additions,
      deletions,
      commits,
    },
    files,
    checkRuns: [],
    reviews: [],
    compare: { status: compareStatus, aheadBy, behindBy },
    prGate,
    readAt,
    source,
  };

  const receipt = kit.receiptCore.buildChangeImpactReceipt(input as never) as {
    grading: VerifyChangeResult["grading"];
  };
  const { blocked, reasons } = kit.verdict.computeBlocking({
    gateRoute: prGate,
    checkRuns: [],
    requiredChecks: config.requiredChecks,
    ownCheckName: OWN_CHECK_NAME,
    configInvalid,
  } as never);
  const annotations = kit.verdict.computeAnnotations({ receipt, gateResult } as never);
  const durationMs = Date.now() - startedAt;
  const composed = kit.verdict.composeCheckSummary({
    mode: config.mode,
    blocked,
    reasons,
    grading: receipt.grading,
    configInvalid,
    ignoredCount: ignored.length,
    durationMs,
  } as never);
  const conclusion: VerifyChangeResult["conclusion"] =
    config.mode === "enforce" && blocked ? "failure" : "success";

  return {
    schema: VERIFY_CHANGE_SCHEMA,
    repo: repoLabel,
    repoRoot: root,
    baseRef,
    baseSha,
    headSha,
    headRef,
    changeSet: `working tree vs ${baseRef}${includeUntracked ? " (including untracked files)" : ""}`,
    config: {
      mode: config.mode,
      invalid: configInvalid,
      present: configPresent,
      requiredChecks: [...config.requiredChecks],
    },
    grading: receipt.grading,
    blocked,
    blockedReasons: reasons,
    conclusion,
    title: composed.title,
    summary: composed.summary,
    annotations,
    receipt,
    receiptMarkdown: kit.receiptCore.renderChangeImpactReceiptMarkdown(receipt as never),
  };
}

// --- MCP registration ------------------------------------------------

function textResult(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

const verifyChangeInputSchema = z.object({
  path: z
    .string()
    .min(1)
    .max(4_096)
    .optional()
    .describe(
      "Workspace-relative path to the git repository to grade (default \".\" — the workspace root). The repository root is graded, even when a subdirectory is given."
    ),
  baseRef: z
    .string()
    .min(1)
    .max(256)
    .optional()
    .describe(
      "Git ref the working tree is graded against (default \"HEAD\": staged, unstaged and untracked work). Name a base branch or commit to grade a committed change set before pushing it."
    ),
  includeUntracked: z
    .boolean()
    .default(true)
    .describe("Include untracked files as added changes (default true). Ignored files are never included."),
  title: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe("Optional title recorded on the receipt instead of the generated local-change-set title."),
});

export function registerVerifyTools(server: McpServer): void {
  server.registerTool(
    "solvelang_verify_change",
    {
      title: "Verify this change (local Verification grading)",
      description:
        "Grade a local change set before pushing, with the same grader the SolveLang Verification service runs server-side: the PR Gate runs report-only on the tree, the Change Impact Receipt is built by the shared receipt builder, and the verdict (blocking, annotations, summary) comes from the shared verdict layer. Returns the graded receipt for the working tree against a base ref — findings labeled verified / failed / unverified with provenance, exactly as the service would post them on a pull request for the same tree. Read-only: git and file reads only, gate artifacts in a temp directory, no repository code is executed and nothing is posted anywhere. The repo's .github/solvelang-verification.json is read at the base ref, so a change cannot weaken its own gate; CI and review evidence are honestly recorded as absent (nothing has run on an unpushed change).",
      inputSchema: verifyChangeInputSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (input) => textResult(await verifyLocalChange(input))
  );
}
