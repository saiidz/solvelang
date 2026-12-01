import { ApiAccessError } from "./service.js";

// Repo Fix Audit (owner build GO, Nov 30, 2026): a one-time,
// fixed-price audit of one repository — a graded report of every
// recipe finding plus one fix PR with the deterministic autofixes
// applied. Sold concierge-first: an operator runs the audit by hand
// behind the scenes; this module is the payment leg only.
//
// Shape: the Verification Pilot pattern cloned for a single upfront
// charge — $399 today, in full (the approved band is $299–499; the
// amount lives in exactly one constant here and one Stripe price).
// There is deliberately NO deposit/balance split and NO
// pay-on-green capture: no SolveLang flow does manual capture
// today, and this checkout does not fake it. The charge is a plain
// PaymentIntent created behind login on SolveLang's own page and
// confirmed through Stripe's Payment Element — never a
// Stripe-hosted redirect.
//
// Scope honesty (B5) is part of the product definition, mirrored on
// the sales page: the autofixes are the four deterministic classes
// (license headers, import organization, lint formatting,
// error-message wording); security, dependency and code-review
// findings are reported, never auto-fixed; coverage is JS/TS-shaped.
export const REPO_FIX_AUDIT_PRODUCT = "repo_fix_audit";
export const REPO_FIX_AUDIT_PRICE_CENTS = 39_900;

const STRIPE_ERROR_TYPES = new Set([
  "StripeInvalidRequestError", "StripeAuthenticationError", "StripePermissionError",
  "StripeAPIError", "StripeConnectionError", "StripeRateLimitError", "StripeIdempotencyError", "StripeCardError",
]);
const STRIPE_ERROR_CODES = new Set([
  "parameter_invalid_enum", "parameter_missing", "parameter_unknown", "parameters_exclusive",
  "url_invalid", "resource_missing", "api_key_expired", "account_invalid", "secret_key_required",
  "testmode_charges_only", "livemode_mismatch", "rate_limit", "idempotency_key_in_use",
]);

function logAuditFailure(logger, error) {
  try {
    const record = {
      type: "stripe_checkout_error",
      operation: "repo_fix_audit_payment_intent_create",
      stripeType: STRIPE_ERROR_TYPES.has(error?.type) ? error.type : "unknown",
    };
    if (STRIPE_ERROR_CODES.has(error?.code)) record.stripeCode = error.code;
    if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode <= 599) {
      record.statusCode = error.statusCode;
    }
    if (typeof error?.requestId === "string" && /^req_[A-Za-z0-9]{1,64}$/.test(error.requestId)) {
      record.stripeRequestId = error.requestId;
    }
    logger.error(record);
  } catch {
    // Diagnostics must not replace the original failure.
  }
}

function cleanText(value, label, maximum = 254) {
  if (typeof value !== "string") throw new ApiAccessError(400, "invalid_repo_fix_audit_checkout", `${label} is invalid.`);
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maximum || /[\u0000-\u001f\u007f]/.test(cleaned)) {
    throw new ApiAccessError(400, "invalid_repo_fix_audit_checkout", `${label} is invalid.`);
  }
  return cleaned;
}

function cleanEmail(value) {
  const email = cleanText(value, "Audit email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiAccessError(400, "invalid_repo_fix_audit_checkout", "Audit email is invalid.");
  }
  return email;
}

function cleanRepo(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const repo = cleanText(value, "Audit repository", 200);
  if (!/^[A-Za-z0-9._/-]+$/.test(repo) || repo.includes("..")) {
    throw new ApiAccessError(400, "invalid_repo_fix_audit_checkout", "Audit repository is invalid.");
  }
  return repo;
}

function cleanAccountId(value) {
  const accountId = cleanText(value, "Audit account ID", 200);
  if (!/^[A-Za-z0-9_.:-]+$/.test(accountId)) {
    throw new ApiAccessError(400, "invalid_repo_fix_audit_checkout", "Audit account ID is invalid.");
  }
  return accountId;
}

function cleanRequestId(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const requestId = cleanText(value, "Audit checkout request ID", 200);
  if (!/^[A-Za-z0-9_.:-]+$/.test(requestId)) {
    throw new ApiAccessError(400, "invalid_repo_fix_audit_checkout", "Audit checkout request ID is invalid.");
  }
  return requestId;
}

function cleanCustomerId(value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !/^cus_[A-Za-z0-9_]+$/.test(value)) {
    throw new ApiAccessError(400, "invalid_repo_fix_audit_checkout", "Audit customer ID is invalid.");
  }
  return value;
}

function auditMetadata({ email, repo, accountId }) {
  return {
    solvelang_product: REPO_FIX_AUDIT_PRODUCT,
    audit_email: email,
    audit_account_id: accountId,
    ...(repo ? { audit_repo: repo } : {}),
    audit_price_cents: String(REPO_FIX_AUDIT_PRICE_CENTS),
  };
}

// The Stripe call lives in this service (paymentIntents.create) for
// the same reason as the pilot's: a one-time payment is not a
// subscription shape, so it does not ride the subscription gateway.
export function createRepoFixAuditCheckoutService({ stripe, priceId, logger = console }) {
  if (!stripe?.paymentIntents?.create) {
    throw new Error("Stripe client is required.");
  }
  // Optional-config discipline (see config.js): an absent or
  // malformed price pointer leaves only this checkout dark (503),
  // never the API.
  const configuredPriceId = typeof priceId === "string" && /^price_[A-Za-z0-9]+$/.test(priceId) ? priceId : undefined;

  return {
    async createCheckout(input) {
      if (!configuredPriceId) {
        throw new ApiAccessError(503, "repo_fix_audit_checkout_disabled", "Repo Fix Audit checkout is not enabled.");
      }
      const accountId = cleanAccountId(input?.accountId);
      const email = cleanEmail(input?.email);
      const repo = cleanRepo(input?.repo);
      const customerId = cleanCustomerId(input?.customerId);
      const requestId = cleanRequestId(input?.requestId);
      const metadata = auditMetadata({ email, repo, accountId });

      let paymentIntent;
      try {
        paymentIntent = await stripe.paymentIntents.create({
          amount: REPO_FIX_AUDIT_PRICE_CENTS,
          currency: "usd",
          metadata,
          receipt_email: email,
          automatic_payment_methods: { enabled: true },
          ...(customerId ? { customer: customerId } : {}),
        }, requestId ? { idempotencyKey: `repo-fix-audit-${accountId}-${requestId}` } : undefined);
      } catch (error) {
        logAuditFailure(logger, error);
        throw error;
      }
      if (!paymentIntent?.id || typeof paymentIntent.client_secret !== "string" || !paymentIntent.client_secret) {
        throw new ApiAccessError(502, "stripe_checkout_unavailable", "Repo Fix Audit checkout is temporarily unavailable.");
      }
      return { paymentIntentId: paymentIntent.id, clientSecret: paymentIntent.client_secret };
    },
  };
}

function objectId(value) {
  if (typeof value === "string" && value) return value;
  if (value && typeof value.id === "string" && value.id) return value.id;
  return null;
}

// Webhook + operator-read side. The audit is embedded-only — there
// is no Checkout Session shape for it anywhere — so the single
// branch is payment_intent.succeeded, gated on the product metadata
// key AND the exact amount received: a succeeded intent for any
// other amount is ignored, never recorded as a paid audit.
export function createRepoFixAuditService({ auditStore, now = Date.now }) {
  if (!auditStore
    || typeof auditStore.putAuditIfAbsent !== "function"
    || typeof auditStore.getAudit !== "function"
    || typeof auditStore.listAudits !== "function") {
    throw new Error("Repo fix audit store is required.");
  }
  if (typeof now !== "function") throw new Error("Repo fix audit clock is required.");

  return {
    async processEvent(event) {
      if (event?.type !== "payment_intent.succeeded") return { handled: false, duplicate: false };
      const paymentIntent = event?.data?.object;
      const metadata = paymentIntent?.metadata ?? {};
      if (metadata.solvelang_product !== REPO_FIX_AUDIT_PRODUCT) return { handled: false, duplicate: false };
      if (paymentIntent.status !== "succeeded" || paymentIntent.amount_received !== REPO_FIX_AUDIT_PRICE_CENTS) {
        return { handled: false, duplicate: false, ignored: "repo-fix-audit-unpaid" };
      }
      const paymentIntentId = objectId(paymentIntent.id ?? paymentIntent);
      if (!paymentIntentId) throw new ApiAccessError(400, "invalid_repo_fix_audit_event", "Repo Fix Audit event is invalid.");
      const email = typeof metadata.audit_email === "string" && metadata.audit_email
        ? metadata.audit_email
        : (typeof paymentIntent.receipt_email === "string" ? paymentIntent.receipt_email : null);
      if (!email) throw new ApiAccessError(400, "invalid_repo_fix_audit_event", "Repo Fix Audit event is invalid.");
      const timestamp = new Date(now()).toISOString();
      const record = {
        auditId: paymentIntentId,
        email,
        accountId: typeof metadata.audit_account_id === "string" && metadata.audit_account_id ? metadata.audit_account_id : null,
        repo: typeof metadata.audit_repo === "string" && metadata.audit_repo ? metadata.audit_repo : null,
        status: "paid",
        pricePaidCents: REPO_FIX_AUDIT_PRICE_CENTS,
        stripeCustomerId: objectId(paymentIntent.customer),
        stripePaymentIntentId: paymentIntentId,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      const outcome = await auditStore.putAuditIfAbsent(record);
      return { handled: true, duplicate: outcome === "duplicate" };
    },

    async listAudits() {
      return { audits: await auditStore.listAudits() };
    },

    async getAudit(auditId) {
      const audit = await auditStore.getAudit(cleanText(auditId, "Repo fix audit ID", 200));
      if (!audit) throw new ApiAccessError(404, "repo_fix_audit_not_found", "Repo Fix Audit was not found.");
      return { audit };
    },
  };
}
