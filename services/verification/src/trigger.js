// Re-review trigger — the `/solvelang verify` PR comment command,
// plus the Slice 3 dismissal command (`/solvelang dismiss …`).
//
// Pure parsing only; the webhook wiring lives in server.js. A comment
// triggers a fresh verification run on the PR's current head when:
//   - the webhook event is issue_comment with action "created"
//     (edits do not re-trigger — a command is an act, not a state);
//   - the issue is a pull request (issue.pull_request present);
//   - some line of the comment body, trimmed, is exactly the command
//     (case-insensitive) — a quoted or discussed command inside a
//     longer sentence does not fire it.
//
// GitHub delivers issue_comment events only when the app subscribes
// to them; the manifest (src/manifest.js) declares the subscription
// for future app creations. The live app created in Slice 1
// subscribes to pull_request only — enabling the issue_comment event
// on it is an app-settings step for the owner (README, "Slice 2").
//
// Dismissal command (Slice 3, dismissal learning): a comment line of
// the form
//   /solvelang dismiss <rule> [<path>]: <reason>
// records a reviewer dismissal of a finding in the audit log. The
// rule is the finding's stable rule slug (src/findings.js); the path
// is optional and names the finding's single attributed file when it
// has one. The reason is required — a dismissal without a stated
// reason is not a command and is ignored. A dismissal never changes
// a finding's grade; it is recorded, shown in the receipt history,
// and feeds the per-repo noise tuning (repeat dismissals of the same
// rule on the same path lower that finding's annotation level only).

import { findingKey } from "./findings.js";

export const VERIFY_COMMAND = "/solvelang verify";

export function isVerifyCommand(body) {
  if (typeof body !== "string") return false;
  return body
    .split(/\r?\n/)
    .some((line) => line.trim().toLowerCase() === VERIFY_COMMAND);
}

export function parseIssueCommentTrigger(payload) {
  if (!payload || payload.action !== "created") return null;
  const issue = payload.issue;
  const comment = payload.comment;
  if (!issue || !issue.pull_request) return null;
  if (!comment || !isVerifyCommand(comment.body)) return null;
  const repository = payload.repository;
  if (!repository?.name || !repository?.owner?.login) return null;
  if (!Number.isSafeInteger(issue.number)) return null;
  return {
    owner: repository.owner.login,
    repo: repository.name,
    prNumber: issue.number,
    installationId: payload.installation?.id ?? null,
    commentId: comment.id ?? null,
  };
}

// One dismissal line: the command, a rule slug, an optional path
// token, a colon, and a non-empty reason. Rule and path are single
// whitespace-free tokens (rule slugs are [a-z0-9-]; file paths carry
// no spaces in practice).
const DISMISS_LINE =
  /^\/solvelang\s+dismiss\s+(\S+)(?:\s+(\S+))?\s*:\s*(.+)$/i;

export function parseDismissalLines(body) {
  if (typeof body !== "string") return [];
  const out = [];
  for (const rawLine of body.split(/\r?\n/)) {
    const match = DISMISS_LINE.exec(rawLine.trim());
    if (!match) continue;
    const rule = match[1].toLowerCase();
    const findingPath = match[2] ?? null;
    const reason = match[3].trim();
    if (!rule || !reason) continue;
    out.push({
      rule,
      path: findingPath,
      reason,
      findingKey: findingKey({ rule, path: findingPath }),
    });
  }
  return out;
}

export function parseDismissalCommands(payload) {
  if (!payload || payload.action !== "created") return [];
  const issue = payload.issue;
  const comment = payload.comment;
  if (!issue || !issue.pull_request) return [];
  if (!comment) return [];
  const repository = payload.repository;
  if (!repository?.name || !repository?.owner?.login) return [];
  if (!Number.isSafeInteger(issue.number)) return [];
  const parsed = parseDismissalLines(comment.body);
  return parsed.map((dismissal) => ({
    owner: repository.owner.login,
    repo: repository.name,
    prNumber: issue.number,
    installationId: payload.installation?.id ?? null,
    commentId: comment.id ?? null,
    actor: comment.user?.login ?? null,
    ...dismissal,
  }));
}
