import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const packageRoot = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(path.join(packageRoot, "package.json"), "utf8"));
const expectedFiles = [
  "package/LICENSE",
  "package/README.md",
  "package/dist/src/account-validator.d.ts",
  "package/dist/src/account-validator.js",
  "package/dist/src/bus-cli.d.ts",
  "package/dist/src/bus-cli.js",
  "package/dist/src/bus-client.d.ts",
  "package/dist/src/bus-client.js",
  "package/dist/src/bus-daemon.d.ts",
  "package/dist/src/bus-daemon.js",
  "package/dist/src/bus-envelope.d.ts",
  "package/dist/src/bus-envelope.js",
  "package/dist/src/context-compaction-tools.d.ts",
  "package/dist/src/context-compaction-tools.js",
  "package/dist/src/context-compaction.d.ts",
  "package/dist/src/context-compaction.js",
  "package/dist/src/context-handoff.d.ts",
  "package/dist/src/context-handoff.js",
  "package/dist/src/context-index-tools.d.ts",
  "package/dist/src/context-index-tools.js",
  "package/dist/src/context-index.d.ts",
  "package/dist/src/context-index.js",
  "package/dist/src/context-pack.d.ts",
  "package/dist/src/context-pack.js",
  "package/dist/src/context-selection.d.ts",
  "package/dist/src/context-selection.js",
  "package/dist/src/context-tools.d.ts",
  "package/dist/src/context-tools.js",
  "package/dist/src/context-workspace.d.ts",
  "package/dist/src/context-workspace.js",
  "package/dist/src/index.d.ts",
  "package/dist/src/index.js",
  "package/dist/src/n8n.d.ts",
  "package/dist/src/n8n.js",
  "package/dist/src/relay-cli.d.ts",
  "package/dist/src/relay-cli.js",
  "package/dist/src/relay.d.ts",
  "package/dist/src/relay.js",
  "package/dist/src/remote-cli.d.ts",
  "package/dist/src/remote-cli.js",
  "package/dist/src/remote.d.ts",
  "package/dist/src/remote.js",
  "package/dist/src/solve-graph-affected-validations.d.ts",
  "package/dist/src/solve-graph-affected-validations.js",
  "package/dist/src/solve-graph-alternative-paths.d.ts",
  "package/dist/src/solve-graph-alternative-paths.js",
  "package/dist/src/solve-graph-cycles.d.ts",
  "package/dist/src/solve-graph-cycles.js",
  "package/dist/src/solve-graph-entrypoints.d.ts",
  "package/dist/src/solve-graph-entrypoints.js",
  "package/dist/src/solve-graph-hotspots.d.ts",
  "package/dist/src/solve-graph-hotspots.js",
  "package/dist/src/solve-graph-impact-explanation.d.ts",
  "package/dist/src/solve-graph-impact-explanation.js",
  "package/dist/src/solve-graph-ranked-search.d.ts",
  "package/dist/src/solve-graph-ranked-search.js",
  "package/dist/src/solve-graph-security-summary.d.ts",
  "package/dist/src/solve-graph-security-summary.js",
  "package/dist/src/solve-graph-shortest-path-explanation.d.ts",
  "package/dist/src/solve-graph-shortest-path-explanation.js",
  "package/dist/src/solve-graph-shortest-path.d.ts",
  "package/dist/src/solve-graph-shortest-path.js",
  "package/dist/src/solve-graph-unreachable-candidates.d.ts",
  "package/dist/src/solve-graph-unreachable-candidates.js",
  "package/dist/src/solve-graph.d.ts",
  "package/dist/src/solve-graph.js",
  "package/dist/src/team-billing.d.ts",
  "package/dist/src/team-billing.js",
  "package/dist/src/team.d.ts",
  "package/dist/src/team.js",
  "package/dist/src/verify-change.d.ts",
  "package/dist/src/verify-change.js",
  "package/dist/src/verify-kit/pr-gate/package.json",
  "package/dist/src/verify-kit/pr-gate/packages/mcp-server/src/context-pack.js",
  "package/dist/src/verify-kit/pr-gate/packages/mcp-server/src/context-selection.js",
  "package/dist/src/verify-kit/pr-gate/packages/mcp-server/src/context-workspace.js",
  "package/dist/src/verify-kit/pr-gate/packages/mcp-server/src/solve-graph.js",
  "package/dist/src/verify-kit/pr-gate/packages/mcp-server/src/workspace.js",
  "package/dist/src/verify-kit/pr-gate/packages/pr-gate/src/azure-receipt.js",
  "package/dist/src/verify-kit/pr-gate/packages/pr-gate/src/bitbucket-receipt.js",
  "package/dist/src/verify-kit/pr-gate/packages/pr-gate/src/cli.js",
  "package/dist/src/verify-kit/pr-gate/packages/pr-gate/src/forge-receipt.js",
  "package/dist/src/verify-kit/pr-gate/packages/pr-gate/src/github-receipt.js",
  "package/dist/src/verify-kit/pr-gate/packages/pr-gate/src/gitlab-receipt.js",
  "package/dist/src/verify-kit/pr-gate/packages/pr-gate/src/policy.js",
  "package/dist/src/verify-kit/pr-gate/packages/pr-gate/src/report.js",
  "package/dist/src/verify-kit/pr-gate/site/app/change-impact-receipt/core/receipt.js",
  "package/dist/src/verify-kit/pr-gate/site/app/repository-audit/core/ingestion.js",
  "package/dist/src/verify-kit/pr-gate/site/app/repository-audit/core/inventory.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/affected-validations.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/blade-directive-extractor.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/canonical.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/contracts.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/dependency-extractor.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/impact-explanation.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/import-extractor.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/inventory-extractor.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/limits.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/php-import-extractor.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/python-import-extractor.js",
  "package/dist/src/verify-kit/pr-gate/site/app/solve-graph/core/query-impact.js",
  "package/dist/src/verify-kit/receipt.cjs",
  "package/dist/src/verify-kit/verdict.mjs",
  "package/dist/src/workspace.d.ts",
  "package/dist/src/workspace.js",
  "package/package.json",
];

assert.equal(manifest.name, "@solvelang/mcp-server");
assert.equal(manifest.private, false, "package must explicitly opt out of npm private mode");
assert.equal(manifest.publishConfig?.access, "public", "scoped package must explicitly publish with public access");
assert.deepEqual(manifest.bin, {
  "solvelang-mcp": "dist/src/index.js",
});

const temporaryRoot = await mkdtemp(path.join(os.tmpdir(), "solvelang-packed-"));
try {
  const npmEnvironment = { ...process.env, npm_config_cache: path.join(temporaryRoot, "npm-cache") };
  const { stdout } = await execFileAsync("npm", ["pack", "--json", "--pack-destination", temporaryRoot], {
    cwd: packageRoot,
    env: npmEnvironment,
    maxBuffer: 10 * 1024 * 1024,
  });
  const [packResult] = JSON.parse(stdout);
  const packedFiles = packResult.files.map(({ path: filePath }) => `package/${filePath}`).sort();
  assert.deepEqual(packedFiles, expectedFiles, "tarball contents must match the reviewed runtime allowlist");

  for (const entrypoint of ["dist/src/index.js", "dist/src/remote-cli.js", "dist/src/bus-cli.js", "dist/src/relay-cli.js"]) {
    const executable = packResult.files.find(({ path: filePath }) => filePath === entrypoint);
    assert.ok(executable, `packed CLI entrypoint is missing: ${entrypoint}`);
    assert.equal(executable.mode & 0o111, 0o111, `packed CLI entrypoint must be executable: ${entrypoint}`);
  }

  const consumerRoot = path.join(temporaryRoot, "consumer");
  await mkdir(consumerRoot);
  await writeFile(path.join(consumerRoot, "package.json"), '{"private":true,"type":"module"}\n');
  const tarballPath = path.join(temporaryRoot, packResult.filename);
  await execFileAsync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", tarballPath], {
    cwd: consumerRoot,
    env: npmEnvironment,
    maxBuffer: 10 * 1024 * 1024,
  });

  const installedPackage = JSON.parse(await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "package.json"),
    "utf8",
  ));
  assert.deepEqual(installedPackage.bin, {
    "solvelang-mcp": "dist/src/index.js",
  });

  const installedRuntimeRoot = path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src");
  const { buildContextSelection } = await import(pathToFileURL(path.join(installedRuntimeRoot, "context-selection.js")).href);
  const { buildContextPack } = await import(pathToFileURL(path.join(installedRuntimeRoot, "context-pack.js")).href);
  const selection = buildContextSelection(["src/entry.ts"]);
  const selectedPack = buildContextPack("rare_task_marker", [{
    path: "src/entry.ts", text: "export const value = 17;\n", selection: selection.hints.get("src/entry.ts"),
  }]);
  assert.deepEqual(selectedPack.entries.map((entry) => entry.path), ["src/entry.ts"], "installed runtime must select explicit changed paths without a lexical match");
  assert.deepEqual(selectedPack.entries[0].reasons, ["explicit-changed-path"]);

  const installedEntrypoint = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "index.js"),
    "utf8",
  );
  assert.match(installedEntrypoint, /registerContextTools/, "packed consumer must register Solve Context in the shared MCP server");
  assert.match(installedEntrypoint, /solvelang_graph_explain_shortest_path/, "packed consumer must include the shortest-path explanation MCP tool registration");
  assert.match(installedEntrypoint, /explainSolveGraphShortestPath/, "packed consumer must compose the registered shortest-path tool through the reviewed explanation contract");
  assert.match(installedEntrypoint, /solvelang_graph_explain_alternative_paths/, "packed consumer must include the alternative-path explanation MCP tool registration");
  assert.match(installedEntrypoint, /explainSolveGraphAlternativePaths/, "packed consumer must compose the registered alternative-path tool through the reviewed explanation contract");
  assert.match(installedEntrypoint, /solvelang_graph_explain_impact/, "packed consumer must include the impact explanation MCP tool registration");
  assert.match(installedEntrypoint, /explainSolveGraphImpact/, "packed consumer must compose the registered impact tool through the reviewed explanation contract");
  assert.match(installedEntrypoint, /solvelang_graph_cycles/, "packed consumer must include the cycle MCP tool registration");
  assert.match(installedEntrypoint, /findSolveGraphCycles/, "packed consumer must compose the registered cycle tool through the reviewed cycle contract");
  assert.match(installedEntrypoint, /solvelang_graph_hotspots/, "packed consumer must include the hotspot MCP tool registration");
  assert.match(installedEntrypoint, /findSolveGraphHotspots/, "packed consumer must compose the registered hotspot tool through the reviewed hotspot contract");
  assert.match(installedEntrypoint, /solvelang_graph_entrypoint_candidates/, "packed consumer must include the entrypoint-candidates MCP tool registration");
  assert.match(installedEntrypoint, /solvelang_graph_unreachable_candidates/, "packed consumer must include the unreachable-candidates MCP tool registration");
  assert.match(installedEntrypoint, /solvelang_graph_security_summary/, "packed consumer must include the security-summary MCP tool registration");
  assert.match(installedEntrypoint, /solvelang_graph_affected_validations/, "packed consumer must include the affected-validation MCP tool registration");
  assert.match(installedEntrypoint, /findSolveGraphAffectedValidations/, "packed consumer must compose the registered affected-validation tool through the reviewed contract");

  const installedContextTools = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "context-tools.js"),
    "utf8",
  );
  assert.match(installedContextTools, /solvelang_context_plan/, "packed consumer must include the context-plan MCP tool");
  assert.match(installedContextTools, /solvelang_context_pack/, "packed consumer must include the context-pack MCP tool");
  assert.match(installedContextTools, /solvelang_context_retrieve/, "packed consumer must include exact context retrieval");
  assert.match(installedContextTools, /solvelang_context_handoff/, "packed consumer must include Claude/Codex handoff creation");
  assert.match(installedContextTools, /solvelang_context_handoff_validate/, "packed consumer must include handoff freshness validation");
  assert.match(installedContextTools, /solvelang_context_compact_structured/, "packed consumer must advertise structured context compaction");
  assert.match(installedContextTools, /solvelang_context_expand_rle/, "packed consumer must advertise byte-exact RLE expansion");
  assert.match(installedContextTools, /solvelang_context_capabilities/, "packed consumer must expose Solve Context boundaries");

  const installedContextWorkspace = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "context-workspace.js"),
    "utf8",
  );
  assert.match(installedContextWorkspace, /source changed after the handle was created/, "packed context retrieval must reject stale source identity");
  assert.match(installedContextWorkspace, /sensitive path/, "packed context runtime must keep the sensitive-path gate");

  const installedContextHandoff = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "context-handoff.js"),
    "utf8",
  );
  assert.match(installedContextHandoff, /content-addressed/, "packed handoff runtime must retain the content-freshness contract");
  assert.match(installedContextHandoff, /not an authentication signature/, "packed handoff runtime must retain the checksum trust caveat");
  assert.match(installedContextHandoff, /sensitive path/, "packed handoff runtime must deny likely secret paths");

  const installedCompactionTools = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "context-compaction-tools.js"),
    "utf8",
  );
  assert.match(installedCompactionTools, /solvelang_context_compact_structured/, "packed consumer must include structured compaction registration");
  assert.match(installedCompactionTools, /solvelang_context_expand_rle/, "packed consumer must include exact RLE expansion registration");
  assert.match(installedCompactionTools, /numeric token spelling is not changed/, "packed consumer must retain numeric-lexeme fidelity guidance");

  const installedCompaction = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "context-compaction.js"),
    "utf8",
  );
  assert.match(installedCompaction, /json-whitespace-v0/, "packed compactor must include the token-preserving JSON codec");
  assert.match(installedCompaction, /line-rle-v0/, "packed compactor must include the byte-exact line RLE codec");
  assert.match(installedCompaction, /no-byte-reduction/, "packed compactor must refuse false savings claims");
  assert.doesNotMatch(installedCompaction, /JSON\.stringify\(JSON\.parse/, "packed JSON compactor must not parse-and-reserialize emitted JSON");

  const installedVerifyChange = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "verify-change.js"),
    "utf8",
  );
  assert.match(installedVerifyChange, /solvelang_verify_change/, "packed consumer must include the verify-change MCP tool registration");
  assert.match(installedVerifyChange, /verify-kit/, "packed verify-change runtime must load the shared grader kit");

  const installedVerifyKitCli = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "verify-kit", "pr-gate", "packages", "pr-gate", "src", "cli.js"),
    "utf8",
  );
  assert.match(installedVerifyKitCli, /runPrGate/, "packed verify kit must include the PR Gate CLI the tool spawns");
  const installedVerifyKitVerdict = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "verify-kit", "verdict.mjs"),
    "utf8",
  );
  assert.match(installedVerifyKitVerdict, /computeBlocking/, "packed verify kit must include the shared verdict layer");

  const installedRemote = await readFile(
    path.join(consumerRoot, "node_modules", "@solvelang", "mcp-server", "dist", "src", "remote.js"),
    "utf8",
  );
  assert.match(installedRemote, /StreamableHTTPServerTransport/, "packed consumer must include the Streamable HTTP transport boundary");
  assert.match(installedRemote, /solvelang_capabilities/, "packed remote consumer must include the remote capability tool");
  assert.match(installedRemote, /remote-read-only/, "packed remote consumer must expose the remote read-only authority mode");
  assert.doesNotMatch(installedRemote, /resolveWorkspaceInput|SOLVELANG_SOLVEC|spawn\(/, "remote runtime must not include local workspace or subprocess capability");

  const workspaceRoot = path.join(temporaryRoot, "workspace");
  await mkdir(workspaceRoot);
  const child = execFile("npx", ["--no-install", "solvelang-mcp"], {
    cwd: consumerRoot,
    env: { ...npmEnvironment, SOLVELANG_WORKSPACE_ROOT: workspaceRoot },
  });
  const startup = await new Promise((resolve, reject) => {
    let stderr = "";
    const timer = setTimeout(() => reject(new Error(`packaged server did not start: ${stderr}`)), 10_000);
    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString();
      if (stderr.includes("SolveLang MCP server running")) {
        clearTimeout(timer);
        resolve(stderr);
      }
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("exit", (code) => {
      if (!stderr.includes("SolveLang MCP server running")) {
        clearTimeout(timer);
        reject(new Error(`packaged server exited with ${code}: ${stderr}`));
      }
    });
  });
  assert.match(startup, /SolveLang MCP server running/);
  child.kill("SIGTERM");

  let remoteFailure;
  try {
    await execFileAsync("node", [path.join(installedRuntimeRoot, "remote-cli.js")], {
      cwd: consumerRoot,
      env: npmEnvironment,
      timeout: 10_000,
      maxBuffer: 1024 * 1024,
    });
  } catch (error) {
    remoteFailure = error;
  }
  assert.ok(remoteFailure, "remote executable must fail closed when no bearer token is configured");
  const remoteErrorText = `${remoteFailure.stderr ?? ""}\n${remoteFailure.stdout ?? ""}`;
  assert.match(remoteErrorText, /bearer token/i, "remote executable must explain the missing bearer-token gate");
  assert.doesNotMatch(remoteErrorText, /PRIVATE KEY|github_pat_|gh[pousr]_/i, "remote startup failure must not emit credential material");

  console.log(`Packed smoke test passed: ${packResult.filename}`);
  console.log(expectedFiles.join("\n"));
} finally {
  await rm(temporaryRoot, { recursive: true, force: true });
}
