import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const lock = JSON.parse(readFileSync(join(here, "..", "package-lock.json"), "utf8"));
const packages = lock.packages || {};

function cmp(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}
const gte = (v, floor) => cmp(v, floor) >= 0;

test("@hono/node-server is at or above the GHSA-rmxm-3fg6-px4f patched version (alert #70)", () => {
  const entry = packages["node_modules/@hono/node-server"];
  assert.ok(entry, "@hono/node-server must be present in the lockfile");
  assert.ok(gte(entry.version, "2.1.3"), `@hono/node-server ${entry.version} < 2.1.3`);
});

test("@hono/node-server is outside the GHSA-jpvv-r467-5p4w vulnerable range (alert #72)", () => {
  const entry = packages["node_modules/@hono/node-server"];
  assert.ok(entry, "@hono/node-server must be present in the lockfile");
  assert.ok(gte(entry.version, "1.19.18"), `@hono/node-server ${entry.version} is in the < 1.19.18 vulnerable range`);
});

test("no minimatch instance sits in the GHSA-g3hv-75wg-m249 range >= 7.0.0, < 11.0.1 (alert #71)", () => {
  const offenders = Object.entries(packages)
    .filter(([path]) => path.endsWith("node_modules/minimatch"))
    .filter(([, entry]) => gte(entry.version, "7.0.0") && cmp(entry.version, "11.0.1") < 0)
    .map(([path, entry]) => `${path}@${entry.version}`);
  assert.deepEqual(offenders, [], `vulnerable minimatch instances remain: ${offenders.join(", ")}`);
});

test("the typescript-estree minimatch instance is at or above 11.0.1 (alert #71)", () => {
  const entry = packages["node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch"];
  assert.ok(entry, "typescript-estree minimatch must be present in the lockfile");
  assert.ok(gte(entry.version, "11.0.1"), `minimatch ${entry.version} < 11.0.1`);
});
