import { createHmac, randomBytes as nodeRandomBytes } from "node:crypto";
import { createStudioWorkspaceStore, createStudioWorkspaceHandler } from "./studio-workspace.js";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { KMSClient } from "@aws-sdk/client-kms";
import { SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import Stripe from "stripe";
import { createAccountAccessAdminHandler } from "./account-access-admin-handler.js";
import { createAccessGuardedApiAccessService } from "./account-access-api-service.js";
import { createDynamoAccountAccessReader } from "./account-access-reader.js";
import { createAccountAccessService } from "./account-access.js";
import { createDynamoAccountAccessStore } from "./account-access-store.js";
import { createAccountIdentityResolver } from "./account-identity-resolver.js";
import { createAdminCustomerHandler } from "./admin-customer-handler.js";
import { createAdminCustomerService } from "./admin-customer-service.js";
import { createAdminOperatorService } from "./admin-operator-service.js";
import { createStripeAccountingReader } from "./admin-accounting.js";
import { createDynamoAdminCrmStore } from "./admin-crm-store.js";
import { createApiAccessHandler } from "./api-handler.js";
import { createDynamoPublicStatusStore } from "./public-status-store.js";
import { createDynamoRunTelemetryStore } from "./run-telemetry-store.js";
import { createAgentTalkback } from "./agent-talkback.js";
import { createCiBillCheck } from "./ci-bill-check.js";
import { normalizeAttribution, parseAttributionJson, serializeAttribution } from "./attribution.js";
import { createRepoSecurityScan } from "./repo-security-scan.js";
import { createDynamoAgentActionsStore } from "./agent-actions-store.js";
import { createAgentActionsService } from "./agent-actions-service.js";
import { createAgentActionsHandler } from "./agent-actions-handler.js";
import { parseApiAccessEnvironment } from "./config.js";
import { createCustomerAccountService } from "./customer-account.js";
import { createAccessGuardedCustomerAuthService } from "./customer-auth-access-service.js";
import { createAccessGuardedCustomerAuthStore } from "./customer-auth-access-guard.js";
import { createCustomerAuthService } from "./customer-auth.js";
import { createDynamoCustomerAuthStore } from "./customer-auth-store.js";
import { createCustomerEmailGateway } from "./customer-email.js";
import { createDynamoCustomerUsageReader } from "./customer-usage.js";
import { createDynamoApiAccessStore } from "./dynamo-store.js";
import { createEmbeddedSubscriptionCheckoutService } from "./embedded-subscription-checkout.js";
import { createVerificationPilotCheckoutService, createVerificationPilotService } from "./verification-pilot-checkout.js";
import { createDynamoVerificationPilotStore } from "./verification-pilot-store.js";
import { createRepoFixAuditCheckoutService, createRepoFixAuditService } from "./repo-fix-audit-checkout.js";
import { createDynamoRepoFixAuditStore } from "./repo-fix-audit-store.js";
import { createElementsSubscriptionCheckoutService } from "./elements-subscription-checkout.js";
import { createMergeGovernanceCheckoutService } from "./merge-governance-checkout.js";
import { createTeamContextCheckoutService } from "./team-context-checkout.js";
import { createTeamContextBillingService } from "./team-context-billing.js";
import { createDynamoTeamContextStore } from "./team-context-store.js";
import { createMergeGovernanceConnectService } from "./merge-governance-connect.js";
import { createProductConnectLinkService } from "./product-connect-link.js";
import { createLiveCenterService } from "./live-center.js";
import { createGitHubBindingsService } from "./github-bindings.js";
import { createPlatformConnectionsService } from "./platform-connections.js";
import { createDynamoPlatformConnectionsStore } from "./platform-connections-store.js";
import { createPlatformTokenProtector } from "./platform-token-protector.js";
import { applyInstallationWebhook, buildAuthorizeUrl, buildInstallUrl, exchangeOAuthCode, fetchGitHubUser, linkInstallationFromGitHub, verifyWebhookSignature } from "./github-app.js";
import { createDynamoGitHubStore } from "./github-store.js";
import { runRepositoryAuditRead } from "./github-repo-reader.js";
import { createApiAccessService } from "./service.js";
import { createStripeSubscriptionGateway } from "./stripe-subscriptions.js";
import { createSubscriptionManagementHandler } from "./subscription-management-handler.js";
import { createSubscriptionManagementService } from "./subscription-management.js";
import { createSubscriptionPortalService } from "./subscription-portal.js";
import { createDynamoSubscriptionEventStore } from "./subscription-event-store.js";
import { createSubscriptionLifecycleService } from "./subscriptions.js";
import { createSupportAutomationApiHandler } from "./support-automation-api-handler.js";
import { createGmailSupportProvider, createLinearSupportProvider, createSecretsManagerCredentialResolver } from "./support-automation-providers.js";
import { createDynamoSupportAutomationStore } from "./support-automation-store.js";
import { createSupportAutomationService } from "./support-automation.js";
import { createTotpSecretProtector } from "./totp-kms.js";
import { createTurnstileVerifier } from "./turnstile.js";

// GitHub App sign-in + installations service. It composes the github-app
// primitives with the customer auth store, and its session issuance
// deliberately mirrors customer-auth.js — same cookie name/attributes,
// same sess_ token shape, same pepper fingerprint digest, same store
// record — so a session minted here is indistinguishable from a
// magic-link session to authenticate(). If the auth internals change,
// this must change with them.
const GITHUB_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1_000;
const GITHUB_SESSION_COOKIE = "sl_api_session";

// Mirrors sessionCookies in customer-auth.js: the Domain cookie plus a
// host-only twin carrying the same token, so a stale host-only jar entry
// is overwritten by the fresh token instead of shadowing it.
function githubSessionCookies(token) {
  const maxAge = Math.floor(GITHUB_SESSION_TTL_MS / 1_000);
  const value = encodeURIComponent(token);
  return [
    `${GITHUB_SESSION_COOKIE}=${value}; Path=/; Domain=.solve-lang.com; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`,
    `${GITHUB_SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`,
  ];
}

function githubDigest(pepper, purpose, value) {
  return createHmac("sha256", pepper).update(`${purpose}:${value}`).digest("hex");
}

function githubAuthVersionOf(value) {
  if (value === undefined) return 1;
  return Number.isSafeInteger(value) && value >= 1 ? value : undefined;
}

// Mirrors accountTotpState in customer-auth.js.
function githubTotpState(account) {
  const enabledAt = account?.totpEnabledAt;
  const secretCiphertext = account?.totpSecretCiphertext;
  if (enabledAt === undefined && secretCiphertext === undefined) return "disabled";
  if (typeof enabledAt === "string" && enabledAt.length > 0 && typeof secretCiphertext === "string" && secretCiphertext.length > 0) return "enabled";
  return "invalid";
}

function createGitHubAppService({ config, store, authStore, identityResolver, pepper }) {
  return {
    async beginAuthorize(attribution) {
      const nonce = Buffer.from(nodeRandomBytes(24)).toString("hex");
      // The first-touch triple (from the sl_first_touch cookie the
      // site set) rides the single-use state record to the callback.
      const serialized = serializeAttribution(normalizeAttribution(attribution));
      await store.putOAuthState({ nonce, ...(serialized ? { attribution: serialized } : {}) });
      return { location: buildAuthorizeUrl({ clientId: config.clientId, state: nonce }) };
    },

    async beginInstall(accountId) {
      if (typeof accountId !== "string" || !accountId) throw new Error("SolveLang account id is required.");
      const nonce = Buffer.from(nodeRandomBytes(24)).toString("hex");
      await store.putOAuthState({ nonce, purpose: "install", accountId });
      return { location: buildInstallUrl({ slug: config.slug, state: nonce }) };
    },

    async linkInstallation({ accountId, installationId, state }) {
      return linkInstallationFromGitHub({ store, appId: config.appId, privateKey: config.privateKey, accountId, installationId, state });
    },

    async runAudit({ accountId, installationId, repoFullName }) {
      return runRepositoryAuditRead({ store, appId: config.appId, privateKey: config.privateKey, accountId, installationId, repoFullName });
    },

    async completeSignIn({ code, state }) {
      if (typeof code !== "string" || !code || typeof state !== "string" || !state) throw new Error("GitHub sign-in callback is incomplete.");
      const consumedState = await store.consumeOAuthStateRecord(state);
      if (!consumedState || consumedState.purpose !== undefined) throw new Error("GitHub sign-in state is invalid or expired.");
      const attribution = parseAttributionJson(consumedState.attribution);
      const { accessToken } = await exchangeOAuthCode({ clientId: config.clientId, clientSecret: config.clientSecret, code });
      const user = await fetchGitHubUser({ token: accessToken });
      // Account resolution binds ONLY to a GitHub-verified email — the
      // same mailbox-control proof the magic-link flow establishes.
      if (!user.primaryVerifiedEmail) throw new Error("GitHub account has no verified email.");
      const email = user.primaryVerifiedEmail;
      const { accountId } = await identityResolver.resolve({ email });
      const timestamp = Date.now();
      let account = await authStore.getAccount(accountId);
      const authVersion = githubAuthVersionOf(account?.authVersion);
      if (!authVersion) throw new Error("Customer authentication version is invalid.");
      // Fail closed: an account with an authenticator enabled never gets
      // a session from GitHub alone — the authenticator step-up stays
      // mandatory, so those customers keep using password/magic-link +
      // TOTP. (The auth store itself throws on an invalid TOTP state.)
      if (githubTotpState(account) !== "disabled") throw new Error("GitHub sign-in is unavailable for this account.");
      if (!account) {
        account = await authStore.ensureAccount({ accountId, email, createdAt: new Date(timestamp).toISOString(), ...(attribution ? { attribution } : {}) });
      }
      const sessionId = Buffer.from(nodeRandomBytes(12)).toString("hex");
      const secret = Buffer.from(nodeRandomBytes(32)).toString("base64url");
      const token = `sess_${sessionId}_${secret}`;
      const verifiedAt = new Date(timestamp).toISOString();
      await authStore.putSession({
        session: {
          sessionId,
          secretFingerprint: githubDigest(pepper, "session", token),
          authVersion,
          createdAt: verifiedAt,
          expiresAt: Math.floor((timestamp + GITHUB_SESSION_TTL_MS) / 1_000),
          emailVerifiedAt: verifiedAt,
        },
        accountId,
        email,
      });
      return {
        accountId,
        email,
        cookie: `${GITHUB_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Domain=.solve-lang.com; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${Math.floor(GITHUB_SESSION_TTL_MS / 1_000)}`,
        cookies: githubSessionCookies(token),
      };
    },

    async handleWebhook({ rawBody, signature }) {
      if (!verifyWebhookSignature({ secret: config.webhookSecret, rawBody, signature })) return false;
      let payload;
      try { payload = JSON.parse(rawBody); } catch { return true; }
      await applyInstallationWebhook({ store, payload });
      return true;
    },

    async listForAccount(accountId) {
      const installations = await store.listInstallationsForAccount(accountId);
      return installations.map(({ installationId, accountLogin, accountType, repositories, suspended }) => ({
        installationId, accountLogin, accountType, repositories, suspended,
      }));
    },
  };
}

const environment = parseApiAccessEnvironment(process.env);
const documentClient = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const publicStatusStore = createDynamoPublicStatusStore(documentClient, process.env.PUBLIC_STATUS_TABLE);
const runTelemetry = createDynamoRunTelemetryStore(documentClient, process.env.RUN_TELEMETRY_TABLE);
const statusProbes = { accountPersistence: undefined, billing: undefined };
const store = createDynamoApiAccessStore(documentClient, environment);
const usageReader = createDynamoCustomerUsageReader(documentClient, environment.usageTable);
const service = createApiAccessService({ store, pepper: environment.pepper, previousPepper: environment.previousPepper, mode: environment.mode });

let accountAccess;
let totpProtector;
let accountIdentityResolver;
let customerAuth;
let githubApp;
let customerAuthStoreForAdmin;
let platformConnections;
if (environment.customerAccountsEnabled) {
  const accountAccessStore = createDynamoAccountAccessStore(documentClient, { tableName: environment.customerAuthTable });
  const accountAccessReader = createDynamoAccountAccessReader(documentClient, { tableName: environment.customerAuthTable });
  accountAccess = createAccountAccessService({ store: accountAccessStore });
  totpProtector = environment.customerTotpEnabled ? createTotpSecretProtector(new KMSClient({}), environment.customerTotpKmsKeyArn) : undefined;
  const customerAuthStore = createDynamoCustomerAuthStore(documentClient, environment.customerAuthTable);
  customerAuthStoreForAdmin = customerAuthStore;
  // Repository-audit platform doors: the connections service is
  // constructed wherever customer accounts exist, storing into
  // the same auth table. The token protector exists only when a
  // well-formed KMS key ARN is configured for the platform
  // purpose (API_PLATFORM_TOKENS_KMS_KEY_ARN — the customer
  // secrets key, separately conditioned in the template); a
  // missing or malformed pointer leaves the protector undefined
  // rather than crashing the handler, and the service then
  // refuses token-bearing registrations with a 503 while
  // tokenless registrations keep working.
  const platformTokensKmsKeyArn = process.env.API_PLATFORM_TOKENS_KMS_KEY_ARN;
  const platformTokenProtector = typeof platformTokensKmsKeyArn === "string"
    && /^arn:[^:]+:kms:[^:]+:\d{12}:key\/.+/.test(platformTokensKmsKeyArn)
    ? createPlatformTokenProtector(new KMSClient({}), platformTokensKmsKeyArn)
    : undefined;
  platformConnections = createPlatformConnectionsService({
    store: createDynamoPlatformConnectionsStore(documentClient, environment.customerAuthTable),
    protector: platformTokenProtector,
  });
  accountIdentityResolver = createAccountIdentityResolver({ store: customerAuthStore, pepper: environment.customerAuthPepper, previousPepper: environment.customerAuthPreviousPepper });
  const guardedAuthStore = createAccessGuardedCustomerAuthStore(
    customerAuthStore,
    accountAccessReader,
  );
  if (environment.githubApp.enabled) {
    const githubInstallationsTable = process.env.API_GITHUB_INSTALLATIONS_TABLE;
    if (typeof githubInstallationsTable !== "string" || !githubInstallationsTable) throw new Error("API_GITHUB_INSTALLATIONS_TABLE is required when the GitHub App is enabled.");
    githubApp = createGitHubAppService({
      config: environment.githubApp,
      store: createDynamoGitHubStore(documentClient, githubInstallationsTable),
      authStore: customerAuthStore,
      identityResolver: accountIdentityResolver,
      pepper: environment.customerAuthPepper,
    });
  }
  customerAuth = createAccessGuardedCustomerAuthService(createCustomerAuthService({
    store: guardedAuthStore,
    emailGateway: createCustomerEmailGateway(new SESv2Client({}), { sender: environment.customerAuthEmailSender, replyTo: environment.customerAuthEmailReplyTo }),
    pepper: environment.customerAuthPepper,
    previousPepper: environment.customerAuthPreviousPepper,
    siteOrigin: environment.siteOrigin,
    studioAcceptanceOrigin: environment.studioAcceptanceOrigin,
    totpFeatureEnabled: environment.customerTotpEnabled,
    totpProtector,
  }));
}

const guardedService = accountAccess ? createAccessGuardedApiAccessService(service, accountAccess) : service;
const customerAccount = createCustomerAccountService({ store, apiAccessService: guardedService, usageReader });
const accountAccessAdminApplication = accountAccess ? createAccountAccessAdminHandler({ accountAccess, identityResolver: accountIdentityResolver, adminSecret: environment.adminSecret, siteOrigin: environment.siteOrigin }) : undefined;
// One Live Center service instance serves both the customer
// application (below) and the admin console's Balances module.
const liveCenterService = createLiveCenterService({ config: environment.liveCenter });
const adminCustomerApplication = environment.adminCrmEnabled && accountAccess && accountIdentityResolver && customerAuthStoreForAdmin
  ? createAdminCustomerHandler({
      customers: createAdminCustomerService({
        identityResolver: accountIdentityResolver,
        accountAccess,
        apiStore: store,
        authStore: customerAuthStoreForAdmin,
        usageReader,
        crmStore: createDynamoAdminCrmStore(documentClient, { tableName: environment.adminCrmTable, profileIndex: environment.adminCrmProfileIndex }),
        minutesTenantsProvider: () => liveCenterService.getMinutesTenants(),
        // Read-only admin accounting: a dedicated Stripe client
        // over the same secret, used only by the accounting
        // reader (list calls only - it has no write path).
        accountingReader: environment.stripeSecretKey
          ? createStripeAccountingReader({ stripe: new Stripe(environment.stripeSecretKey, { apiVersion: "2026-06-24.dahlia" }) })
          : undefined,
      }),
      operators: createAdminOperatorService({
        identityResolver: accountIdentityResolver,
        authStore: customerAuthStoreForAdmin,
        accountAccess,
        allowlist: environment.adminOperatorEmails,
        totpProtector,
      }),
      adminSecret: environment.adminSecret,
      siteOrigin: environment.siteOrigin,
    })
  : undefined;

let supportAutomation;
if (environment.supportAutomationEnabled) {
  const credentialResolver = createSecretsManagerCredentialResolver(new SecretsManagerClient({}));
  supportAutomation = createSupportAutomationService({
    store: createDynamoSupportAutomationStore(documentClient, environment.supportAutomationTable),
    gmail: createGmailSupportProvider({ credentialResolver }),
    linear: createLinearSupportProvider({ credentialResolver }),
    activationEnabled: environment.supportAutomationActivationEnabled,
  });
}
const supportAutomationApplication = createSupportAutomationApiHandler({
  enabled: environment.supportAutomationEnabled,
  supportAutomation,
  customerAuth,
  siteOrigin: environment.siteOrigin,
});

let stripeGateway;
let subscriptionCheckout;
let elementsCheckout;
let mergeGovernanceCheckout;
let teamContextCheckout;
let teamContextBilling;
let subscriptionPortal;
let subscriptionLifecycle;
let subscriptionManagementApplication;
let subscriptionManagementService;
let verificationPilotCheckout;
let verificationPilot;
let repoFixAuditCheckout;
let repoFixAudit;
if (environment.subscriptionBillingEnabled) {
  const stripe = new Stripe(environment.stripeSecretKey, { apiVersion: "2026-06-24.dahlia" });
  stripeGateway = createStripeSubscriptionGateway(stripe, environment.stripeWebhookSecret);
  subscriptionCheckout = createEmbeddedSubscriptionCheckoutService({ gateway: stripeGateway, apiAccessService: guardedService, priceIds: environment.priceIds, siteOrigin: environment.siteOrigin, enabled: true });
  elementsCheckout = createElementsSubscriptionCheckoutService({ gateway: stripeGateway, apiAccessService: guardedService, priceIds: environment.priceIds, enabled: true });
  mergeGovernanceCheckout = createMergeGovernanceCheckoutService({ gateway: stripeGateway, apiAccessService: guardedService, priceIds: environment.mergeGovernancePriceIds, enabled: true });
  // Team Context Index billing rides the same billing block: the
  // checkout needs only the seat price pointer, while the seat-read /
  // seat-sync bridge additionally needs the MCP billing pair (base
  // URL + token). Each pointer group fails closed on its own surface,
  // exactly like the Merge Governance pilot pointers.
  if (environment.customerAuthTable) {
    const teamContextStore = createDynamoTeamContextStore(documentClient, environment.customerAuthTable);
    teamContextCheckout = createTeamContextCheckoutService({ gateway: stripeGateway, apiAccessService: guardedService, priceId: environment.teamContext.priceId, teamContextStore, enabled: true });
    if (environment.teamContext.mcpBaseUrl && environment.teamContext.mcpBillingToken) {
      teamContextBilling = createTeamContextBillingService({ mcpBaseUrl: environment.teamContext.mcpBaseUrl, mcpBillingToken: environment.teamContext.mcpBillingToken, gateway: stripeGateway, teamContextStore });
    }
  }
  subscriptionPortal = createSubscriptionPortalService({ apiAccessService: guardedService, siteOrigin: environment.siteOrigin, enabled: true });
  subscriptionLifecycle = createSubscriptionLifecycleService({ apiAccessService: service, eventStore: createDynamoSubscriptionEventStore(documentClient, environment.subscriptionEventsTable), gateway: stripeGateway, priceIds: environment.priceIds });
  // Verification Pilot: the checkout service is constructed whenever
  // billing is on and fails closed (503) on its own when the pilot
  // price pointer is absent; the record service exists only when the
  // pilot table pointer is present (see config.js).
  verificationPilotCheckout = createVerificationPilotCheckoutService({ stripe, priceId: environment.verificationPilotPriceId });
  if (environment.verificationPilotTable) {
    verificationPilot = createVerificationPilotService({ pilotStore: createDynamoVerificationPilotStore(documentClient, environment.verificationPilotTable) });
  }
  // Repo Fix Audit: same construction discipline as the pilot -
  // the checkout service exists whenever billing is on and fails
  // closed (503) on its own when the price pointer is absent; the
  // record service exists only when the audit table pointer is
  // present.
  repoFixAuditCheckout = createRepoFixAuditCheckoutService({ stripe, priceId: environment.repoFixAuditPriceId });
  if (environment.repoFixAuditTable) {
    repoFixAudit = createRepoFixAuditService({ auditStore: createDynamoRepoFixAuditStore(documentClient, environment.repoFixAuditTable) });
  }
  statusProbes.billing = async () => { await stripe.balance.retrieve(); return true; };
  subscriptionManagementService = createSubscriptionManagementService({ gateway: stripeGateway, apiAccessService: guardedService, priceIds: environment.priceIds, enabled: true });
  subscriptionManagementApplication = createSubscriptionManagementHandler({
    customerAuth,
    management: subscriptionManagementService,
    siteOrigin: environment.siteOrigin,
    enabled: true,
  });
}

// The repository-connect proxy exists only when the merge-governance
// pilot service is fully configured (base URL + admin token); see
// config.js. Unset pair -> undefined -> the connect routes answer 503.
// The bindings read shares the merge-governance pilot pointers
// (MGOV_PILOT_BASE_URL + MGOV_ADMIN_TOKEN, see config.js): the
// service is constructed unconditionally like Live Center, and
// fails closed with 503 bindings_unavailable until both pointers
// are configured — a partial pair never enables it.
const githubBindings = createGitHubBindingsService({ config: environment.mergeGovernanceService });

const mergeGovernanceConnect = environment.mergeGovernanceService.enabled
  ? createMergeGovernanceConnectService({
      baseUrl: environment.mergeGovernanceService.baseUrl,
      adminToken: environment.mergeGovernanceService.adminToken,
    })
  : undefined;

// Zero-step onboarding (S2): the product connect link exists only
// when the binding secret is configured (see config.js). Unset ->
// undefined -> the connect-link route answers 503
// connect_not_configured, never a half-wired minter. The minter
// also receives the Merge Governance pilot pointers: every minted
// state is anchored upstream as a pending-install intent before
// the link is issued, and an unconfigured pair fails the mint
// closed (see product-connect-link.js).
const productConnectLink = environment.productConnect.enabled
  ? createProductConnectLinkService({
      bindingSecret: environment.productConnect.bindingSecret,
      slug: environment.productConnect.slug,
      mgovBaseUrl: environment.mergeGovernanceService.baseUrl,
      mgovAdminToken: environment.mergeGovernanceService.adminToken,
    })
  : undefined;

const botProtection = environment.turnstileSecretKey
  ? createTurnstileVerifier({ secret: environment.turnstileSecretKey, expectedHostname: new URL(environment.siteOrigin).hostname })
  : undefined;

if (environment.customerAccountsEnabled && environment.customerAuthTable) {
  statusProbes.accountPersistence = async () => {
    await documentClient.send(new GetCommand({ TableName: environment.customerAuthTable, Key: { authKey: "status#probe" } }));
    return true;
  };
}

// Agent talk-back doorway: constructed unconditionally — the module
// itself answers 503 agent_talkback_disabled unless the flag parsed
// in config.js is exactly "true", so a dark doorway is a refused
// doorway, never a half-wired one.
const agentTalkback = createAgentTalkback({ enabled: environment.agentTalkbackEnabled });

// Public CI bill check: constructed unconditionally - the
// module itself answers 503 ci_bill_check_disabled unless the
// flag parsed in config.js is exactly "true", so a dark doorway
// is a refused doorway, never a half-wired one.
const ciBillCheck = createCiBillCheck({ enabled: environment.ciBillCheckEnabled });

// Public repo security scan: constructed unconditionally - the
// module itself answers 503 security_scan_disabled unless the
// flag parsed in config.js is exactly "true", so a dark doorway
// is a refused doorway, never a half-wired one.
const repoSecurityScan = createRepoSecurityScan({ enabled: environment.securityScanEnabled });

const application = createApiAccessHandler({
  service: guardedService,
  enabled: environment.enabled,
  adminSecret: environment.adminSecret,
  siteOrigin: environment.siteOrigin,
  studioAcceptanceOrigin: environment.studioAcceptanceOrigin,
  customerAccountsEnabled: environment.customerAccountsEnabled,
  customerTotpEnabled: environment.customerTotpEnabled,
  customerAuth,
  customerAccount,
  subscriptionBillingEnabled: environment.subscriptionBillingEnabled,
  subscriptionCheckout,
  elementsCheckout,
  mergeGovernanceCheckout,
  teamContextCheckout,
  teamContextBilling,
  teamContextSyncSecret: environment.teamContext.syncSecret,
  mergeGovernanceConnect,
  productConnectLink,
  liveCenter: liveCenterService,
  agUiPilotEnabled: environment.agUiPilotEnabled,
  githubBindings,
  platformConnections,
  subscriptionPortal,
  subscriptionLifecycle,
  stripeGateway,
  verificationPilotCheckout,
  verificationPilot,
  repoFixAuditCheckout,
  repoFixAudit,
  botProtection,
  githubApp,
  publicStatusReader: () => publicStatusStore.readSnapshot(),
  runTelemetry,
  agentTalkback,
  ciBillCheck,
  repoSecurityScan,
  statusProbes,
});

// Level 3 agent actions (design §2, §6): delegated tokens, the
// authenticated /agent/actions endpoint, and the account holder's
// plan-purchase approvals. Constructed only when customer accounts
// exist; the handler itself answers 503 agent_actions_disabled
// while the AGENT_ACTIONS_ENABLED flag is off, and the service
// fails closed when the runners pointers are not configured.
const agentActionsService = environment.customerAccountsEnabled
  ? createAgentActionsService({
      store: createDynamoAgentActionsStore(documentClient, environment.customerAuthTable),
      pepper: environment.customerAuthPepper,
      runnersBaseUrl: environment.liveCenter?.minutesBaseUrl,
      runnersAdminToken: environment.liveCenter?.minutesAdminToken,
      elementsCheckout: elementsCheckout ?? null,
      subscriptionManagement: subscriptionManagementService ?? null,
      subscriptionAccount: async (accountId) => guardedService.getSubscriptionAccount(accountId),
      accountEmail: async (accountId) => (await guardedService.getSubscriptionAccount(accountId))?.email ?? null,
      enabled: environment.agentActionsEnabled,
      opsEnabled: environment.agentOpsEnabled,
    })
  : null;
const agentActionsApplication = createAgentActionsHandler({
  service: agentActionsService ?? {
    requireEnabled() { throw new Error("Agent actions are unavailable."); },
  },
  customerAuth,
  siteOrigin: environment.siteOrigin,
  enabled: Boolean(agentActionsService) && environment.agentActionsEnabled,
});

const studioWorkspaceApplication = createStudioWorkspaceHandler({
  enabled: environment.enabled && environment.customerAccountsEnabled, customerAuth, siteOrigin: environment.siteOrigin,
  studioAcceptanceOrigin: environment.studioAcceptanceOrigin,
  store: environment.customerAccountsEnabled ? createStudioWorkspaceStore(documentClient, environment.customerAuthTable) : undefined,
});

export async function handler(event) {
  const path = (event?.rawPath ?? "/").replace(/\/$/, "") || "/";
  if (path === "/customer/studio/workspace") return studioWorkspaceApplication(event);
  if (path.includes("/customer/support-automation")) return supportAutomationApplication(event);
  if (path.endsWith("/internal/accounts/access") && accountAccessAdminApplication) return accountAccessAdminApplication(event);
  if ((path.includes("/internal/admin/customers") || path.includes("/internal/admin/accounts") || path.includes("/internal/admin/balances") || path.includes("/internal/admin/accounting") || path.includes("/internal/admin/session")) && adminCustomerApplication) return adminCustomerApplication(event);
  if (path.endsWith("/customer/subscriptions/portal") && event?.body && subscriptionManagementApplication) return subscriptionManagementApplication(event);
  if (path === "/agent/actions" || path.startsWith("/customer/agent-tokens") || path.startsWith("/customer/agent-plan-purchases")) return agentActionsApplication(event);
  return application(event);
}

export async function supportAutomationWorker() {
  if (!supportAutomation) return { activationEnabled: false, accounts: [] };
  return supportAutomation.processTick(10);
}
