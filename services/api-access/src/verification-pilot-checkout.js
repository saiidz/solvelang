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
      operation: "verification_pilot_checkout_session_create",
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

function pilotMetadata({ email, repo }) {
  return {
    solvelang_product: VERIFICATION_PILOT_PRODUCT,
    pilot_email: email,
    ...(repo ? { pilot_repo: repo } : {}),
    pilot_total_cents: String(VERIFICATION_PILOT_TOTAL_CENTS),
    pilot_deposit_cents: String(VERIFICATION_PILOT_DEPOSIT_CENTS),
    pilot_balance_due_cents: String(VERIFICATION_PILOT_BALANCE_DUE_CENTS),
    pilot_credit_on_conversion_cents: String(VERIFICATION_PILOT_CREDIT_ON_CONVERSION_CENTS),
  };
}

// The Stripe calls live in this service (prices.retrieve +
// checkout.sessions.create) rather than in stripe-subscriptions.js:
// that gateway is the subscription gateway, and a one-time pilot
// payment is not a subscription shape.
export function createVerificationPilotCheckoutService({ stripe, priceId, siteOrigin, logger = console }) {
  if (!stripe?.prices?.retrieve || !stripe?.checkout?.sessions?.create) {
    throw new Error("Stripe client is required.");
  }
  if (typeof siteOrigin !== "string" || !/^https:\/\//.test(siteOrigin)) throw new Error("HTTPS site origin is required.");
  // Optional-config discipline (see config.js): an absent or malformed
  // price pointer leaves only this checkout dark (503), never the API.
  const configuredPriceId = typeof priceId === "string" && /^price_[A-Za-z0-9]+$/.test(priceId) ? priceId : undefined;

  return {
    async createCheckout(input) {
      if (!configuredPriceId) {
        throw new ApiAccessError(503, "verification_pilot_checkout_disabled", "Verification Pilot checkout is not enabled.");
      }
      const email = cleanEmail(input?.email);
      const repo = cleanRepo(input?.repo);
      const metadata = pilotMetadata({ email, repo });

      // The deposit line item is price_data against the product that
      // owns the configured $900 pilot price: the configured price is
      // the catalog anchor (its product carries the
      // solvelang_product=verification_pilot marker), while the
      // amount actually charged now is the $450 deposit.
      let price;
      try {
        price = await stripe.prices.retrieve(configuredPriceId);
      } catch (error) {
        logPilotFailure(logger, error);
        throw error;
      }
      const productId = typeof price?.product === "string" ? price.product : price?.product?.id;
      if (typeof productId !== "string" || !/^prod_[A-Za-z0-9]+$/.test(productId)) {
        throw new ApiAccessError(503, "verification_pilot_price_unavailable", "Verification Pilot pricing is not configured.");
      }

      let session;
      try {
        session = await stripe.checkout.sessions.create({
          mode: "payment",
          ui_mode: "embedded_page",
          redirect_on_completion: "if_required",
          customer_email: email,
          line_items: [{
            price_data: {
              currency: "usd",
              unit_amount: VERIFICATION_PILOT_DEPOSIT_CENTS,
              product: productId,
            },
            quantity: 1,
          }],
          payment_intent_data: { metadata },
          metadata,
          return_url: `${siteOrigin}/verification/pilot/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        });
      } catch (error) {
        logPilotFailure(logger, error);
        throw error;
      }
      if (!session?.id || typeof session.client_secret !== "string" || !session.client_secret) {
        throw new ApiAccessError(502, "stripe_checkout_unavailable", "Verification Pilot checkout is temporarily unavailable.");
      }
      return { sessionId: session.id, clientSecret: session.client_secret };
    },
  };
}

function objectId(value) {
  if (typeof value === "string" && value) return value;
  if (value && typeof value.id === "string" && value.id) return value.id;
  return null;
}

// Webhook + operator-read side of the pilot. The checkout.session
// branch lives here (not in subscriptions.js) because a pilot is a
// one-time payment, not a subscription: the subscription lifecycle
// acknowledges and skips these events, and this service is the only
// writer of pilot records.
export function createVerificationPilotService({ pilotStore, now = Date.now }) {
  if (!pilotStore
    || typeof pilotStore.putPilotIfAbsent !== "function"
    || typeof pilotStore.getPilot !== "function"
    || typeof pilotStore.listPilots !== "function") {
    throw new Error("Verification pilot store is required.");
  }
  if (typeof now !== "function") throw new Error("Verification pilot clock is required.");

  return {
    async processEvent(event) {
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
      const timestamp = new Date(now()).toISOString();
      const record = {
        pilotId: sessionId,
        email,
        repo: typeof metadata.pilot_repo === "string" && metadata.pilot_repo ? metadata.pilot_repo : null,
        status: "deposit_paid",
        depositPaidCents: VERIFICATION_PILOT_DEPOSIT_CENTS,
        totalCents: VERIFICATION_PILOT_TOTAL_CENTS,
        balanceDueCents: VERIFICATION_PILOT_BALANCE_DUE_CENTS,
        creditOnConversionCents: VERIFICATION_PILOT_CREDIT_ON_CONVERSION_CENTS,
        stripeCustomerId: objectId(session.customer),
        stripePaymentIntentId: objectId(session.payment_intent),
        stripeCheckoutSessionId: sessionId,
        balancePaidCents: 0,
        converted: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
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
