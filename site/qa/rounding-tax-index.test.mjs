import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("rounding-tax-index carries the canonical 75-repo dataset, never the 7-repo headline", () => {
  const data = JSON.parse(read("data/rounding-tax-index.json"));
  assert.equal(data.schema, "solvelang.rounding-tax-index.v2");
  assert.equal(data.totals.repoCount, 75);
  assert.equal(data.totals.estimatedJobs, 3403);
  assert.equal(data.totals.runsScanned, 1909);
  assert.equal(data.totals.pooledWastePct, 21.5);
  assert.equal(data.totals.medianRepoWastePct, 34.0);
  assert.equal(data.totals.medianRepoN, 43);
  assert.equal(data.repos.length, 43);
  let prev = Infinity;
  for (const row of data.repos) {
    assert.match(row.repo, /^[\w.-]+\/[\w.-]+$/);
    assert.ok(row.nonzeroJobs >= 20);
    assert.ok(row.roundingWastePct <= prev + 1e-9, "sorted descending by waste");
    prev = row.roundingWastePct;
    const expected = ((row.billedMinutes - row.actualMinutes) / row.billedMinutes) * 100;
    assert.ok(Math.abs(row.roundingWastePct - expected) <= 0.15, `${row.repo} waste matches billed/actual`);
  }
  const median = data.repos.map((r) => r.roundingWastePct).sort((a, b) => a - b)[21];
  assert.ok(Math.abs(median - 34.0) <= 0.15, "median repo waste is 34.0%");
});

test("rounding-tax-index page, route and llms.txt stay wired and honest", () => {
  const routes = read("app/i18n/routes.ts");
  const llms = read("public/llms.txt");
  const page = read("app/(english)/rounding-tax-index/page.tsx");
  assert.match(routes, /segment: "rounding-tax-index", classification: "english-only-technical", sitemap: true/);
  assert.ok(llms.includes("https://www.solve-lang.com/rounding-tax-index/"));
  assert.ok(llms.includes("75 most-starred"), "llms.txt carries canonical sample");
  assert.ok(!llms.includes("30.2"), "llms.txt never carries the 7-repo headline");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/rounding-tax-index\/"/);
  assert.match(page, /SolveLang runners are Linux-only today/);
  assert.match(page, /Most-starred ≠ typical/);
  assert.match(page, /Public minutes are generally free/);
  assert.ok(!page.includes("30.2"), "page never carries the 7-repo headline");
});
