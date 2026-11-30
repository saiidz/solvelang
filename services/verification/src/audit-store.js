// Audit store — the verification service's own append-only record
// of every run and reviewer event (Slice 3, Leg 1).
//
// Dual-written with the MGOV governance post (runner.js postAudit):
// the MGOV decision object/id returned by that post is stored on each
// run record, and that id is the 1:1 reconciliation key against the
// governance decision log. This store is the service-local copy the
// later legs read back (dismissal events, receipt history) without a
// governance round-trip.
//
// Storage is JSONL: one JSON object per line, append-only. Appends
// are serialized in-process through a promise chain so concurrent
// runs cannot interleave a line. Reads tolerate a missing dir/file
// (nothing stored yet) and skip malformed lines rather than failing
// the whole read — a torn last line must not lose the history.

import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

let fallbackCounter = 0;
function fallbackId() {
  fallbackCounter += 1;
  return `id_${Date.now().toString(36)}_${fallbackCounter}`;
}

async function readJsonLines(file) {
  let text;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return [];
  }
  const records = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") records.push(parsed);
    } catch {
      // Malformed line — skipped, never fatal.
    }
  }
  return records;
}

export function createFileAuditStore({ dir, makeId = fallbackId } = {}) {
  const runsPath = path.join(dir, "runs.jsonl");
  const eventsPath = path.join(dir, "events.jsonl");
  let chain = Promise.resolve();

  function enqueue(task) {
    const run = chain.then(task, task);
    chain = run.catch(() => {});
    return run;
  }

  async function append(file, record) {
    const stored = {
      ...record,
      id: makeId(),
      storedAt: new Date().toISOString(),
    };
    await enqueue(async () => {
      await mkdir(dir, { recursive: true });
      await appendFile(file, JSON.stringify(stored) + "\n", "utf8");
    });
    return stored;
  }

  return {
    async appendRun(record) {
      return append(runsPath, record);
    },
    async appendEvent(event) {
      return append(eventsPath, event);
    },
    async listRuns({ repo } = {}) {
      const runs = await readJsonLines(runsPath);
      return repo ? runs.filter((run) => run.repo === repo) : runs;
    },
    async listEvents({ repo, kind } = {}) {
      let events = await readJsonLines(eventsPath);
      if (repo) events = events.filter((event) => event.repo === repo);
      if (kind) events = events.filter((event) => event.kind === kind);
      return events;
    },
  };
}

export function createMemoryAuditStore({ makeId = fallbackId } = {}) {
  const runs = [];
  const events = [];

  function stamp(record) {
    return { ...record, id: makeId(), storedAt: new Date().toISOString() };
  }

  return {
    async appendRun(record) {
      const stored = stamp(record);
      runs.push(stored);
      return stored;
    },
    async appendEvent(event) {
      const stored = stamp(event);
      events.push(stored);
      return stored;
    },
    async listRuns({ repo } = {}) {
      return repo ? runs.filter((run) => run.repo === repo) : [...runs];
    },
    async listEvents({ repo, kind } = {}) {
      let out = events;
      if (repo) out = out.filter((event) => event.repo === repo);
      if (kind) out = out.filter((event) => event.kind === kind);
      return [...out];
    },
  };
}
