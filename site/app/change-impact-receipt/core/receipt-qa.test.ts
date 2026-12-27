import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { buildChangeImpactReceipt, renderChangeImpactReceiptMarkdown } from "./receipt";
import { sampleReceiptInput } from "./sample";

// QA pins for the Change Impact Receipts page (stacked on the builder PR).
// Follows the repo convention of resolving sources from the site root
// (process.cwd() under the npm test scripts), as in app/check/core tests.
const pageSource = () => readFileSync(resolve(process.cwd(), "app/(english)/change-impact-receipt/page.tsx"), "utf8");
const appSource = () => readFileSync(resolve(process.cwd(), "app/change-impact-receipt/ChangeImpactReceiptApp.tsx"), "utf8");

test("page is a pure addition with canonical metadata and no pricing or checkout wiring", () => {
  const page = pageSource();
  assert.match(page, /change-impact-receipt\//);
  assert.doesNotMatch(page.toLowerCase(), /price|\$|checkout|stripe/);
});

test("app wires the builder and the sample, and claims stay within the evidence rules", () => {
  const app = appSource();
  assert.match(app, /buildChangeImpactReceipt/);
  assert.match(app, /sampleReceiptInput/);
  assert.match(app, /no finding is given a risk score/i);
  // The app itself never calls fetch directly; the live read lives in
  // the core fetcher (pinned below) so the boundary stays testable.
  assert.match(app, /fetchReceiptInput/);
  assert.doesNotMatch(app, /fetch\(|XMLHttpRequest/);
});

test("live read fetches only the public GitHub REST API and records route failures", () => {
  const fetcher = readFileSync(resolve(process.cwd(), "app/change-impact-receipt/core/github-input.ts"), "utf8");
  assert.match(fetcher, /api\.github\.com/);
  assert.match(fetcher, /routeFailures/);
  assert.match(fetcher, /unauthenticated public read/);
  const page = pageSource();
  assert.match(page, /Read a public pull request live/);
});

test("sample renders the same grading shape as the Nov 22 sprint receipts", () => {
  const markdown = renderChangeImpactReceiptMarkdown(buildChangeImpactReceipt(sampleReceiptInput));
  assert.match(markdown, /Confirmed \(verified\) findings/);
  assert.match(markdown, /Failed routes \/ unusable evidence/);
  assert.match(markdown, /Recorded as unverified \(not guessed\)/);
  assert.match(markdown, /espanso\/espanso — PR #2511/);
});

// --- Runtime smoke evidence (Verification Slice 4, opt-in) --------
// The builder grades smoke evidence with the same honesty rules as
// every other route: a broken startup is a failed finding, a clean
// startup with an observed assertion is verified for exactly that,
// and a clean startup without an assertion stays unverified.

const smokeEvidence = (overrides = {}) => ({
  command: "npm run smoke",
  exitCode: 0,
  timedOut: false,
  durationMs: 2_500,
  assertion: null,
  provenance: "fixture smoke provenance",
  ...overrides,
});

const runtimeFinding = (receipt: ReturnType<typeof buildChangeImpactReceipt>) =>
  receipt.findings.find((finding) => finding.text.includes("Runtime"));

test("smoke: absent evidence keeps the read-only runtime finding", () => {
  const receipt = buildChangeImpactReceipt(sampleReceiptInput);
  const finding = runtimeFinding(receipt);
  assert.equal(finding?.label, "unverified");
  assert.match(finding?.text ?? "", /was not executed for this receipt/);
  assert.ok(!receipt.toolRoute.some((line) => line.includes("Runtime smoke")));
});

test("smoke: a non-zero exit is a failed finding (startup-breaking is verified evidence)", () => {
  const base = buildChangeImpactReceipt(sampleReceiptInput);
  const receipt = buildChangeImpactReceipt({
    ...sampleReceiptInput,
    runtimeSmoke: smokeEvidence({ exitCode: 3 }),
  });
  const finding = runtimeFinding(receipt);
  assert.equal(finding?.label, "failed");
  assert.match(finding?.text ?? "", /Runtime smoke failed: .* exited with code 3/);
  assert.equal(receipt.grading.failed, base.grading.failed + 1);
  assert.equal(receipt.grading.unverified, base.grading.unverified - 1);
  assert.ok(receipt.toolRoute.some((line) => line.includes("Runtime smoke (opt-in, billed as verification usage)")));
});

test("smoke: a timeout and a cannot-start are failed findings", () => {
  for (const evidence of [
    smokeEvidence({ exitCode: null, timedOut: true, durationMs: 120_000 }),
    smokeEvidence({ exitCode: null }),
  ]) {
    const receipt = buildChangeImpactReceipt({ ...sampleReceiptInput, runtimeSmoke: evidence });
    const finding = runtimeFinding(receipt);
    assert.equal(finding?.label, "failed");
    assert.match(finding?.text ?? "", /Runtime smoke did not complete/);
  }
});

test("smoke: exit 0 with the assertion observed is verified for startup plus that assertion", () => {
  const receipt = buildChangeImpactReceipt({
    ...sampleReceiptInput,
    runtimeSmoke: smokeEvidence({ assertion: { marker: "ready", observed: true } }),
  });
  const finding = runtimeFinding(receipt);
  assert.equal(finding?.label, "verified");
  assert.match(finding?.text ?? "", /Runtime smoke passed with its assertion/);
});

test("smoke: exit 0 with the assertion missing is a failed finding", () => {
  const receipt = buildChangeImpactReceipt({
    ...sampleReceiptInput,
    runtimeSmoke: smokeEvidence({ assertion: { marker: "ready", observed: false } }),
  });
  const finding = runtimeFinding(receipt);
  assert.equal(finding?.label, "failed");
  assert.match(finding?.text ?? "", /Runtime smoke assertion failed/);
});

test("smoke: exit 0 with no assertion stays unverified — startup is not behaviour", () => {
  const base = buildChangeImpactReceipt(sampleReceiptInput);
  const receipt = buildChangeImpactReceipt({
    ...sampleReceiptInput,
    runtimeSmoke: smokeEvidence(),
  });
  const finding = runtimeFinding(receipt);
  assert.equal(finding?.label, "unverified");
  assert.match(finding?.text ?? "", /Runtime smoke ran: .* starts under its own smoke command/);
  assert.equal(receipt.grading.unverified, base.grading.unverified);
  assert.equal(receipt.grading.verified, base.grading.verified);
});
