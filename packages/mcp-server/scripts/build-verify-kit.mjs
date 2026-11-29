// Builds the verify kit the MCP server's solvelang_verify_change
// tool consumes at runtime: the shared grader the Verification
// service runs server-side, compiled/copied from the canonical
// repository sources into dist/src/verify-kit/:
//
//   1. packages/pr-gate → its own tsc build; the compiled tree is
//      copied (JS only) to dist/src/verify-kit/pr-gate/ — it carries
//      the gate CLI the tool spawns, the policy module (matchGlob),
//      and the forge/github receipt mapping (mapPrGateResult).
//   2. the site's Change Impact Receipt core →
//      dist/src/verify-kit/receipt.cjs, compiled standalone (the
//      builder is dependency-free by design), so the tool grades
//      with the exact code the public page and the service use.
//   3. services/verification/src/verdict.js →
//      dist/src/verify-kit/verdict.mjs, copied verbatim (the verdict
//      layer is dependency-free ESM), so local blocking/annotation/
//      summary semantics are the service's own.
//
// This mirrors services/verification/scripts/build-kit.mjs, which
// assembles the same kit for the service. Run as part of
// `npm run build` in packages/mcp-server. Idempotent; safe to
// re-run. The kit is a build artifact — never edited by hand and
// never committed; the packed-tarball allowlist in
// scripts/smoke-packed.mjs pins its exact contents.
//
// Staged builds: release-finalization qualification copies this
// package alone into a temp directory (no sibling sources) and runs
// `npm run build` there; the staged copy carries the built dist with
// it, so the script keeps the carried kit in that shape and only
// fails when neither the sources nor a built kit exist.
//
// Stdout discipline: this script prints NOTHING to stdout (status
// lines and child output go to stderr), because `npm pack --json`
// runs the build through the pack lifecycle and its stdout is
// JSON.parsed by the plugin roundtrip smoke.
import { spawnSync } from "node:child_process";
import { cp, copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(packageDir, "..", "..");
const prGateDir = path.join(repoRoot, "packages", "pr-gate");
const tscBin = path.join(prGateDir, "node_modules", ".bin", "tsc");
const kitDir = path.join(packageDir, "dist", "src", "verify-kit");
const receiptSource = path.join(repoRoot, "site", "app", "change-impact-receipt", "core", "receipt.ts");
const verdictSource = path.join(repoRoot, "services", "verification", "src", "verdict.js");

function run(command, args, cwd) {
  // Child output is forwarded to STDERR, never stdout: `npm pack
  // --json` runs the build through the pack lifecycle and consumers
  // JSON.parse its stdout (scripts/smoke-plugin-roundtrip.mjs) — a
  // single stray stdout line from this script corrupts that parse.
  // The stock tsc build printed nothing; the kit build keeps the
  // same discipline.
  const result = spawnSync(command, args, {
    cwd,
    stdio: ["inherit", "pipe", "inherit"],
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.stdout) process.stderr.write(result.stdout);
  if (result.status !== 0) {
    console.error(`build-verify-kit: failed: ${command} ${args.join(" ")} (exit ${result.status})`);
    process.exit(1);
  }
}

// The kit is compiled from canonical sources that live OUTSIDE this
// package (packages/pr-gate, the site receipt core, the verification
// service's verdict layer). Release-finalization qualification stages
// this package ALONE in a temp directory and runs `npm run build`
// there — the sibling sources do not exist in that staging, but the
// staged copy carries the already-built dist (kit included) with it.
// In that shape the honest build is: keep the carried kit, compile
// the package's own TypeScript, and say so. In a real repository
// checkout the sources are present and the kit is always rebuilt
// from them; sources missing AND no carried kit is a hard failure.
const kitSourcesPresent =
  existsSync(prGateDir) && existsSync(receiptSource) && existsSync(verdictSource);
if (!kitSourcesPresent) {
  const carriedKit = [
    path.join(kitDir, "pr-gate", "packages", "pr-gate", "src", "cli.js"),
    path.join(kitDir, "receipt.cjs"),
    path.join(kitDir, "verdict.mjs"),
  ];
  if (carriedKit.every((artifact) => existsSync(artifact))) {
    console.error(
      "build-verify-kit: canonical kit sources are not present (staged package build) — keeping the kit already built in dist/src/verify-kit"
    );
    process.exit(0);
  }
  console.error(
    "build-verify-kit: canonical kit sources are missing and no built kit exists in dist/src/verify-kit — build from a full repository checkout"
  );
  process.exit(1);
}

if (!existsSync(tscBin)) {
  run("npm", ["ci"], prGateDir);
}
run("npm", ["run", "build"], prGateDir);
await rm(kitDir, { recursive: true, force: true });
await mkdir(kitDir, { recursive: true });

// 1. The compiled PR Gate tree (JS runtime files only — the .d.ts
// and source-map files are not runtime inputs). The tree is
// CommonJS (packages/pr-gate declares "type": "commonjs", which is
// what governs its dist files in the repository layout); the kit
// carries a marker package.json saying the same, so Node loads the
// copied files as CommonJS inside this ESM package too.
await cp(path.join(prGateDir, "dist"), path.join(kitDir, "pr-gate"), {
  recursive: true,
  filter: (source) => {
    if (source.includes("node_modules")) return false;
    // Compiled test files are not runtime inputs.
    if (source.split(path.sep).includes("test")) return false;
    const stat = path.basename(source);
    if (stat.endsWith(".d.ts") || stat.endsWith(".js.map") || stat.endsWith(".tsbuildinfo")) return false;
    return true;
  },
});
await writeFile(path.join(kitDir, "pr-gate", "package.json"), '{\n  "type": "commonjs"\n}\n');

// 2. The receipt core, compiled standalone exactly as the service's
// build-kit compiles it (CommonJS, renamed to .cjs).
const receiptStage = path.join(kitDir, "receipt-stage");
await mkdir(receiptStage, { recursive: true });
run(
  tscBin,
  [
    receiptSource,
    "--outDir", receiptStage,
    "--module", "commonjs",
    "--target", "es2022",
    "--moduleResolution", "node",
    "--skipLibCheck",
  ],
  repoRoot
);
await copyFile(path.join(receiptStage, "receipt.js"), path.join(kitDir, "receipt.cjs"));
await rm(receiptStage, { recursive: true, force: true });

// 3. The verdict layer, verbatim.
await copyFile(verdictSource, path.join(kitDir, "verdict.mjs"));

const expected = [
  path.join(kitDir, "pr-gate", "packages", "pr-gate", "src", "cli.js"),
  path.join(kitDir, "pr-gate", "packages", "pr-gate", "src", "policy.js"),
  path.join(kitDir, "pr-gate", "packages", "pr-gate", "src", "forge-receipt.js"),
  path.join(kitDir, "receipt.cjs"),
  path.join(kitDir, "verdict.mjs"),
];
for (const artifact of expected) {
  if (!existsSync(artifact)) {
    console.error(`build-verify-kit: missing artifact ${artifact}`);
    process.exit(1);
  }
}

// The kit must be self-contained: no bare (npm) requires anywhere in
// the copied gate tree — every import resolves inside the kit or to
// a node: builtin, so the packed MCP tarball runs it as-is.
async function assertSelfContained(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await assertSelfContained(full);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      const text = await readFile(full, "utf8");
      for (const match of text.matchAll(/require\(\s*"([^"]+)"\s*\)/g)) {
        const specifier = match[1];
        if (!specifier.startsWith(".") && !specifier.startsWith("node:")) {
          console.error(`build-verify-kit: bare require "${specifier}" in ${full} — the kit would not be self-contained`);
          process.exit(1);
        }
      }
    }
  }
}
await assertSelfContained(path.join(kitDir, "pr-gate"));

console.error("build-verify-kit: kit ready");
