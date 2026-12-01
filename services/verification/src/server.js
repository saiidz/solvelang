// SolveLang Verification service — HTTP wiring.
//
// Routes:
//   GET  /health                  liveness + app-configured state
//   GET  /setup                   the App Manifest bootstrap page
//                                 (owner opens it once, in a browser
//                                 signed in to GitHub; the form posts
//                                 the manifest to GitHub, GitHub
//                                 redirects back with a code)
//   GET  /app-manifest-callback   exchanges the manifest code for the
//                                 created app's credentials and seals
//                                 them to the credentials file (0600)
//   GET  /install                 redirect to the app's install page
//   POST /webhooks/github         signed pull_request ingress: 202
//                                 (also merge_group checks_requested
//                                 for merge-queue honesty runs)
//                                 immediately, the run proceeds async;
//                                 also the `/solvelang verify` comment
//                                 command and the `/solvelang dismiss`
//                                 dismissal command (issue_comment
//                                 events)
//   POST /backtest                start a public-repo backtest job
//   GET  /backtest/<id>           poll a backtest job / report
//   GET  /audit/export?repo=o/r   admin-gated audit-log export (JSON
//                                 download; decision ids reconcile
//                                 1:1 with the governance log)
//   POST /audit/corrections       admin-gated false-label correction
//                                 intake for the public ledger
//   GET  /ledger/<owner>/<repo>   public false-label ledger page
//   GET  /analytics/<owner>/<repo>
//                                 admin-gated per-repo analytics
//
// The app itself is created by the manifest flow, so its permission
// set is exactly the manifest's — locked minimal at creation
// (teardown U4 / move M3). The published set:
//   checks: write, contents: read, pull_requests: write,
//   issues: write, metadata: read. Events: pull_request, and — for
//   apps created from the current manifest — issue_comment.
//   (pull_requests is write because GitHub gates an app token's PR
//   conversation comments on it — see src/manifest.js.)

import { randomBytes } from "node:crypto";
import { readFile, rename, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  createAppAuth,
  exchangeManifestCode,
  verifyWebhookSignature,
} from "./app-auth.js";
import {
  BACKTEST_DEFAULT_COUNT,
  BACKTEST_MAX_COUNT,
  createBacktestGrader,
  createBacktestJobs,
  createFileBacktestStore,
  createPublicGithubReader,
  createPublicTreeFetcher,
  isValidRepoSlug,
} from "./backtest.js";
import { createFileAuditStore } from "./audit-store.js";
import { buildAuditExport } from "./export.js";
import {
  deriveAnalytics,
  deriveFalseLabelLedger,
  renderAnalyticsPage,
  renderLedgerPage,
} from "./surface.js";
import { createSiemDeliverer } from "./siem.js";
import {
  createGitHubClient,
  CHECK_RUN_NAME,
  DISMISSALS_MARKER,
} from "./github.js";
import { buildManifest } from "./manifest.js";
import {
  parseDismissalCommands,
  parseIssueCommentTrigger,
} from "./trigger.js";
import { parseMergeGroupTrigger } from "./queue.js";
import {
  createChangedFilesReader,
  createCompareFilesReader,
  createGateCliRunner,
  createSmokeRunner,
  createTarballTreeFetcher,
  createVerificationRunner,
} from "./runner.js";
import {
  renderManifestCallbackFailurePage,
  renderManifestCallbackMissingCodePage,
  renderManifestCallbackSuccessPage,
  renderSetupAppCreatedPage,
  renderSetupCreatePage,
} from "./pages.js";

const serviceDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.VERIFICATION_REPO_ROOT
  ? path.resolve(process.env.VERIFICATION_REPO_ROOT)
  : path.resolve(serviceDir, "..", "..", "..");

const config = {
  port: Number(process.env.VERIFICATION_PORT || 8080),
  publicBase: (process.env.VERIFICATION_PUBLIC_BASE || "https://verify.solve-lang.com").replace(/\/$/, ""),
  credentialsPath:
    process.env.VERIFICATION_APP_CREDENTIALS || "/data/app.json",
  workRoot: process.env.VERIFICATION_WORK_ROOT || "/tmp/verification-runs",
  backtestDir: process.env.VERIFICATION_BACKTEST_DIR || "/data/backtests",
  mgovBase: (process.env.VERIFICATION_MGOV_BASE ||
    "https://2l346svz17.execute-api.us-east-2.amazonaws.com").replace(/\/$/, ""),
  mgovAdminToken: process.env.VERIFICATION_MGOV_ADMIN_TOKEN || "",
  adminToken: process.env.VERIFICATION_ADMIN_TOKEN || "",
  siemUrl: process.env.VERIFICATION_SIEM_WEBHOOK_URL || "",
  siemSecret: process.env.VERIFICATION_SIEM_WEBHOOK_SECRET || "",
  settleTimeoutMs: Number(process.env.VERIFICATION_CHECKS_SETTLE_TIMEOUT_MS || 180_000),
  settleRegistrationMs: Number(
    process.env.VERIFICATION_CHECKS_SETTLE_REGISTRATION_MS || 60_000
  ),
  smokeMaxTimeoutMs: Number(process.env.VERIFICATION_SMOKE_MAX_TIMEOUT_MS || 300_000),
};

const require = createRequire(import.meta.url);
const kit = {
  collector: require(path.join(
    repoRoot,
    "packages/pr-gate/dist/packages/pr-gate/src/github-receipt.js"
  )),
  policy: require(path.join(
    repoRoot,
    "packages/pr-gate/dist/packages/pr-gate/src/policy.js"
  )),
  receiptCore: require(path.join(serviceDir, "..", "dist-receipt", "receipt.cjs")),
};

// --- App credentials (created by the manifest flow) ---

let credentialsCache = null;
async function loadCredentials() {
  try {
    const info = await stat(config.credentialsPath);
    if (credentialsCache && credentialsCache.mtimeMs === info.mtimeMs) {
      return credentialsCache.value;
    }
    const value = JSON.parse(await readFile(config.credentialsPath, "utf8"));
    if (!value || !Number.isSafeInteger(value.id) || typeof value.pem !== "string") {
      return null;
    }
    credentialsCache = { mtimeMs: info.mtimeMs, value };
    return value;
  } catch {
    return null;
  }
}

async function sealCredentials(value) {
  const tmp = `${config.credentialsPath}.tmp-${process.pid}`;
  await writeFile(tmp, JSON.stringify(value, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  await rename(tmp, config.credentialsPath);
  credentialsCache = null;
}

// --- Manifest ---

// --- Audit client (governance decision log, via MGOV) ---

async function postAudit(body) {
  if (!config.mgovAdminToken) {
    console.error("verification_audit_unconfigured");
    return { ok: false };
  }
  try {
    const response = await fetch(`${config.mgovBase}/verification/audit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": config.mgovAdminToken,
        "user-agent": "solvelang-verification",
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      console.error("verification_audit_failed", `status=${response.status}`);
      return { ok: false };
    }
    const payload = await response.json().catch(() => null);
    return { ok: true, decision: payload?.decision ?? null };
  } catch {
    console.error("verification_audit_failed", "status=0");
    return { ok: false };
  }
}

// --- Audit store (service-local, dual-written with the MGOV post) ---

const auditStore = createFileAuditStore({
  dir: process.env.VERIFICATION_AUDIT_DIR || "/data/audit",
  makeId: () => `run_${randomBytes(8).toString("hex")}`,
});

export function getAuditStore() {
  return auditStore;
}

// --- SIEM delivery + admin gate (Slice 3, items 2/3/5) ---
//
// Every record the store takes is mirrored to the configured SIEM
// webhook (signed, retried — src/siem.js); the mirror is
// fire-and-forget so a sick receiver can never fail a run. The
// export / surface routes are gated by the admin token the deploy
// provisions into the service env (VERIFICATION_ADMIN_TOKEN).

const siem = createSiemDeliverer({
  url: config.siemUrl,
  secret: config.siemSecret,
  log: (event, detail) => console.error(event, detail),
});

function notifySiem(type, record) {
  siem
    .deliver({ type, at: new Date().toISOString(), record })
    .catch(() => {});
}

function isAdminRequest(req) {
  return (
    Boolean(config.adminToken) &&
    req.headers["x-admin-token"] === config.adminToken
  );
}

// --- Trust surfaces (Slice 3, items 3 + 5) ---
//
// The false-label ledger is public: it is the honesty instrument,
// and hiding it would defeat it. The analytics dashboard and the
// correction intake are admin-gated (the same token as the export).

function surfaceRepoFromPath(url, prefix) {
  const rest = url.pathname.slice(prefix.length);
  const parts = rest.split("/").filter(Boolean);
  if (parts.length !== 2) return null;
  return `${decodeURIComponent(parts[0])}/${decodeURIComponent(parts[1])}`;
}

async function handleLedgerPage(req, res, url) {
  const repo = surfaceRepoFromPath(url, "/ledger/");
  if (!repo) {
    json(res, 400, { error: "invalid_repository" });
    return;
  }
  const runs = await auditStore.listRuns({ repo });
  const events = await auditStore.listEvents({ repo });
  html(res, 200, renderLedgerPage(deriveFalseLabelLedger({ repo, runs, events })));
}

async function handleAnalyticsPage(req, res, url) {
  if (!isAdminRequest(req)) {
    json(res, 401, { error: "unauthorized" });
    return;
  }
  const repo = surfaceRepoFromPath(url, "/analytics/");
  if (!repo) {
    json(res, 400, { error: "invalid_repository" });
    return;
  }
  const runs = await auditStore.listRuns({ repo });
  const events = await auditStore.listEvents({ repo });
  html(res, 200, renderAnalyticsPage(deriveAnalytics({ repo, runs, events })));
}

async function handleCorrection(req, res) {
  if (!isAdminRequest(req)) {
    json(res, 401, { error: "unauthorized" });
    return;
  }
  let body;
  try {
    body = JSON.parse((await readBody(req, 16 * 1024)) || "{}");
  } catch {
    json(res, 400, { error: "invalid_json" });
    return;
  }
  const repo = typeof body.repo === "string" ? body.repo : "";
  const labels = new Set(["verified", "failed", "unverified"]);
  if (
    !/^[^/\s]+\/[^/\s]+$/.test(repo) ||
    typeof body.findingKey !== "string" ||
    body.findingKey === "" ||
    !labels.has(body.originalLabel) ||
    !labels.has(body.correctedLabel) ||
    typeof body.reason !== "string" ||
    body.reason.trim() === ""
  ) {
    json(res, 400, { error: "invalid_correction" });
    return;
  }
  const stored = await auditStore.appendEvent({
    kind: "correction",
    repo,
    pr: Number.isSafeInteger(body.pr) ? body.pr : null,
    findingKey: body.findingKey,
    originalLabel: body.originalLabel,
    correctedLabel: body.correctedLabel,
    reason: body.reason.trim(),
    actor: typeof body.actor === "string" ? body.actor : null,
  });
  notifySiem("verification.correction", stored);
  json(res, 201, { ok: true, id: stored.id });
}

async function handleAuditExport(req, res, url) {
  if (!isAdminRequest(req)) {
    json(res, 401, { error: "unauthorized" });
    return;
  }
  const repo = url.searchParams.get("repo") || "";
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo)) {
    json(res, 400, { error: "invalid_repository" });
    return;
  }
  const runs = await auditStore.listRuns({ repo });
  const events = await auditStore.listEvents({ repo });
  const payload = buildAuditExport({
    repo,
    runs,
    events,
    generatedAt: new Date().toISOString(),
  });
  res.writeHead(200, {
    "content-type": "application/json",
    "content-disposition": `attachment; filename="verification-audit-${repo.replace("/", "-")}.json"`,
  });
  res.end(JSON.stringify(payload, null, 2));
}

// --- Run assembly ---

const inFlight = new Set();

function assembleRunner(appAuth) {
  return createVerificationRunner({
    getToken: (installationId) => appAuth.getInstallationToken(installationId),
    createClient: (token) => createGitHubClient({ token }),
    collectReceiptInput: (options) => kit.collector.collectGithubReceiptInput(options),
    buildReceipt: (input) => kit.receiptCore.buildChangeImpactReceipt(input),
    renderReceiptMarkdown: (receipt) =>
      kit.receiptCore.renderChangeImpactReceiptMarkdown(receipt),
    runGate: createGateCliRunner({
      cliPath: path.join(
        repoRoot,
        "packages/pr-gate/dist/packages/pr-gate/src/cli.js"
      ),
    }),
    runSmoke: createSmokeRunner({ maxTimeoutMs: config.smokeMaxTimeoutMs }),
    fetchTree: createTarballTreeFetcher(),
    listChangedFiles: createChangedFilesReader(),
    listCompareFiles: createCompareFilesReader(),
    listRuns: (repo) => auditStore.listRuns({ repo }),
    matchGlob: kit.policy.matchGlob,
    postAudit,
    onAudit: async (record) => {
      const stored = await auditStore.appendRun(record);
      notifySiem("verification.run", stored);
      return stored;
    },
    listDismissals: (repo) =>
      auditStore.listEvents({ repo, kind: "dismissal" }),
    workRoot: config.workRoot,
    settleTimeoutMs: config.settleTimeoutMs,
    settleRegistrationMs: config.settleRegistrationMs,
    log: (event, detail) => console.error(event, detail),
  });
}

async function startRun(payload) {
  const credentials = await loadCredentials();
  if (!credentials) return;
  const appAuth = createAppAuth({
    appId: credentials.id,
    privateKeyPem: credentials.pem,
  });
  const runner = assembleRunner(appAuth);
  const repository = payload.repository || {};
  const pr = payload.pull_request || {};
  const run = runner
    .runVerification({
      installationId: payload.installation?.id ?? null,
      owner: repository.owner?.login,
      repo: repository.name,
      prNumber: pr.number,
      headSha: pr.head?.sha,
      baseSha: pr.base?.sha,
    })
    .then((record) => {
      console.error(
        "verification_run_complete",
        `${record.repo}#${record.pr} conclusion=${record.conclusion} mode=${record.mode} check=${record.checkRunId} audit=${record.auditOk}`
      );
    })
    .catch((err) => {
      console.error("verification_run_crashed", err?.name || "Error");
    })
    .finally(() => inFlight.delete(run));
  inFlight.add(run);
}

// --- `/solvelang verify` comment trigger ---
//
// The comment carries no SHAs, so resolve the PR's current head/base
// with an installation-token client, then hand startRun a payload in
// the pull_request shape it already understands. The fresh run posts
// a NEW check run on the head and updates the sticky receipt comment
// in place — the new evidence supersedes the old visibly.
async function startVerifyRun(trigger) {
  const credentials = await loadCredentials();
  if (!credentials) return;
  const appAuth = createAppAuth({
    appId: credentials.id,
    privateKeyPem: credentials.pem,
  });
  const token = await appAuth.getInstallationToken(trigger.installationId);
  const client = createGitHubClient({ token });
  const pr = await client.getPullRequest(trigger.owner, trigger.repo, trigger.prNumber);
  if (!pr?.head?.sha || !pr?.base?.sha) return;
  startRun({
    installation: { id: trigger.installationId },
    repository: { name: trigger.repo, owner: { login: trigger.owner } },
    pull_request: {
      number: trigger.prNumber,
      head: { sha: pr.head.sha },
      base: { sha: pr.base.sha },
    },
  });
}

// --- Dismissal commands (Slice 3, item 4) ---
//
// A `/solvelang dismiss <rule> [<path>]: <reason>` comment records
// reviewer dismissals in the audit store, then refreshes the PR's
// dismissal-ledger comment from the store so the full history —
// every dismissal with its reason — stays visible on the PR. The
// store append is the record; the comment is a view of it.
async function recordDismissals(commands) {
  const credentials = await loadCredentials();
  if (!credentials || commands.length === 0) return;
  const first = commands[0];
  for (const command of commands) {
    const storedEvent = await auditStore.appendEvent({
      kind: "dismissal",
      repo: `${command.owner}/${command.repo}`,
      pr: command.prNumber,
      findingKey: command.findingKey,
      rule: command.rule,
      path: command.path,
      reason: command.reason,
      actor: command.actor,
      commentId: command.commentId,
    });
    notifySiem("verification.dismissal", storedEvent);
  }
  if (!first.installationId) return;
  const appAuth = createAppAuth({
    appId: credentials.id,
    privateKeyPem: credentials.pem,
  });
  const token = await appAuth.getInstallationToken(first.installationId);
  const client = createGitHubClient({ token });
  const fullName = `${first.owner}/${first.repo}`;
  const events = await auditStore.listEvents({
    repo: fullName,
    kind: "dismissal",
  });
  const forPr = events.filter((event) => event.pr === first.prNumber);
  const lines = [
    DISMISSALS_MARKER,
    "## SolveLang Verification — dismissal history",
    "",
    "Reviewer dismissals recorded in the audit log. A dismissal never",
    "changes a finding's grade and never suppresses failed evidence;",
    "repeat dismissals of the same rule on the same path lower that",
    "finding's annotation level only.",
    "",
  ];
  for (const event of forPr) {
    lines.push(
      `- \`${event.findingKey}\` — ${event.reason ?? "no reason recorded"}` +
        (event.actor ? ` (by ${event.actor})` : "")
    );
  }
  await client.upsertDismissalsComment(
    first.owner,
    first.repo,
    first.prNumber,
    lines.join("\n")
  );
}

// --- Merge-queue runs (Slice 3, item 1) ---

async function startQueueRun(trigger) {
  const credentials = await loadCredentials();
  if (!credentials) return;
  const appAuth = createAppAuth({
    appId: credentials.id,
    privateKeyPem: credentials.pem,
  });
  const runner = assembleRunner(appAuth);
  const record = await runner.runQueueVerification({
    installationId: trigger.installationId,
    owner: trigger.owner,
    repo: trigger.repo,
    headSha: trigger.headSha,
    baseSha: trigger.baseSha,
    prNumbers: trigger.prNumbers,
  });
  console.error(
    "verification_queue_run_complete",
    `${record.repo} group=${trigger.prNumbers.join(",") || "none"} conclusion=${record.conclusion} check=${record.checkRunId} audit=${record.auditOk}`
  );
}

// --- Backtest (public, read-only) ---
//
// The site calls these routes cross-origin from the backtest page;
// CORS is allowlisted to the site's own origins. Jobs are started
// under a fixed-window per-IP limit (the unauthenticated upstream
// GitHub budget is shared) and completed reports are cached per repo
// for 24h on the data volume.

const BACKTEST_ALLOWED_ORIGINS = new Set([
  "https://www.solve-lang.com",
  "https://solve-lang.com",
]);
const BACKTEST_START_LIMIT = 3;
const BACKTEST_START_WINDOW_MS = 60 * 60_000;
const backtestStarts = new Map();

function backtestCorsHeaders(req) {
  const origin = req.headers.origin || "";
  if (!BACKTEST_ALLOWED_ORIGINS.has(origin)) return {};
  return { "access-control-allow-origin": origin, vary: "Origin" };
}

function backtestStartAllowed(ip) {
  const nowMs = Date.now();
  const entry = backtestStarts.get(ip);
  if (!entry || nowMs - entry.windowStart >= BACKTEST_START_WINDOW_MS) {
    backtestStarts.set(ip, { windowStart: nowMs, count: 1 });
    return true;
  }
  if (entry.count >= BACKTEST_START_LIMIT) return false;
  entry.count += 1;
  return true;
}

let backtestJobs = null;
function getBacktestJobs() {
  if (backtestJobs) return backtestJobs;
  const reader = createPublicGithubReader({});
  const grader = createBacktestGrader({
    reader,
    collectReceiptInput: (options) => kit.collector.collectGithubReceiptInput(options),
    buildReceipt: (input) => kit.receiptCore.buildChangeImpactReceipt(input),
    runGate: createGateCliRunner({
      cliPath: path.join(
        repoRoot,
        "packages/pr-gate/dist/packages/pr-gate/src/cli.js"
      ),
    }),
    fetchTree: createPublicTreeFetcher({}),
    workRoot: config.workRoot,
    matchGlob: kit.policy.matchGlob,
    ownCheckName: CHECK_RUN_NAME,
  });
  backtestJobs = createBacktestJobs({
    store: createFileBacktestStore({ dir: config.backtestDir }),
    reader,
    grader,
    makeId: () => `bt_${randomBytes(8).toString("hex")}`,
    log: (event, detail) => console.error(event, detail),
  });
  return backtestJobs;
}

async function handleBacktestStart(req, res) {
  const cors = backtestCorsHeaders(req);
  const ip = req.socket?.remoteAddress || "unknown";
  if (!backtestStartAllowed(ip)) {
    res.writeHead(429, { "content-type": "application/json", ...cors });
    res.end(JSON.stringify({ error: "rate_limited" }));
    return;
  }
  let body;
  try {
    body = JSON.parse((await readBody(req, 16 * 1024)) || "{}");
  } catch {
    res.writeHead(400, { "content-type": "application/json", ...cors });
    res.end(JSON.stringify({ error: "invalid_json" }));
    return;
  }
  const owner = typeof body.owner === "string" ? body.owner.trim() : "";
  const repo = typeof body.repo === "string" ? body.repo.trim() : "";
  if (!isValidRepoSlug(owner, repo)) {
    res.writeHead(400, { "content-type": "application/json", ...cors });
    res.end(JSON.stringify({ error: "invalid_repository" }));
    return;
  }
  const requested = Number(body.count);
  const count =
    Number.isInteger(requested) && requested >= 1
      ? Math.min(requested, BACKTEST_MAX_COUNT)
      : BACKTEST_DEFAULT_COUNT;
  const started = await getBacktestJobs().start({ owner, repo, count });
  res.writeHead(started.cached ? 200 : 202, {
    "content-type": "application/json",
    ...cors,
  });
  res.end(JSON.stringify(started));
}

async function handleBacktestGet(req, res, id) {
  const cors = backtestCorsHeaders(req);
  const job = await getBacktestJobs().get(id);
  if (!job) {
    res.writeHead(404, { "content-type": "application/json", ...cors });
    res.end(JSON.stringify({ error: "not_found" }));
    return;
  }
  res.writeHead(200, { "content-type": "application/json", ...cors });
  res.end(JSON.stringify(job));
}

// --- HTTP ---

function json(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, { "content-type": "application/json" });
  res.end(body);
}

function html(res, statusCode, body) {
  res.writeHead(statusCode, { "content-type": "text/html; charset=utf-8" });
  res.end(body);
}

function readBody(req, limitBytes = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error("body_too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const setupState = randomBytes(16).toString("hex");

async function handleSetup(res) {
  const credentials = await loadCredentials();
  if (credentials) {
    html(res, 200, renderSetupAppCreatedPage(credentials));
    return;
  }
  const manifest = JSON.stringify(buildManifest(config.publicBase));
  html(res, 200, renderSetupCreatePage({ state: setupState, manifest }));
}

async function handleManifestCallback(req, res, url) {
  const code = url.searchParams.get("code");
  if (!code) {
    html(res, 400, renderManifestCallbackMissingCodePage());
    return;
  }
  try {
    const credentials = await exchangeManifestCode(code);
    await sealCredentials(credentials);
    html(res, 200, renderManifestCallbackSuccessPage(credentials));
  } catch (err) {
    console.error("manifest_callback_failed", err?.name || "Error");
    html(res, 502, renderManifestCallbackFailurePage());
  }
}

async function handleWebhook(req, res) {
  const credentials = await loadCredentials();
  if (!credentials) {
    json(res, 503, { error: "app_not_configured" });
    return;
  }
  const rawBody = await readBody(req);
  const signature = req.headers["x-hub-signature-256"] || "";
  if (!verifyWebhookSignature(credentials.webhookSecret, rawBody, signature)) {
    json(res, 401, { error: "invalid_signature" });
    return;
  }
  let payload;
  try {
    payload = JSON.parse(rawBody || "{}");
  } catch {
    json(res, 400, { error: "invalid_json" });
    return;
  }
  const eventName = req.headers["x-github-event"] || "";
  const action = payload.action || "";
  if (eventName === "issue_comment" && action === "created") {
    const trigger = parseIssueCommentTrigger(payload);
    if (trigger && trigger.installationId) {
      json(res, 202, { accepted: true });
      startVerifyRun(trigger).catch((err) => {
        console.error("verify_trigger_failed", err?.name || "Error");
      });
      return;
    }
    const dismissals = parseDismissalCommands(payload);
    if (dismissals.length > 0) {
      json(res, 202, { accepted: true });
      recordDismissals(dismissals).catch((err) => {
        console.error("dismissal_record_failed", err?.name || "Error");
      });
      return;
    }
    json(res, 200, { ok: true, skipped: `issue_comment:${action}` });
    return;
  }
  if (eventName === "merge_group" && action === "checks_requested") {
    const trigger = parseMergeGroupTrigger(payload);
    if (trigger && trigger.installationId) {
      json(res, 202, { accepted: true });
      startQueueRun(trigger).catch((err) => {
        console.error("queue_trigger_failed", err?.name || "Error");
      });
      return;
    }
    json(res, 200, { ok: true, skipped: `merge_group:${action}` });
    return;
  }
  if (
    eventName === "pull_request" &&
    ["opened", "reopened", "synchronize"].includes(action) &&
    payload.pull_request?.head?.sha &&
    payload.repository?.name &&
    payload.repository?.owner?.login
  ) {
    json(res, 202, { accepted: true });
    startRun(payload);
    return;
  }
  json(res, 200, { ok: true, skipped: `${eventName}:${action}` });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", config.publicBase);
    if (req.method === "GET" && url.pathname === "/health") {
      const credentials = await loadCredentials();
      json(res, 200, {
        status: "ok",
        service: "solvelang-verification",
        appConfigured: Boolean(credentials),
        appSlug: credentials?.slug ?? null,
        inFlight: inFlight.size,
      });
      return;
    }
    if (req.method === "GET" && url.pathname === "/setup") {
      await handleSetup(res);
      return;
    }
    if (req.method === "GET" && url.pathname === "/app-manifest-callback") {
      await handleManifestCallback(req, res, url);
      return;
    }
    if (req.method === "GET" && url.pathname === "/install") {
      const credentials = await loadCredentials();
      if (!credentials) {
        json(res, 503, { error: "app_not_configured" });
        return;
      }
      res.writeHead(302, {
        location: `https://github.com/apps/${credentials.slug}/installations/new`,
      });
      res.end();
      return;
    }
    if (req.method === "GET" && url.pathname === "/audit/export") {
      await handleAuditExport(req, res, url);
      return;
    }
    if (req.method === "POST" && url.pathname === "/audit/corrections") {
      await handleCorrection(req, res);
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/ledger/")) {
      await handleLedgerPage(req, res, url);
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/analytics/")) {
      await handleAnalyticsPage(req, res, url);
      return;
    }
    if (req.method === "POST" && url.pathname === "/webhooks/github") {
      await handleWebhook(req, res);
      return;
    }
    if (req.method === "OPTIONS" && url.pathname.startsWith("/backtest")) {
      res.writeHead(204, {
        ...backtestCorsHeaders(req),
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
      });
      res.end();
      return;
    }
    if (req.method === "POST" && url.pathname === "/backtest") {
      await handleBacktestStart(req, res);
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/backtest/")) {
      await handleBacktestGet(req, res, url.pathname.slice("/backtest/".length));
      return;
    }
    json(res, 404, { error: "not_found" });
  } catch (err) {
    console.error("verification_http_error", err?.name || "Error");
    if (!res.headersSent) json(res, 500, { error: "internal_error" });
  }
});

if (process.env.VERIFICATION_NO_LISTEN !== "1") {
  server.listen(config.port, () => {
    console.error(`solvelang-verification listening on ${config.port}`);
  });
}

export { server };
