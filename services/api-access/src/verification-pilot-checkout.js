import { ApiAccessError } from "./service.js";

// Verification Pilot (owner decision, Nov 29, 2026): a small embedded
// checkout on SolveLang's own page for a fixed pilot engagement —
// $900 total, $450 deposit now, $450 balance on delivery (collected
// later by an operator; nothing here charges the balance), and the
// full $900 credited if the customer converts (applied later by an
// operator; nothing here creates subscription credit). The pilot is
// report-only, 2 weeks, up to 200 checks. The $100/$200/$400
// subscription ladder is deliberately NOT wired here.
export const VERIFICATION_PILOT_PRODUCT = "verification_pilot";
export const VERIFICATION_PILOT_TOTAL_CENTS = 90_000;
export const VERIFICATION_PILOT_DEPOSIT_CENTS = 45_000;
export const VERIFICATION_PILOT_BALANCE_DUE_CENTS = 45_000;
export const VERIFICATION_PILOT_CREDIT_ON_CONVERSION_CENTS = 90_000;

const STRIPE_ERROR_TYPES = new Set([
  "StripeInvalidRequestError", "StripeAuthenticationError", "StripePermissionError",
  "StripeAPIError", "StripeConnectionError", "StripeRateLimitError", "StripeIdempotencyError", "StripeCardError",
]);
const STRIPE_ERROR_CODES = new Set([
  "parameter_invalid_enum", "parameter_missing", "parameter_unknown", "parameters_exclusive",
  "url_invalid", "resource_missing", "api_key_expired", "account_invalid", "secret_key_required",
  "testmode_charges_only", "livemode_mismatch", "rate_limit", "idempotency_key_in_use",
]);

function logPilotFailure(logger, error) {
  try {
    const record = {
      type: "stripe_checkout_error",
      operation: "verification_pilot_payment_intent_create",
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
  if (typeof value !== "string") throw new ApiAccessError(400, "invalid_verification_pilot_checkout", `${label} is invalid.`);
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maximum || /[\u0000-\u001f\u007f]/.test(cleaned)) {
    throw new ApiAccessError(400, "invalid_verification_pilot_checkout", `${label} is invalid.`);
  }
  return cleaned;
}

function cleanEmail(value) {
  const email = cleanText(value, "Pilot email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiAccessError(400, "invalid_verification_pilot_checkout", "Pilot email is invalid.");
  }
  return email;
}

function cleanRepo(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const repo = cleanText(value, "Pilot repository", 200);
  if (!/^[A-Za-z0-9._/-]+$/.test(repo) || repo.includes("..")) {
    throw new ApiAccessError(400, "invalid_verification_pilot_checkout", "Pilot repository is invalid.");
  }
  return repo;
}

function cleanAccountId(value) {
  const accountId = cleanText(value, "Pilot account ID", 200);
  if (!/^[A-Za-z0-9_.:-]+$/.test(accountId)) {
    throw new ApiAccessError(400, "invalid_verification_pilot_checkout", "Pilot account ID is invalid.");
  }
  return accountId;
}

function cleanRequestId(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const requestId = cleanText(value, "Pilot checkout request ID", 200);
  if (!/^[A-Za-z0-9_.:-]+$/.test(requestId)) {
    throw new ApiAccessError(400, "invalid_verification_pilot_checkout", "Pilot checkout request ID is invalid.");
  }
  return requestId;
}

function cleanCustomerId(value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !/^cus_[A-Za-z0-9_]+$/.test(value)) {
    throw new ApiAccessError(400, "invalid_verification_pilot_checkout", "Pilot customer ID is invalid.");
  }
  return value;
}

function pilotMetadata({ email, repo, accountId }) {
  return {
    solvelang_product: VERIFICATION_PILOT_PRODUCT,
    pilot_email: email,
    pilot_account_id: accountId,
    ...(repo ? { pilot_repo: repo } : {}),
    pilot_total_cents: String(VERIFICATION_PILOT_TOTAL_CENTS),
    pilot_deposit_cents: String(VERIFICATION_PILOT_DEPOSIT_CENTS),
    pilot_balance_due_cents: String(VERIFICATION_PILOT_BALANCE_DUE_CENTS),
    pilot_credit_on_conversion_cents: String(VERIFICATION_PILOT_CREDIT_ON_CONVERSION_CENTS),
  };
}

// The Stripe call lives in this service (paymentIntents.create)
// rather than in stripe-subscriptions.js: that gateway is the
// subscription gateway, and a one-time pilot payment is not a
// subscription shape. The pilot now follows the same Payment Element
// pattern as every other SolveLang checkout: a session-gated route
// creates a PaymentIntent for the $450 deposit and the site mounts
// Stripe's Payment Element with its client secret.
export function createVerificationPilotCheckoutService({ stripe, priceId, logger = console }) {
  if (!stripe?.paymentIntents?.create) {
    throw new Error("Stripe client is required.");
  }
  // Optional-config discipline (see config.js): an absent or malformed
  // price pointer leaves only this checkout dark (503), never the API.
  const configuredPriceId = typeof priceId === "string" && /^price_[A-Za-z0-9]+$/.test(priceId) ? priceId : undefined;

  return {
    async createCheckout(input) {
      if (!configuredPriceId) {
        throw new ApiAccessError(503, "verification_pilot_checkout_disabled", "Verification Pilot checkout is not enabled.");
      }
      const accountId = cleanAccountId(input?.accountId);
      const email = cleanEmail(input?.email);
      const repo = cleanRepo(input?.repo);
      const customerId = cleanCustomerId(input?.customerId);
      const requestId = cleanRequestId(input?.requestId);
      const metadata = pilotMetadata({ email, repo, accountId });

      let paymentIntent;
      try {
        paymentIntent = await stripe.paymentIntents.create({
          amount: VERIFICATION_PILOT_DEPOSIT_CENTS,
          currency: "usd",
          metadata,
          receipt_email: email,
          automatic_payment_methods: { enabled: true },
          ...(customerId ? { customer: customerId } : {}),
        }, requestId ? { idempotencyKey: `verification-pilot-${accountId}-${requestId}` } : undefined);
      } catch (error) {
        logPilotFailure(logger, error);
        throw error;
      }
      if (!paymentIntent?.id || typeof paymentIntent.client_secret !== "string" || !paymentIntent.client_secret) {
        throw new ApiAccessError(502, "stripe_checkout_unavailable", "Verification Pilot checkout is temporarily unavailable.");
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

// Webhook + operator-read side of the pilot. The payment_intent and
// checkout.session branches live here (not in subscriptions.js)
// because a pilot is a one-time payment, not a subscription: the
// subscription lifecycle acknowledges and skips these events, and
// this service is the only writer of pilot records.
export function createVerificationPilotService({ pilotStore, now = Date.now }) {
  if (!pilotStore
    || typeof pilotStore.putPilotIfAbsent !== "function"
    || typeof pilotStore.getPilot !== "function"
    || typeof pilotStore.listPilots !== "function") {
    throw new Error("Verification pilot store is required.");
  }
  if (typeof now !== "function") throw new Error("Verification pilot clock is required.");

  function buildPilotRecord({ pilotId, email, accountId, repo, stripeCustomerId, stripePaymentIntentId, stripeCheckoutSessionId }) {
    const timestamp = new Date(now()).toISOString();
    return {
      pilotId,
      email,
      accountId: accountId ?? null,
      repo: repo ?? null,
      status: "deposit_paid",
      depositPaidCents: VERIFICATION_PILOT_DEPOSIT_CENTS,
      totalCents: VERIFICATION_PILOT_TOTAL_CENTS,
      balanceDueCents: VERIFICATION_PILOT_BALANCE_DUE_CENTS,
      creditOnConversionCents: VERIFICATION_PILOT_CREDIT_ON_CONVERSION_CENTS,
      stripeCustomerId: stripeCustomerId ?? null,
      stripePaymentIntentId: stripePaymentIntentId ?? null,
      stripeCheckoutSessionId: stripeCheckoutSessionId ?? null,
      balancePaidCents: 0,
      converted: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  }

  return {
    async processEvent(event) {
      if (event?.type === "payment_intent.succeeded") {
        const paymentIntent = event?.data?.object;
        const metadata = paymentIntent?.metadata ?? {};
        if (metadata.solvelang_product !== VERIFICATION_PILOT_PRODUCT) return { handled: false, duplicate: false };
        if (paymentIntent.status !== "succeeded" || paymentIntent.amount_received !== VERIFICATION_PILOT_DEPOSIT_CENTS) {
          return { handled: false, duplicate: false, ignored: "verification-pilot-unpaid" };
        }
        const paymentIntentId = objectId(paymentIntent.id ?? paymentIntent);
        if (!paymentIntentId) throw new ApiAccessError(400, "invalid_verification_pilot_event", "Verification Pilot event is invalid.");
        const email = typeof metadata.pilot_email === "string" && metadata.pilot_email
          ? metadata.pilot_email
          : (typeof paymentIntent.receipt_email === "string" ? paymentIntent.receipt_email : null);
        if (!email) throw new ApiAccessError(400, "invalid_verification_pilot_event", "Verification Pilot event is invalid.");
        const record = buildPilotRecord({
          pilotId: paymentIntentId,
          email,
          accountId: typeof metadata.pilot_account_id === "string" && metadata.pilot_account_id ? metadata.pilot_account_id : null,
          repo: typeof metadata.pilot_repo === "string" && metadata.pilot_repo ? metadata.pilot_repo : null,
          stripeCustomerId: objectId(paymentIntent.customer),
          stripePaymentIntentId: paymentIntentId,
          stripeCheckoutSessionId: null,
        });
        const outcome = await pilotStore.putPilotIfAbsent(record);
        return { handled: true, duplicate: outcome === "duplicate" };
      }
      if (event?.type !== "checkout.session.completed") return { handled: false, duplicate: false };
      const session = event?.data?.object;
      const metadata = session?.metadata ?? {};
      if (metadata.solvelang_product !== VERIFICATION_PILOT_PRODUCT) return { handled: false, duplicate: false };
      if (session.payment_status !== "paid") return { handled: false, duplicate: false, ignored: "verification-pilot-unpaid" };
      const sessionId = objectId(session.id ?? session);
      if (!sessionId) throw new ApiAccessError(400, "invalid_verification_pilot_event", "Verification Pilot event is invalid.");
      const email = typeof metadata.pilot_email === "string" && metadata.pilot_email
        ? metadata.pilot_email
        : (typeof session.customer_email === "string" ? session.customer_email : null);
      if (!email) throw new ApiAccessError(400, "invalid_verification_pilot_event", "Verification Pilot event is invalid.");
      const record = buildPilotRecord({
        pilotId: sessionId,
        email,
        accountId: typeof metadata.pilot_account_id === "string" && metadata.pilot_account_id ? metadata.pilot_account_id : null,
        repo: typeof metadata.pilot_repo === "string" && metadata.pilot_repo ? metadata.pilot_repo : null,
        stripeCustomerId: objectId(session.customer),
        stripePaymentIntentId: objectId(session.payment_intent),
        stripeCheckoutSessionId: sessionId,
      });
      const outcome = await pilotStore.putPilotIfAbsent(record);
      return { handled: true, duplicate: outcome === "duplicate" };
    },

    async listPilots() {
      return { pilots: await pilotStore.listPilots() };
    },

    async getPilot(pilotId) {
      const pilot = await pilotStore.getPilot(cleanText(pilotId, "Verification pilot ID", 200));
      if (!pilot) throw new ApiAccessError(404, "verification_pilot_not_found", "Verification Pilot was not found.");
      return { pilot };
    },
  };
}
