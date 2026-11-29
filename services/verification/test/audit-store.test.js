// QA pins for the audit store (Slice 3, Leg 1): file store
// round-trip in a tmp dir (append/list/filter/insertion order),
// the memory store, and malformed-line tolerance.
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { createFileAuditStore, createMemoryAuditStore } from "../src/audit-store.js";

let counter = 0;
const makeId = () => `id_${++counter}`;

test("file store: append/list round-trip keeps insertion order and stamps id + storedAt", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "audit-store-"));
  const store = createFileAuditStore({ dir, makeId });
  const first = await store.appendRun({ repo: "octo/demo", pr: 1, conclusion: "success" });
  const second = await store.appendRun({ repo: "octo/other", pr: 2, conclusion: "error" });
  await store.appendRun({ repo: "octo/demo", pr: 3, conclusion: "success" });
  assert.ok(first.id);
  assert.ok(first.storedAt && !Number.isNaN(Date.parse(first.storedAt)));
  assert.notEqual(first.id, second.id);

  const all = await store.listRuns();
  assert.deepEqual(all.map((run) => run.pr), [1, 2, 3]);
  const filtered = await store.listRuns({ repo: "octo/demo" });
  assert.deepEqual(filtered.map((run) => run.pr), [1, 3]);
  assert.deepEqual(await store.listRuns({ repo: "octo/none" }), []);

  const raw = await readFile(path.join(dir, "runs.jsonl"), "utf8");
  assert.equal(raw.trim().split("\n").length, 3);
});

test("file store: events filter by repo and kind", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "audit-store-"));
  const store = createFileAuditStore({ dir, makeId });
  await store.appendEvent({ kind: "dismissal", repo: "octo/demo", pr: 1 });
  await store.appendEvent({ kind: "note", repo: "octo/demo", pr: 1 });
  await store.appendEvent({ kind: "dismissal", repo: "octo/other", pr: 9 });
  assert.equal((await store.listEvents()).length, 3);
  assert.equal((await store.listEvents({ repo: "octo/demo" })).length, 2);
  const dismissals = await store.listEvents({ repo: "octo/demo", kind: "dismissal" });
  assert.equal(dismissals.length, 1);
  assert.equal(dismissals[0].pr, 1);
});

test("file store: missing dir/file reads as empty; malformed lines are skipped", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "audit-store-"));
  const store = createFileAuditStore({ dir: path.join(dir, "nope"), makeId });
  assert.deepEqual(await store.listRuns(), []);
  assert.deepEqual(await store.listEvents(), []);

  const store2 = createFileAuditStore({ dir, makeId });
  await store2.appendRun({ repo: "octo/demo", pr: 1 });
  const runsFile = path.join(dir, "runs.jsonl");
  const good = await readFile(runsFile, "utf8");
  await writeFile(runsFile, "not json at all\n" + good + '{"torn":', "utf8");
  const runs = await store2.listRuns();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].pr, 1);
});

test("file store: concurrent appends never interleave a line", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "audit-store-"));
  const store = createFileAuditStore({ dir, makeId });
  await Promise.all(
    Array.from({ length: 20 }, (_, i) => store.appendRun({ repo: "octo/demo", pr: i }))
  );
  const runs = await store.listRuns();
  assert.equal(runs.length, 20);
  assert.deepEqual(
    runs.map((run) => run.pr).sort((a, b) => a - b),
    Array.from({ length: 20 }, (_, i) => i)
  );
});

test("memory store: same contract without the filesystem", async () => {
  const store = createMemoryAuditStore({ makeId });
  const stored = await store.appendRun({ repo: "octo/demo", pr: 5 });
  assert.ok(stored.id && stored.storedAt);
  await store.appendEvent({ kind: "dismissal", repo: "octo/demo", pr: 5 });
  assert.equal((await store.listRuns({ repo: "octo/demo" })).length, 1);
  assert.equal((await store.listRuns({ repo: "octo/other" })).length, 0);
  assert.equal((await store.listEvents({ kind: "dismissal" })).length, 1);
  assert.equal((await store.listEvents({ kind: "other" })).length, 0);
});
