import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("rounding-tax-index dataset carries internally consistent, reproducible receipts", () => {
  const data = JSON.parse(read("data/rounding-tax-index.json"));
  assert.equal(data.schema, "solvelang.rounding-tax-index.v1");
  assert.match(data.capturedDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(data.rates.githubLinuxUsdPerMin, 0.006);
  assert.equal(data.rates.solvelangStandardUsdPerMin, 0.004);
  assert.equal(data.rates.solvelangMinSeconds, 10);
  assert.ok(Array.isArray(data.repos) && data.repos.length >= 6, "dataset must include at least 6 measured repos");

  let sumJobs = 0;
  let sumRuns = 0;
  let sumActualSec = 0;
  let sumBilledMin = 0;
  let prevWaste = Infinity;

  for (const row of data.repos) {
    assert.match(row.repo, /^[\w.-]+\/[\w.-]+$/);
    assert.ok(row.linuxJobs >= 10, `${row.repo} has at least 10 measured Linux jobs`);
    assert.ok(row.billedMinutes >= row.actualMinutes, `${row.repo} billed minutes >= actual minutes`);
    assert.ok(row.roundingWastePct <= prevWaste + 1e-9, "rows sorted descending by roundingWastePct");
    prevWaste = row.roundingWastePct;

    const expectedWaste = ((row.billedMinutes - row.actualMinutes) / row.billedMinutes) * 100;
    assert.ok(
      Math.abs(row.roundingWastePct - expectedWaste) <= 0.15,
      `${row.repo} roundingWastePct (${row.roundingWastePct}) matches billed/actual (${expectedWaste.toFixed(2)})`,
    );
    const expectedGhUsd = row.billedMinutes * 0.006;
    assert.ok(
      Math.abs(row.githubLinuxUsd - expectedGhUsd) <= 0.02,
      `${row.repo} githubLinuxUsd matches billedMinutes * $0.006`,
    );
    assert.ok(row.solvelangLinuxUsd <= row.githubLinuxUsd, `${row.repo} SolveLang <= GitHub list rate`);

    sumJobs += row.linuxJobs;
    sumRuns += row.runsScanned;
    sumActualSec += row.actualSeconds;
    sumBilledMin += row.billedMinutes;
  }

  assert.equal(data.totals.repoCount, data.repos.length);
  assert.equal(data.totals.linuxJobs, sumJobs);
  assert.equal(data.totals.runsScanned, sumRuns);
  assert.equal(data.totals.billedMinutes, sumBilledMin);
  assert.ok(Math.abs(data.totals.actualMinutes - sumActualSec / 60) <= 0.2);
});

test("rounding-tax-index route, page copy, and llms.txt stay wired and honest", () => {
  const routes = read("app/i18n/routes.ts");
  const llms = read("public/llms.txt");
  const page = read("app/(english)/rounding-tax-index/page.tsx");

  assert.match(routes, /segment: "rounding-tax-index", classification: "english-only-technical", sitemap: true/);
  assert.ok(llms.includes("https://www.solve-lang.com/rounding-tax-index/"), "llms.txt links rounding-tax-index");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/rounding-tax-index\/"/);
  assert.match(page, /SolveLang runners are Linux-only today/);
  assert.match(page, /GitHub does not charge for standard/);
  assert.match(page, /packages\/ci-check/);
});
