import { timingSafeEqual } from "node:crypto";
import { ApiAccessError } from "./service.js";
import { isAllowedStudioOrigin, parseStudioAcceptanceOrigin } from "./studio-acceptance-origin.js";
import { unverifiedPublicStatus } from "./public-status.js";
import { runEventFromBody } from "./run-telemetry.js";
import { agUiBoardErrorEvents, agUiBoardEvents, agUiRunIds, encodeAgUiSse } from "./ag-ui.js";
import { parseAttributionCookie } from "./attribution.js";

// A sign-in form submitted faster than this is a bot, not a person.
const BOT_TIMING_MIN_MS = 1_200;

function secureEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function bodyText(event) {
  if (!event?.body) return "";
  return event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
}

function parseJson(event) {
  const text = bodyText(event);
  return text ? JSON.parse(text) : {};
}

function header(event, name) {
  return event?.headers?.[name.toLowerCase()] ?? event?.headers?.[name];
}

function cookieHeader(event) {
  const direct = header(event, "cookie");
  if (typeof direct === "string" && direct) return direct;
  if (!Array.isArray(event?.cookies)) return undefined;
  const cookies = event.cookies.filter((cookie) => typeof cookie === "string" && cookie);
  return cookies.length > 0 ? cookies.join("; ") : undefined;
}

function isSubscriptionWebhook(event) {
  const method = event?.requestContext?.http?.method ?? "GET";
  const path = (event?.rawPath ?? "/").replace(/\/$/, "") || "/";
  return method === "POST" && path.endsWith("/stripe/subscriptions/webhook");
}

function logSubscriptionWebhookFailure(logger, code) {
  logger.error({ type: "subscription_webhook_error", code });
}

export function createApiAccessHandler({
  service,
  enabled = false,
  adminSecret,
  siteOrigin,
  studioAcceptanceOrigin,
  customerAccountsEnabled = false,
  customerTotpEnabled = false,
  customerAuth,
  customerAccount,
  subscriptionBillingEnabled = false,
  subscriptionCheckout,
  elementsCheckout,
  mergeGovernanceCheckout,
  teamContextCheckout,
  teamContextBilling,
  teamContextSyncSecret,
  mergeGovernanceConnect = null,
  liveCenter,
  agUiPilotEnabled = false,
  githubBindings = null,
  platformConnections = null,
  subscriptionPortal,
  subscriptionLifecycle,
  stripeGateway,
  verificationPilotCheckout = null,
  verificationPilot = null,
  repoFixAuditCheckout = null,
  repoFixAudit = null,
  botProtection = null,
  githubApp = null,
  productConnectLink = null,
  publicStatusReader = async () => unverifiedPublicStatus(),
  runTelemetry = null,
  agentTalkback = null,
  ciBillCheck = null,
  repoSecurityScan = null,
  statusProbes = {},
  logger = console,
}) {
  if (!service) throw new Error("API access service is required.");
  if (typeof adminSecret !== "string" || adminSecret.length < 32) throw new Error("API access admin secret is required.");
  if (typeof siteOrigin !== "string" || !siteOrigin) throw new Error("Site origin is required.");
  studioAcceptanceOrigin = parseStudioAcceptanceOrigin(studioAcceptanceOrigin, siteOrigin);
  if (customerTotpEnabled && !customerAccountsEnabled) {
    throw new Error("Authenticator 2FA cannot be enabled when customer accounts are disabled.");
  }
  if (customerAccountsEnabled && (!customerAuth || !customerAccount)) {
    throw new Error("Customer account services are required when customer accounts are enabled.");
  }
  if (subscriptionBillingEnabled && (!subscriptionCheckout || !subscriptionLifecycle || !stripeGateway)) {
    throw new Error("Stripe subscription services are required when billing is enabled.");
  }

  function response(statusCode, body, extraHeaders = {}, cookies = []) {
    return {
      statusCode,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "access-control-allow-origin": siteOrigin,
        "access-control-allow-credentials": "true",
        "access-control-allow-methods": "GET,POST,OPTIONS",
        "access-control-allow-headers": "accept,authorization,content-type,idempotency-key,x-solvelang-admin-secret,x-solvelang-csrf,stripe-signature",
        "cache-control": "no-store",
        "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        vary: "Origin",
        ...extraHeaders,
      },
      ...(cookies.length > 0 ? { cookies } : {}),
      body: JSON.stringify(body),
    };
  }

  // Browser flows (GitHub OAuth) answer with a redirect, not JSON. The
  // body stays the standard empty JSON object; browsers follow Location.
  function redirect(location, cookies = []) {
    return response(302, {}, { location }, cookies);
  }

  // Event-stream responses (the AG-UI pilot) carry the same security
  // and CORS headers as response(), with the SSE content type and the
  // body already encoded — no JSON wrapping. Note the transport
  // reality: this Lambda proxy shape returns the encoded stream as
  // one buffered body through API Gateway; the events are complete
  // and in order, but nothing here flushes incrementally.
  function streamResponse(body) {
    const { headers } = response(200, {});
    return {
      statusCode: 200,
      headers: { ...headers, "content-type": "text/event-stream; charset=utf-8" },
      body,
    };
  }

  function requireAdmin(event) {
    const presented = header(event, "x-solvelang-admin-secret");
    if (!secureEqual(presented, adminSecret)) throw new ApiAccessError(403, "admin_denied", "Administrative access was denied.");
  }

  async function customerSession(event, mutation = false) {
    if (!customerAccountsEnabled) throw new ApiAccessError(503, "customer_accounts_disabled", "Customer API accounts are not enabled.");
    const session = await customerAuth.authenticate(cookieHeader(event));
    if (mutation) customerAuth.assertCsrf(session, header(event, "x-solvelang-csrf"));
    return session;
  }

  // Bot gate for the public, session-establishing routes (magic-link and
  // password sign-in) and, with its own expected action, the customer
  // Verification Pilot checkout (which checks the session first). The honeypot and timing checks always apply;
  // Turnstile applies when a verifier is configured (botProtection). A
  // failed check must be indistinguishable from success to the caller: no
  // email is sent, no record is created, and the response stays neutral —
  // the same verify-before-send rule the auth throttles already follow.
  async function botCheckPasses(event, body, expectedAction = "signin") {
    if (typeof body?.website === "string" && body.website.trim() !== "") return false;
    if (typeof body?.formElapsedMs === "number" && body.formElapsedMs < BOT_TIMING_MIN_MS) return false;
    if (!botProtection) return true;
    return botProtection.verify({
      token: body?.turnstileToken,
      remoteIp: event?.requestContext?.http?.sourceIp,
      expectedAction,
    });
  }

  // Session-establishing routes set the SameSite=None session cookie, so a
  // cross-origin form POST could otherwise sign a victim into someone else's
  // account (login CSRF). Browsers always send Origin on such POSTs; clients
  // that omit it (non-browser tooling) are unaffected. This is the exact
  // allowlist the magic-link flow has always used.
  function assertAllowedOrigin(event) {
    const origin = header(event, "origin");
    if (origin !== undefined && !isAllowedStudioOrigin(origin, siteOrigin, studioAcceptanceOrigin)) {
      throw new ApiAccessError(403, "invalid_origin", "Request origin is not allowed.");
    }
    return origin;
  }

  // Auth results carry `cookies` (every Set-Cookie variant to emit);
  // the singular `cookie` (the Domain variant alone) remains on older
  // result shapes, and logout returns its clear pair directly.
  // Normalize any of them to the array the response builder expects.
  function resultCookies(result) {
    if (Array.isArray(result)) return result;
    if (typeof result === "string") return [result];
    if (Array.isArray(result?.cookies)) return result.cookies;
    return result?.cookie ? [result.cookie] : [];
  }

  function authResponse(verified) {
    if (verified?.mfaRequired) {
      return response(200, {
        mfaRequired: true,
        challengeToken: verified.challengeToken,
        expiresInSeconds: verified.expiresInSeconds,
      });
    }
    return response(200, {
      accountId: verified.accountId,
      email: verified.email,
      csrfToken: verified.csrfToken,
      mfaRequired: false,
    }, {}, resultCookies(verified));
  }

  async function statusProbeResponse(probe) {
    if (typeof probe !== "function") return response(503, { status: "unavailable", service: "solvelang-api-access" });
    try {
      const outcome = await Promise.race([
        probe(),
        new Promise((_, reject) => { setTimeout(() => reject(new Error("status probe timeout")), 2_000); }),
      ]);
      return outcome
        ? response(200, { status: "ok", service: "solvelang-api-access" })
        : response(503, { status: "unavailable", service: "solvelang-api-access" });
    } catch { return response(503, { status: "unavailable", service: "solvelang-api-access" }); }
  }

  return async function handle(event) {
    try {
      const method = event?.requestContext?.http?.method ?? "GET";
      const path = (event?.rawPath ?? "/").replace(/\/$/, "") || "/";
      if (method === "OPTIONS") return response(204, {});
      if (method === "GET" && path.endsWith("/public/status/health")) {
        try { return response(200, await publicStatusReader()); }
        catch { return response(200, unverifiedPublicStatus()); }
      }
      if (method === "GET" && path.endsWith("/public/status/account")) {
        return statusProbeResponse(statusProbes.accountPersistence);
      }
      if (method === "GET" && path.endsWith("/public/status/billing")) {
        return statusProbeResponse(statusProbes.billing);
      }
      if (method === "GET" && path.endsWith("/health")) {
        return response(200, { status: "ok", service: "solvelang-api-access" });
      }

      // Anonymous playground run counts: the beacon payload is a single
      // event field (see run-telemetry.js), validated before anything is
      // recorded, and the counts route serves aggregates only.
      if (method === "POST" && path.endsWith("/telemetry/run")) {
        if (!runTelemetry) throw new ApiAccessError(503, "run_telemetry_disabled", "Run telemetry is not enabled.");
        await runTelemetry.record(runEventFromBody(parseJson(event)));
        return response(204, {});
      }
      if (method === "GET" && path.endsWith("/telemetry/run-counts")) {
        if (!runTelemetry) throw new ApiAccessError(503, "run_telemetry_disabled", "Run telemetry is not enabled.");
        return response(200, await runTelemetry.readCounts());
      }

      // Agent talk-back doorway: a read-only MCP facts surface (see
      // agent-talkback.js). The module is self-contained public-facts
      // code — it reaches no account, tenant, ledger, Stripe, or
      // GitHub state — and it carries its own kill switch; a missing
      // module answers the same disabled refusal as the flag being off.
      if (path.endsWith("/agent/mcp")) {
        if (!agentTalkback) throw new ApiAccessError(503, "agent_talkback_disabled", "Agent talk-back is not enabled.");
        const outcome = await agentTalkback.handle({
          method,
          bodyText: bodyText(event),
          source: event?.requestContext?.http?.sourceIp ?? "unknown",
        });
        return response(outcome.statusCode, outcome.body);
      }

      // Public CI bill check doorway: a free read-only comparison
      // of real workflow-run job seconds under per-minute vs
      // per-second billing (see ci-bill-check.js). The module is
      // self-contained public-facts code - it reaches no account,
      // tenant, ledger, Stripe, or GitHub App state - and it
      // carries its own kill switch; a missing module answers the
      // same disabled refusal as the flag being off.
      if (path.endsWith("/public/ci-bill-check")) {
        if (!ciBillCheck) throw new ApiAccessError(503, "ci_bill_check_disabled", "The CI bill check is not enabled.");
        const outcome = await ciBillCheck.handle({
          method,
          bodyText: bodyText(event),
          source: event?.requestContext?.http?.sourceIp ?? "unknown",
        });
        return response(outcome.statusCode, outcome.body);
      }

      // Public repo security scan doorway: a free read-only scan
      // over public GitHub API facts (see repo-security-scan.js).
      // The module is self-contained public-facts code - it
      // reaches no account, tenant, ledger, Stripe, or GitHub App
      // state - and it carries its own kill switch; a missing
      // module answers the same disabled refusal as the flag
      // being off.
      if (path.endsWith("/public/repo-security-scan")) {
        if (!repoSecurityScan) throw new ApiAccessError(503, "security_scan_disabled", "The repo security scan is not enabled.");
        const outcome = await repoSecurityScan.handle({
          method,
          bodyText: bodyText(event),
          source: event?.requestContext?.http?.sourceIp ?? "unknown",
        });
        return response(outcome.statusCode, outcome.body);
      }

      // Customer Verification Pilot checkout doorway: a one-time
      // $450 deposit on SolveLang's own page (see
      // verification-pilot-checkout.js). Behind login like the other
      // /customer routes: the session is checked FIRST (identity
      // comes from the session, never the body), then the same
      // botCheckPasses Turnstile helper runs with the pilot widget's
      // "checkout" action; a failed bot check refuses the checkout
      // and no Stripe PaymentIntent is created.
      if (method === "POST" && path.endsWith("/customer/verification-pilot/checkout")) {
        if (!verificationPilotCheckout) throw new ApiAccessError(503, "verification_pilot_checkout_disabled", "Verification Pilot checkout is not enabled.");
        const session = await customerSession(event, true);
        const body = parseJson(event);
        if (!(await botCheckPasses(event, body, "checkout"))) {
          throw new ApiAccessError(403, "bot_check_failed", "Bot check failed.");
        }
        const account = await service.getSubscriptionAccount(session.accountId);
        return response(201, await verificationPilotCheckout.createCheckout({ accountId: session.accountId, email: session.email, repo: body.repo, customerId: account?.stripeCustomerId, requestId: body.requestId }));
      }

      // Customer Repo Fix Audit checkout doorway: a one-time $399
      // charge on SolveLang's own page (see
      // repo-fix-audit-checkout.js). Behind login exactly like the
      // pilot doorway: session first (identity from the session,
      // never the body), then the Turnstile bot check; a failed bot
      // check refuses the checkout and no PaymentIntent is created.
      if (method === "POST" && path.endsWith("/customer/repo-fix-audit/checkout")) {
        if (!repoFixAuditCheckout) throw new ApiAccessError(503, "repo_fix_audit_checkout_disabled", "Repo Fix Audit checkout is not enabled.");
        const session = await customerSession(event, true);
        const body = parseJson(event);
        if (!(await botCheckPasses(event, body, "checkout"))) {
          throw new ApiAccessError(403, "bot_check_failed", "Bot check failed.");
        }
        const account = await service.getSubscriptionAccount(session.accountId);
        return response(201, await repoFixAuditCheckout.createCheckout({ accountId: session.accountId, email: session.email, repo: body.repo, customerId: account?.stripeCustomerId, requestId: body.requestId }));
      }

      if (method === "POST" && path.endsWith("/stripe/subscriptions/webhook")) {
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        const signature = header(event, "stripe-signature");
        if (typeof signature !== "string" || !signature) throw new ApiAccessError(400, "invalid_webhook", "Invalid webhook.");
        let stripeEvent;
        try {
          stripeEvent = stripeGateway.constructWebhookEvent(Buffer.from(bodyText(event), "utf8"), signature);
        } catch {
          throw new ApiAccessError(400, "invalid_webhook_signature", "Invalid webhook.");
        }
        // Repo Fix Audit payments are one-time payments too:
        // branch them to the audit service BEFORE the subscription
        // lifecycle. The audit write is idempotent on the payment
        // intent id, so Stripe redelivery is safe.
        if (stripeEvent?.type === "payment_intent.succeeded"
          && stripeEvent?.data?.object?.metadata?.solvelang_product === "repo_fix_audit"
          && repoFixAudit) {
          const auditResult = await repoFixAudit.processEvent(stripeEvent);
          return response(200, { received: true, handled: auditResult.handled, duplicate: auditResult.duplicate });
        }
        // Verification Pilot payments are one-time payments, not
        // subscriptions: branch them to the pilot service BEFORE the
        // subscription lifecycle (which also skips them cleanly).
        // The pilot write is idempotent on the payment/session id, so
        // Stripe redelivery is safe.
        if (stripeEvent?.type === "payment_intent.succeeded"
          && stripeEvent?.data?.object?.metadata?.solvelang_product === "verification_pilot"
          && verificationPilot) {
          const pilotResult = await verificationPilot.processEvent(stripeEvent);
          return response(200, { received: true, handled: pilotResult.handled, duplicate: pilotResult.duplicate });
        }
        if (stripeEvent?.type === "checkout.session.completed"
          && stripeEvent?.data?.object?.metadata?.solvelang_product === "verification_pilot"
          && verificationPilot) {
          const pilotResult = await verificationPilot.processEvent(stripeEvent);
          return response(200, { received: true, handled: pilotResult.handled, duplicate: pilotResult.duplicate });
        }
        const result = await subscriptionLifecycle.processEvent(stripeEvent);
        return response(200, { received: true, handled: result.handled, duplicate: result.duplicate });
      }

      if (method === "GET" && path.endsWith("/github/auth/authorize")) {
        if (!customerAccountsEnabled || !githubApp) throw new ApiAccessError(503, "github_app_disabled", "GitHub sign-in is not enabled.");
        const { location } = await githubApp.beginAuthorize(parseAttributionCookie(cookieHeader(event)));
        return redirect(location);
      }
      if (method === "GET" && path.endsWith("/github/auth/callback")) {
        // Every failure lands on the same detail-free error redirect: the
        // caller learns nothing about which step rejected the sign-in.
        const failure = redirect(`${siteOrigin}/account/api-keys/?github=error`);
        if (!customerAccountsEnabled || !githubApp) return failure;
        const code = event?.queryStringParameters?.code;
        const state = event?.queryStringParameters?.state;
        if (typeof code !== "string" || !code || typeof state !== "string" || !state) return failure;
        try {
          const result = await githubApp.completeSignIn({ code, state });
          return redirect(`${siteOrigin}/account/api-keys/?github=connected`, resultCookies(result));
        } catch {
          return failure;
        }
      }
      if (method === "POST" && path.endsWith("/github/webhook")) {
        if (!githubApp) return response(401, { error: "Invalid webhook.", code: "invalid_webhook_signature" });
        const verified = await githubApp.handleWebhook({ rawBody: bodyText(event), signature: header(event, "x-hub-signature-256") });
        if (!verified) return response(401, { error: "Invalid webhook.", code: "invalid_webhook_signature" });
        return response(200, {});
      }
      if (method === "GET" && path.endsWith("/github/install/start")) {
        const session = await customerSession(event);
        if (!githubApp) throw new ApiAccessError(503, "github_app_disabled", "GitHub sign-in is not enabled.");
        const { location } = await githubApp.beginInstall(session.accountId);
        return redirect(location);
      }

      if (method === "POST" && path.endsWith("/customer/auth/magic-link")) {
        if (!customerAccountsEnabled) throw new ApiAccessError(503, "customer_accounts_disabled", "Customer API accounts are not enabled.");
        const origin = assertAllowedOrigin(event);
        const body = parseJson(event);
        if (!(await botCheckPasses(event, body))) {
          return response(202, { accepted: true, message: "If the address is valid, a sign-in link will arrive shortly." });
        }
        await customerAuth.requestMagicLink(body, { sourceIp: event?.requestContext?.http?.sourceIp, ...(origin === undefined ? {} : { origin }) });
        return response(202, { accepted: true, message: "If the address is valid, a sign-in link will arrive shortly." });
      }
      if (method === "POST" && path.endsWith("/customer/auth/verify")) {
        if (!customerAccountsEnabled) throw new ApiAccessError(503, "customer_accounts_disabled", "Customer API accounts are not enabled.");
        assertAllowedOrigin(event);
        return authResponse(await customerAuth.verifyMagicLink(parseJson(event)));
      }
      if (method === "POST" && path.endsWith("/customer/auth/password")) {
        if (!customerAccountsEnabled) throw new ApiAccessError(503, "customer_accounts_disabled", "Customer API accounts are not enabled.");
        assertAllowedOrigin(event);
        const body = parseJson(event);
        if (!(await botCheckPasses(event, body))) {
          throw new ApiAccessError(401, "invalid_credentials", "Email/username or password is incorrect.");
        }
        return authResponse(await customerAuth.loginWithPassword(
          body,
          { sourceIp: event?.requestContext?.http?.sourceIp },
        ));
      }
      if (method === "POST" && path.endsWith("/customer/auth/totp/verify")) {
        if (!customerAccountsEnabled) throw new ApiAccessError(503, "customer_accounts_disabled", "Customer API accounts are not enabled.");
        assertAllowedOrigin(event);
        return authResponse(await customerAuth.verifyMfaChallenge(
          parseJson(event),
          { sourceIp: event?.requestContext?.http?.sourceIp },
        ));
      }
      if (method === "POST" && path.endsWith("/customer/auth/logout")) {
        const session = await customerSession(event, true);
        const cleared = await customerAuth.logout(cookieHeader(event));
        return response(200, { signedOut: true, accountId: session.accountId }, {}, resultCookies(cleared));
      }
      if (method === "POST" && path.endsWith("/customer/auth/sessions/revoke-all")) {
        const session = await customerSession(event, true);
        const revoked = await customerAuth.revokeAllSessions(session);
        return response(200, {
          signedOutEverywhere: true,
          currentSessionRevoked: true,
          accountId: session.accountId,
        }, {}, resultCookies(revoked));
      }

      if (!enabled) throw new ApiAccessError(503, "api_access_disabled", "API subscriptions are not enabled.");

      if (method === "GET" && path.endsWith("/v1/whoami")) {
        const context = event?.requestContext?.authorizer?.lambda;
        if (!context?.accountId || !context?.keyId) throw new ApiAccessError(401, "not_authorized", "API authorization is required.");
        return response(200, {
          accountId: context.accountId,
          keyId: context.keyId,
          plan: context.plan,
          scopes: typeof context.scopes === "string" ? context.scopes.split(" ").filter(Boolean) : [],
          subscriptionStatus: context.subscriptionStatus,
          usageRemaining: context.usageRemaining,
        });
      }

      if (method === "GET" && path.endsWith("/customer/account")) {
        const session = await customerSession(event);
        const [dashboard, auth] = await Promise.all([
          customerAccount.getDashboard(session),
          customerAuth.getProfile(session),
        ]);
        return response(200, { ...dashboard, auth, csrfToken: session.csrfToken });
      }
      if (method === "POST" && path.endsWith("/customer/auth/credentials")) {
        const session = await customerSession(event, true);
        return response(200, { auth: await customerAuth.setCredentials(session, parseJson(event)) });
      }
      if (method === "POST" && path.endsWith("/customer/auth/totp/setup")) {
        const session = await customerSession(event, true);
        return response(200, await customerAuth.beginTotpSetup(session));
      }
      if (method === "POST" && path.endsWith("/customer/auth/totp/confirm")) {
        const session = await customerSession(event, true);
        return response(200, await customerAuth.confirmTotpSetup(session, parseJson(event)));
      }
      if (method === "POST" && path.endsWith("/customer/auth/totp/backup-codes")) {
        const session = await customerSession(event, true);
        return response(200, await customerAuth.regenerateBackupCodes(session, parseJson(event)));
      }
      if (method === "POST" && path.endsWith("/customer/auth/totp/disable")) {
        const session = await customerSession(event, true);
        return response(200, { auth: await customerAuth.disableTotp(session, parseJson(event)) });
      }
      if (method === "GET" && path.endsWith("/customer/github/installations")) {
        const session = await customerSession(event);
        if (!githubApp) return response(200, { enabled: false, installations: [] });
        return response(200, { enabled: true, installations: await githubApp.listForAccount(session.accountId) });
      }
      // Zero-step onboarding (S2): the signed-in customer's connect
      // link for the branded product app. The session is the only
      // input - the tenant in the minted state is the session's own
      // account id, never anything the browser supplied. An
      // unconfigured binding secret fails closed with a plain 503.
      if (method === "GET" && path.endsWith("/customer/github/connect-link")) {
        const session = await customerSession(event);
        if (!productConnectLink) return response(503, { error: "connect_not_configured" });
        return response(200, await productConnectLink.createConnectLink(session.accountId));
      }
      if (method === "POST" && path.endsWith("/customer/github/installations/link")) {
        const session = await customerSession(event, true);
        if (!githubApp) throw new ApiAccessError(503, "github_app_disabled", "GitHub sign-in is not enabled.");
        return response(200, await githubApp.linkInstallation({ accountId: session.accountId, ...parseJson(event) }));
      }
      if (method === "POST" && path.endsWith("/customer/github/audit")) {
        const session = await customerSession(event, true);
        if (!githubApp) throw new ApiAccessError(503, "github_app_disabled", "GitHub sign-in is not enabled.");
        return response(200, await githubApp.runAudit({ accountId: session.accountId, ...parseJson(event) }));
      }
      // Session-authed bindings read (S5b): which GitHub
      // installations and repositories are bound for THIS
      // customer. The tenant is always the session's accountId —
      // a client-supplied tenant id is never read, let alone
      // forwarded. The upstream mgov pair is server-side only;
      // unconfigured or any upstream failure fails closed with
      // the exact plain body { error: "bindings_unavailable" }
      // and no upstream internals.
      if (method === "GET" && path.endsWith("/customer/github/bindings")) {
        const session = await customerSession(event);
        if (!githubBindings || typeof githubBindings.getBindings !== "function") {
          return response(503, { error: "bindings_unavailable" });
        }
        try {
          return response(200, await githubBindings.getBindings(session.accountId));
        } catch {
          return response(503, { error: "bindings_unavailable" });
        }
      }
      // Repository-audit platform doors (GitLab, Azure DevOps,
      // Bitbucket, Forgejo / Gitea): the connections a signed-in
      // customer registers by hand for the platforms that have no
      // app-install flow. The tenant is always the session's
      // accountId — nothing in the body can name another account.
      // A supplied access token is sealed server-side and never
      // returned; reads carry only its fingerprint. An
      // unconstructed service fails closed with 503.
      if (method === "POST" && path.endsWith("/customer/platform-connections")) {
        const session = await customerSession(event, true);
        if (!platformConnections) throw new ApiAccessError(503, "platform_connections_not_configured", "Platform connections are being switched on.");
        return response(201, await platformConnections.register(session.accountId, parseJson(event)));
      }
      if (method === "GET" && path.endsWith("/customer/platform-connections")) {
        const session = await customerSession(event);
        if (!platformConnections) throw new ApiAccessError(503, "platform_connections_not_configured", "Platform connections are being switched on.");
        return response(200, await platformConnections.list(session.accountId));
      }
      if (method === "POST" && path.endsWith("/customer/platform-connections/audit")) {
        const session = await customerSession(event, true);
        if (!platformConnections) throw new ApiAccessError(503, "platform_connections_not_configured", "Platform connections are being switched on.");
        return response(200, await platformConnections.audit(session.accountId, parseJson(event)?.connectionId));
      }
      // "Connect a repository by app sign-in": read-only proxies to
      // the merge-governance pilot service's product-app routes. The
      // session gate is the only authorization in this slice (the
      // pilot service is reached with its admin token server-side);
      // an unconfigured proxy answers 503 so the site can show its
      // "being switched on" state.
      if (method === "GET" && path.endsWith("/customer/connect/repositories")) {
        await customerSession(event);
        if (!mergeGovernanceConnect) throw new ApiAccessError(503, "merge_governance_connect_disabled", "Repository connect is not enabled.");
        return response(200, await mergeGovernanceConnect.listRepositories(event.queryStringParameters?.installationId));
      }
      if (method === "GET" && path.endsWith("/customer/connect/audit")) {
        await customerSession(event);
        if (!mergeGovernanceConnect) throw new ApiAccessError(503, "merge_governance_connect_disabled", "Repository connect is not enabled.");
        const query = event.queryStringParameters ?? {};
        return response(200, await mergeGovernanceConnect.getAudit({
          installationId: query.installationId,
          owner: query.owner,
          repo: query.repo,
        }));
      }
      if (method === "POST" && path.endsWith("/customer/keys")) {
        const session = await customerSession(event, true);
        return response(201, await customerAccount.issueKey(session, parseJson(event)));
      }
      if (method === "POST" && path.endsWith("/customer/keys/revoke")) {
        const session = await customerSession(event, true);
        return response(200, await customerAccount.revokeKey(session, parseJson(event)));
      }
      if (method === "POST" && path.endsWith("/customer/subscriptions/checkout")) {
        const session = await customerSession(event, true);
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        const body = parseJson(event);
        const account = await service.getSubscriptionAccount(session.accountId);
        return response(201, await subscriptionCheckout.createCheckout({
          accountId: session.accountId,
          email: session.email,
          plan: body.plan,
          requestId: body.requestId,
          customerId: account?.stripeCustomerId,
        }));
      }
      if (method === "POST" && path.endsWith("/customer/subscriptions/elements-checkout")) {
        const session = await customerSession(event, true);
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        if (!elementsCheckout) throw new ApiAccessError(503, "subscription_checkout_disabled", "API subscription checkout is not enabled.");
        const body = parseJson(event);
        const account = await service.getSubscriptionAccount(session.accountId);
        return response(201, await elementsCheckout.createElementsCheckout({
          accountId: session.accountId,
          email: session.email,
          plan: body.plan,
          requestId: body.requestId,
          customerId: account?.stripeCustomerId,
          promotionCode: body.promotionCode,
        }));
      }
      if (method === "GET" && path.endsWith("/customer/team-context/teams")) {
        const session = await customerSession(event);
        if (!teamContextBilling) throw new ApiAccessError(503, "team_context_billing_disabled", "Team Context Index billing is not enabled.");
        return response(200, await teamContextBilling.listOwnerTeams({ email: session.email }));
      }
      if (method === "POST" && path.endsWith("/customer/subscriptions/team-context/elements-checkout")) {
        const session = await customerSession(event, true);
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        if (!teamContextCheckout) throw new ApiAccessError(503, "team_context_checkout_disabled", "Team Context Index checkout is not enabled.");
        if (!teamContextBilling) throw new ApiAccessError(503, "team_context_billing_disabled", "Team Context Index billing is not enabled.");
        const body = parseJson(event);
        // The seat count and the ownership fact come from the MCP
        // service's own records, never from the request: the caller
        // names a team, and only its signed-in owner can subscribe
        // for it, at its current active-seat count.
        const team = await teamContextBilling.getTeamSeats({ teamId: body.teamId });
        if (team.ownerEmail !== String(session.email).toLowerCase()) {
          throw new ApiAccessError(403, "team_context_forbidden", "Only the team owner can subscribe for this team.");
        }
        const account = await service.getSubscriptionAccount(session.accountId);
        return response(201, await teamContextCheckout.createTeamContextCheckout({
          accountId: session.accountId,
          email: session.email,
          plan: "team-seat-monthly",
          teamId: team.id,
          quantity: team.activeSeats,
          requestId: body.requestId,
          customerId: account?.stripeCustomerId,
          promotionCode: body.promotionCode,
          ...(body.billingAddress !== undefined ? { billingAddress: body.billingAddress } : {}),
          ...(body.taxId !== undefined ? { taxId: body.taxId } : {}),
        }));
      }
      if (method === "POST" && path.endsWith("/customer/subscriptions/merge-governance/elements-checkout")) {
        const session = await customerSession(event, true);
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        if (!mergeGovernanceCheckout) throw new ApiAccessError(503, "merge_governance_checkout_disabled", "Merge Governance checkout is not enabled.");
        const body = parseJson(event);
        const account = await service.getSubscriptionAccount(session.accountId);
        return response(201, await mergeGovernanceCheckout.createMergeGovernanceCheckout({
          accountId: session.accountId,
          email: session.email,
          plan: body.plan,
          quantity: body.quantity,
          requestId: body.requestId,
          customerId: account?.stripeCustomerId,
          promotionCode: body.promotionCode,
          ...(body.billingAddress !== undefined ? { billingAddress: body.billingAddress } : {}),
          ...(body.taxId !== undefined ? { taxId: body.taxId } : {}),
        }));
      }
      if ((method === "GET" || method === "POST") && path.endsWith("/customer/live-center/ag-ui")) {
        // AG-UI pilot (read-only): the Live Center board as a
        // protocol event stream, reusing the board read below — no
        // second computation, no actions, nothing written. Dark
        // unless the pilot flag is on: the session gate runs first
        // (an unsigned caller gets the same 401 as every /customer/*
        // route), then the disabled-feature gate answers the plain
        // 503. The POST shape is AG-UI's RunAgentInput; a run here
        // changes nothing, so it takes the CSRF-checked session like
        // every other POST in this handler. A malformed POST body is
        // tolerated — the run ids simply fall back to server-minted
        // ones, since the body carries nothing the read depends on.
        const session = method === "POST" ? await customerSession(event, true) : await customerSession(event);
        if (!agUiPilotEnabled) throw new ApiAccessError(503, "ag_ui_pilot_disabled", "The AG-UI pilot is not enabled.");
        if (!liveCenter) throw new ApiAccessError(503, "mgov_not_configured", "Live Center is not configured.");
        let input = {};
        if (method === "POST") {
          try { input = parseJson(event); } catch { input = {}; }
        }
        const ids = agUiRunIds(input);
        let board;
        try {
          board = await liveCenter.getBoard({
            page: event.queryStringParameters?.page,
            perPage: event.queryStringParameters?.perPage,
          });
        } catch (error) {
          // The run started, so a failed board read ends in-stream
          // with RUN_ERROR instead of the board route's JSON 502 —
          // an AG-UI client surfaces stream errors from the stream.
          if (error instanceof ApiAccessError) return streamResponse(encodeAgUiSse(agUiBoardErrorEvents(ids, error)));
          throw error;
        }
        return streamResponse(encodeAgUiSse(agUiBoardEvents(ids, board)));
      }
      if (method === "GET" && path.endsWith("/customer/live-center/board")) {
        const session = await customerSession(event);
        if (!liveCenter) throw new ApiAccessError(503, "mgov_not_configured", "Live Center is not configured.");
        return response(200, await liveCenter.getBoard({
          page: event.queryStringParameters?.page,
          perPage: event.queryStringParameters?.perPage,
        }));
      }
      if (method === "GET" && path.endsWith("/customer/live-center/minutes")) {
        const session = await customerSession(event);
        if (!liveCenter) throw new ApiAccessError(503, "mgov_not_configured", "Live Center is not configured.");
        // The minutes seam: until the runners ledger service is
        // wired, this answers { configured: false } and the Minutes
        // tab renders its honest not-configured state. The session
        // is handed to the seam so the summary served is the
        // signed-in account's own.
        if (typeof liveCenter.getMinutes !== "function") return response(200, { configured: false });
        return response(200, await liveCenter.getMinutes(session));
      }
      const minutesAdminMatch = path.match(/\/customer\/runner-minutes-admin\/accounts(?:\/([^/]+)\/(credit|debit|pause|resume))?$/);
      if (minutesAdminMatch && (method === "GET" || method === "POST")) {
        const actionTenant = minutesAdminMatch[1] ? decodeURIComponent(minutesAdminMatch[1]) : null;
        const action = minutesAdminMatch[2] || null;
        if ((method === "GET" && action) || (method === "POST" && !action)) {
          throw new ApiAccessError(404, "not_found", "Route not found.");
        }
        const session = method === "POST" ? await customerSession(event, true) : await customerSession(event);
        if (!liveCenter) throw new ApiAccessError(503, "mgov_not_configured", "Live Center is not configured.");
        // Owner gate: the panel exists for exactly one signed-in
        // account — the owner's own. A read for anyone else answers
        // the plain not-configured shape (the page renders its
        // not-available state; no account data ever leaves this
        // route for them), and a write for anyone else is refused.
        const isOwner = typeof liveCenter.isMinutesOwner === "function" && liveCenter.isMinutesOwner(session);
        if (method === "GET") {
          if (!isOwner || typeof liveCenter.getMinutesAdminAccounts !== "function") {
            return response(200, { configured: false });
          }
          return response(200, await liveCenter.getMinutesAdminAccounts());
        }
        if (!isOwner) {
          throw new ApiAccessError(403, "owner_panel_unavailable", "This page is not available for your account.");
        }
        if (typeof liveCenter.minutesAdminAction !== "function") {
          throw new ApiAccessError(503, "minutes_not_configured", "Runner minutes are not configured.");
        }
        return response(200, await liveCenter.minutesAdminAction(actionTenant, action, parseJson(event)));
      }
      if (method === "POST" && path.endsWith("/customer/subscriptions/portal")) {
        const session = await customerSession(event, true);
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        if (!subscriptionPortal) throw new ApiAccessError(503, "subscription_portal_disabled", "API subscription management is not enabled.");
        return response(201, await subscriptionPortal.createPortal({ accountId: session.accountId }));
      }

      if (method === "POST" && path.endsWith("/team-context/seat-sync")) {
        // Seat sync is called by the hosted MCP service, which holds
        // only this route's own shared secret - never the master
        // admin secret - so the route sits outside the admin block
        // and checks its own credential.
        if (!teamContextSyncSecret) throw new ApiAccessError(503, "team_context_sync_disabled", "Team Context Index seat sync is not enabled.");
        if (!secureEqual(header(event, "x-team-context-sync-secret"), teamContextSyncSecret)) {
          throw new ApiAccessError(403, "team_context_sync_denied", "Seat sync access was denied.");
        }
        if (!teamContextBilling) throw new ApiAccessError(503, "team_context_billing_disabled", "Team Context Index billing is not enabled.");
        const body = parseJson(event);
        return response(200, await teamContextBilling.syncTeamSeats({ teamId: body.teamId, activeSeats: body.activeSeats }));
      }

      requireAdmin(event);
      if (method === "GET" && path.endsWith("/admin/status")) {
        return response(200, {
          status: "ok",
          service: "solvelang-api-access",
          enabled,
          customerAccountsEnabled,
          customerTotpEnabled,
          subscriptionBillingEnabled,
        });
      }
      if (method === "GET" && path.endsWith("/internal/repo-fix-audits")) {
        if (!repoFixAudit) throw new ApiAccessError(503, "repo_fix_audit_disabled", "Repo Fix Audit records are not enabled.");
        return response(200, await repoFixAudit.listAudits());
      }
      const repoFixAuditMatch = path.match(/\/internal\/repo-fix-audits\/([^/]+)$/);
      if (method === "GET" && repoFixAuditMatch) {
        if (!repoFixAudit) throw new ApiAccessError(503, "repo_fix_audit_disabled", "Repo Fix Audit records are not enabled.");
        return response(200, await repoFixAudit.getAudit(decodeURIComponent(repoFixAuditMatch[1])));
      }
      if (method === "GET" && path.endsWith("/internal/verification-pilots")) {
        if (!verificationPilot) throw new ApiAccessError(503, "verification_pilot_disabled", "Verification Pilot records are not enabled.");
        return response(200, await verificationPilot.listPilots());
      }
      const verificationPilotMatch = path.match(/\/internal\/verification-pilots\/([^/]+)$/);
      if (method === "GET" && verificationPilotMatch) {
        if (!verificationPilot) throw new ApiAccessError(503, "verification_pilot_disabled", "Verification Pilot records are not enabled.");
        return response(200, await verificationPilot.getPilot(decodeURIComponent(verificationPilotMatch[1])));
      }
      const body = parseJson(event);
      if (method === "POST" && path.endsWith("/internal/subscriptions/checkout")) {
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        return response(201, await subscriptionCheckout.createCheckout(body));
      }
      if (method === "POST" && path.endsWith("/internal/subscriptions/elements-checkout")) {
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        if (!elementsCheckout) throw new ApiAccessError(503, "subscription_checkout_disabled", "API subscription checkout is not enabled.");
        return response(201, await elementsCheckout.createElementsCheckout(body));
      }
      if (method === "POST" && path.endsWith("/internal/subscriptions/merge-governance/elements-checkout")) {
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        if (!mergeGovernanceCheckout) throw new ApiAccessError(503, "merge_governance_checkout_disabled", "Merge Governance checkout is not enabled.");
        return response(201, await mergeGovernanceCheckout.createMergeGovernanceCheckout(body));
      }
      if (method === "POST" && path.endsWith("/internal/subscriptions/team-context/elements-checkout")) {
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        if (!teamContextCheckout) throw new ApiAccessError(503, "team_context_checkout_disabled", "Team Context Index checkout is not enabled.");
        return response(201, await teamContextCheckout.createTeamContextCheckout(body));
      }
      if (method === "POST" && path.endsWith("/internal/subscriptions/provision")) {
        if (!subscriptionBillingEnabled) throw new ApiAccessError(503, "subscription_billing_disabled", "API subscription billing is not enabled.");
        return response(200, { account: await service.provisionSubscription(body) });
      }
      if (method === "POST" && path.endsWith("/internal/keys")) {
        return response(201, await service.issueApiKey(body));
      }
      if (method === "POST" && path.endsWith("/internal/keys/revoke")) {
        return response(200, await service.revokeApiKey(body));
      }
      if (method === "POST" && path.endsWith("/internal/usage/consume")) {
        return response(200, await service.consumeUsage(body));
      }
      return response(404, { error: "Not found." });
    } catch (error) {
      const webhookFailure = subscriptionBillingEnabled && isSubscriptionWebhook(event);
      if (error instanceof ApiAccessError) {
        logger.error({ type: "api_access_error", code: error.code });
        if (webhookFailure) logSubscriptionWebhookFailure(logger, error.code);
        return response(error.statusCode, { error: error.publicMessage, code: error.code });
      }
      if (error instanceof SyntaxError) {
        logger.error({ type: "api_access_error", code: "invalid_json" });
        if (webhookFailure) logSubscriptionWebhookFailure(logger, "invalid_json");
        return response(400, { error: "Invalid request.", code: "invalid_request" });
      }
      logger.error({ type: "api_access_error", code: "request_failed" });
      if (webhookFailure) logSubscriptionWebhookFailure(logger, "request_failed");
      return response(500, { error: "Request failed.", code: "request_failed" });
    }
  };
}
