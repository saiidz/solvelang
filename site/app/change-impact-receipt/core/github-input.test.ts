import assert from "node:assert/strict";
import test from "node:test";
import { buildChangeImpactReceipt } from "./receipt";
import { sampleReceiptInput } from "./sample";
import {
  fetchReceiptInput,
  mapGitHubReceiptInput,
  parsePullRequestRef,
  type GitHubPullRequestJson,
  type ReceiptFetchImpl,
} from "./github-input";

// Live-read slice (Dec 27, 2026): the mapper is pure, the fetcher takes
// an injected implementation, and a failed leg must surface as a failed
// finding — never as verified-empty evidence.

const PR_JSON: GitHubPullRequestJson = {
  number: 42,
  title: "Add retry with backoff",
  html_url: "https://github.com/acme/widgets/pull/42",
  state: "open",
  draft: false,
  user: { login: "dev1" },
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T11:00:00Z",
  head: { sha: "abc123", ref: "retry-backoff" },
  base: { sha: "def456", ref: "main" },
  mergeable: true,
  mergeable_state: "clean",
  changed_files: 2,
  additions: 30,
  deletions: 4,
  commits: 3,
};

function fakeFetch(routes: Record<string, { status?: number; body: unknown }>): ReceiptFetchImpl {
  return async (url: string) => {
    for (const [needle, route] of Object.entries(routes)) {
      if (url.includes(needle)) {
        const status = route.status ?? 200;
        return { ok: status >= 200 && status < 300, status, json: async () => route.body };
      }
    }
    return { ok: false, status: 404, json: async () => ({ message: "Not Found" }) };
  };
}

const happyRoutes = {
  "/pulls/42/files": { body: [
    { filename: "src/retry.ts", status: "modified", additions: 25, deletions: 4 },
    { filename: "test/retry.test.ts", status: "added", additions: 5, deletions: 0 },
  ] },
  "/commits/abc123/check-runs": { body: { check_runs: [
    { name: "unit", status: "completed", conclusion: "success" },
    { name: "lint", status: "completed", conclusion: "success" },
  ] } },
  "/pulls/42/reviews": { body: [{ user: { login: "rev1" }, state: "APPROVED" }] },
  "/compare/": { body: { status: "ahead", ahead_by: 3, behind_by: 0 } },
  "/pulls/42": { body: PR_JSON },
};

test("parsePullRequestRef accepts PR URLs and owner/repo#n shorthand only", () => {
  assert.deepEqual(parsePullRequestRef("https://github.com/acme/widgets/pull/42"), { owner: "acme", repo: "widgets", number: 42 });
  assert.deepEqual(parsePullRequestRef("https://github.com/acme/widgets/pull/42/files?diff=split"), { owner: "acme", repo: "widgets", number: 42 });
  assert.deepEqual(parsePullRequestRef("acme/widgets#42"), { owner: "acme", repo: "widgets", number: 42 });
  assert.equal(parsePullRequestRef("just some text"), null);
  assert.equal(parsePullRequestRef("acme/widgets"), null);
  assert.equal(parsePullRequestRef("acme/widgets#"), null);
});

test("mapper carries REST fields into the receipt input without inventing any", () => {
  const input = mapGitHubReceiptInput({
    ref: { owner: "acme", repo: "widgets", number: 42 },
    pr: { ...PR_JSON, mergeable: null, user: null },
    files: [{ filename: "src/retry.ts", status: "modified", additions: 25, deletions: 4 }],
    checkRuns: null,
    reviews: null,
    compare: { status: "behind", ahead_by: 1, behind_by: 2 },
    failures: [{ route: "check-runs", error: "HTTP 500" }],
    readAt: "2026-12-27T00:00:00Z",
  });
  assert.equal(input.pr.owner, "acme");
  assert.equal(input.pr.repo, "widgets");
  assert.equal(input.pr.mergeable, null);
  assert.equal(input.pr.author, "unknown");
  assert.deepEqual(input.compare, { status: "behind", aheadBy: 1, behindBy: 2 });
  assert.equal(input.prGate.status, "not-run");
  assert.match(input.source, /unauthenticated public read/);
  assert.deepEqual(input.checkRuns, []);
});

test("live fetch happy path builds a receipt with verified green CI", async () => {
  const input = await fetchReceiptInput(
    { owner: "acme", repo: "widgets", number: 42 },
    { fetchImpl: fakeFetch(happyRoutes), now: () => "2026-12-27T00:00:00Z" },
  );
  assert.equal(input.pr.headSha, "abc123");
  assert.deepEqual(input.routeFailures, []);
  const receipt = buildChangeImpactReceipt(input);
  assert.ok(receipt.findings.some((f) => f.label === "verified" && /CI is green/.test(f.text)));
  // The one failed finding is the not-run PR Gate route, which the
  // builder records as failed rather than silently dropping.
  assert.equal(receipt.grading.failed, 1);
  assert.ok(receipt.findings.some((f) => f.label === "failed" && /PR Gate/.test(f.text)));
});

test("a failed check-runs leg is a failed finding, never verified no-CI evidence", async () => {
  const input = await fetchReceiptInput(
    { owner: "acme", repo: "widgets", number: 42 },
    {
      fetchImpl: fakeFetch({ ...happyRoutes, "/commits/abc123/check-runs": { status: 500, body: {} } }),
      now: () => "2026-12-27T00:00:00Z",
    },
  );
  assert.deepEqual(input.routeFailures?.map((f) => f.route), ["check-runs"]);
  const receipt = buildChangeImpactReceipt(input);
  assert.ok(receipt.findings.some((f) => f.label === "failed" && /check-runs/.test(f.text)));
  assert.ok(!receipt.findings.some((f) => f.label === "verified" && /No CI evidence/.test(f.text)));
  // check-runs failure + the always-present not-run PR Gate route.
  assert.equal(receipt.grading.failed, 2);
});

test("a failed PR leg rejects: no receipt is built from guessed identity", async () => {
  await assert.rejects(
    fetchReceiptInput({ owner: "acme", repo: "widgets", number: 42 }, { fetchImpl: fakeFetch({}) }),
    /HTTP 404/,
  );
});

test("a truncated files list is disclosed as a failed route", async () => {
  const input = await fetchReceiptInput(
    { owner: "acme", repo: "widgets", number: 42 },
    {
      fetchImpl: fakeFetch({
        ...happyRoutes,
        "/pulls/42/files": { body: [{ filename: "src/retry.ts", status: "modified", additions: 25, deletions: 4 }] },
      }),
      now: () => "2026-12-27T00:00:00Z",
    },
  );
  assert.ok(input.routeFailures?.some((f) => f.route === "files" && /partial/.test(f.error)));
  const receipt = buildChangeImpactReceipt(input);
  assert.ok(receipt.findings.some((f) => f.label === "failed" && /files/.test(f.text)));
});

test("builder suppresses the unverified compare finding when the compare route failed", () => {
  const receipt = buildChangeImpactReceipt({
    ...sampleReceiptInput,
    compare: null,
    routeFailures: [{ route: "compare", error: "HTTP 403 (rate limit)" }],
  });
  assert.ok(receipt.findings.some((f) => f.label === "failed" && /compare/.test(f.text)));
  assert.ok(!receipt.findings.some((f) => /Base drift was not checked/.test(f.text)));
});
