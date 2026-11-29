import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";

// Verify-kit integrity: the kit under dist/src/verify-kit is the
// shared grader — it must be the canonical sources, compiled/copied
// by scripts/build-verify-kit.mjs, never a hand-edited fork. These
// assertions pin that: the verdict layer is byte-identical to the
// Verification service's module, the receipt core exposes the
// builder the site and the service share, the gate tree is
// CommonJS-governed and free of bare (npm) requires, and the gate
// CLI entry the tool spawns is present.

const require = createRequire(import.meta.url);
const packageRoot = process.cwd();
const kitDir = path.join(packageRoot, "dist", "src", "verify-kit");
const repoRoot = path.resolve(packageRoot, "..", "..");
const prGateSrc = path.join(kitDir, "pr-gate", "packages", "pr-gate", "src");

async function* walkJs(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkJs(full);
    else if (entry.isFile() && entry.name.endsWith(".js")) yield full;
  }
}

test("the verify kit carries the canonical verdict layer byte for byte", async () => {
  const kitVerdict = await readFile(path.join(kitDir, "verdict.mjs"), "utf8");
  const canonical = await readFile(
    path.join(repoRoot, "services", "verification", "src", "verdict.js"),
    "utf8"
  );
  assert.equal(kitVerdict, canonical);
});

test("the verify kit receipt core and gate modules load and expose the grader surface", async () => {
  const receiptCore = require(path.join(kitDir, "receipt.cjs")) as Record<string, unknown>;
  assert.equal(typeof receiptCore.buildChangeImpactReceipt, "function");
  assert.equal(typeof receiptCore.renderChangeImpactReceiptMarkdown, "function");

  const policy = require(path.join(prGateSrc, "policy.js")) as Record<string, unknown>;
  assert.equal(typeof policy.matchGlob, "function");

  const forgeReceipt = require(path.join(prGateSrc, "forge-receipt.js")) as Record<string, unknown>;
  assert.equal(typeof forgeReceipt.mapPrGateResult, "function");

  const githubReceipt = require(path.join(prGateSrc, "github-receipt.js")) as Record<string, unknown>;
  assert.equal(typeof githubReceipt.collectGithubReceiptInput, "function");
  assert.equal(typeof githubReceipt.mapGithubPullRequest, "function");

  const cli = await readFile(path.join(prGateSrc, "cli.js"), "utf8");
  assert.match(cli, /runPrGate/);
});

test("the copied gate tree is CommonJS-governed and self-contained", async () => {
  const marker = JSON.parse(
    await readFile(path.join(kitDir, "pr-gate", "package.json"), "utf8")
  ) as { type?: string };
  assert.equal(marker.type, "commonjs");

  let fileCount = 0;
  for await (const file of walkJs(path.join(kitDir, "pr-gate"))) {
    fileCount += 1;
    const text = await readFile(file, "utf8");
    for (const match of text.matchAll(/require\(\s*"([^"]+)"\s*\)/g)) {
      const specifier = match[1];
      assert.ok(
        specifier.startsWith(".") || specifier.startsWith("node:"),
        `${file} has a bare require "${specifier}" — the packed kit would not run standalone`
      );
    }
  }
  assert.ok(fileCount >= 20, `expected the full gate tree in the kit, found ${fileCount} JS files`);
});
