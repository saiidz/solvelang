import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createApiAccessHandler } from "../src/api-handler.js";
import { parseApiAccessEnvironment } from "../src/config.js";
import {
  VERIFICATION_PILOT_PRODUCT,
  createVerificationPilotCheckoutService,
  createVerificationPilotService,
} from "../src/verification-pilot-checkout.js";
import { createDynamoVerificationPilotStore } from "../src/verification-pilot-store.js";

const adminSecret = "a".repeat(40);
const siteOrigin = "https://www.solve-lang.com";

// --- fakes ---------------------------------------------------------------

function fakeStripe({ priceProduct = "prod_pilot", session } = {}) {
  const calls = { retrieve: [], create: [] };
  return {
    calls,
    prices: {
      async retrieve(priceId) {
        calls.retrieve.push(priceId);
        return { id: priceId, product: priceProduct };
      },
    },
    checkout: {
      sessions: {
        async create(params) {
          calls.create.push(params);
          return session ?? { id: "cs_test_pilot_1", client_secret: "cs_test_pilot_1_secret_x" };
        },
      },
    },
  };
}

class FakeDocumentClient {
  constructor() { this.items = new Map(); }
  async send(command) {
    const input = command.input;
    if (command.constructor.name === "PutCommand") {
      if (this.items.has(input.Item.pilotId)) {
        throw Object.assign(new Error("duplicate"), { name: "ConditionalCheckFailedException" });
      }
      this.items.set(input.Item.pilotId, input.Item);
      return {};
    }
    if (command.constructor.name === "GetCommand") {
      return { Item: this.items.get(input.Key.pilotId) };
    }
    if (command.constructor.name === "ScanCommand") {
      return { Items: [...this.items.values()] };
    }
    throw new Error(`unexpected command ${command.constructor.name}`);
  }
}

function pilotStore() {
  const client = new FakeDocumentClient();
  return { client, store: createDynamoVerificationPilotStore(client, "pilots") };
}

function baseEnvironment(overrides = {}) {
  return {
    API_KEY_PEPPER: "p".repeat(40),
    API_ACCOUNTS_TABLE: "accounts",
    API_KEYS_TABLE: "keys",
    API_USAGE_TABLE: "usage",
    API_USAGE_IDEMPOTENCY_TABLE: "usage-idempotency",
    API_SUBSCRIPTION_EVENTS_TABLE: "events",
    API_ACCESS_ADMIN_SECRET: adminSecret,
    SITE_ORIGIN: siteOrigin,
    ...overrides,
  };
}

// --- config ---------------------------------------------------------------

test("pilot config pointers are optional and parsed independently", () => {
  const bare = parseApiAccessEnvironment(baseEnvironment());
  assert.equal(bare.verificationPilotPriceId, undefined);
  assert.equal(bare.verificationPilotTable, undefined);
  const wired = parseApiAccessEnvironment(baseEnvironment({
    STRIPE_VERIFICATION_PILOT_PRICE_ID: "price_123",
    VERIFICATION_PILOT_TABLE: "pilots",
  }));
  assert.equal(wired.verificationPilotPriceId, "price_123");
  assert.equal(wired.verificationPilotTable, "pilots");
});

// --- checkout service -----------------------------------------------------

test("checkout is disabled (503) when the pilot price is not configured", async () => {
  const service = createVerificationPilotCheckoutService({ stripe: fakeStripe(), priceId: undefined, siteOrigin });
  await assert.rejects(
    () => service.createCheckout({ email: "buyer@example.com" }),
    (error) => error.statusCode === 503 && error.code === "verification_pilot_checkout_disabled",
  );
});

test("checkout creates the exact embedded deposit session shape", async () => {
  const stripe = fakeStripe();
  const service = createVerificationPilotCheckoutService({ stripe, priceId: "price_pilot900", siteOrigin, logger: { error() {} } });
  const result = await service.createCheckout({ email: "Buyer@Example.com", repo: "acme/widgets" });
  assert.deepEqual(result, { sessionId: "cs_test_pilot_1", clientSecret: "cs_test_pilot_1_secret_x" });
  assert.deepEqual(stripe.calls.retrieve, ["price_pilot900"]);
  assert.equal(stripe.calls.create.length, 1);
  const params = stripe.calls.create[0];
  assert.equal(params.mode, "payment");
  assert.equal(params.ui_mode, "embedded_page");
  assert.equal(params.redirect_on_completion, "if_required");
  assert.equal(params.customer_email, "buyer@example.com");
  assert.deepEqual(params.line_items, [{
    price_data: { currency: "usd", unit_amount: 45000, product: "prod_pilot" },
    quantity: 1,
  }]);
  const expectedMetadata = {
    solvelang_product: "verification_pilot",
    pilot_email: "buyer@example.com",
    pilot_repo: "acme/widgets",
    pilot_total_cents: "90000",
    pilot_deposit_cents: "45000",
    pilot_balance_due_cents: "45000",
    pilot_credit_on_conversion_cents: "90000",
  };
  assert.deepEqual(params.metadata, expectedMetadata);
  assert.deepEqual(params.payment_intent_data.metadata, expectedMetadata);
  assert.equal(params.return_url, `${siteOrigin}/verification/pilot/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
});

test("checkout omits pilot_repo metadata when no repo is given and rejects bad emails", async () => {
  const stripe = fakeStripe();
  const service = createVerificationPilotCheckoutService({ stripe, priceId: "price_pilot900", siteOrigin, logger: { error() {} } });
  await service.createCheckout({ email: "buyer@example.com" });
  assert.equal("pilot_repo" in stripe.calls.create[0].metadata, false);
  await assert.rejects(() => service.createCheckout({ email: "not-an-email" }), (error) => error.statusCode === 400);
  await assert.rejects(() => service.createCheckout({ email: "buyer@example.com", repo: "bad repo!" }), (error) => error.statusCode === 400);
});

// --- store ----------------------------------------------------------------

test("pilot store writes once, reads back, and lists newest first", async () => {
  const { store } = pilotStore();
  const older = { pilotId: "cs_1", email: "a@example.com", createdAt: "2026-11-29T10:00:00.000Z" };
  const newer = { pilotId: "cs_2", email: "b@example.com", createdAt: "2026-11-29T11:00:00.000Z" };
  assert.equal(await store.putPilotIfAbsent(older), "created");
  assert.equal(await store.putPilotIfAbsent(older), "duplicate");
  assert.equal(await store.putPilotIfAbsent(newer), "created");
  assert.deepEqual(await store.getPilot("cs_1"), older);
  assert.deepEqual((await store.listPilots()).map((item) => item.pilotId), ["cs_2", "cs_1"]);
});

// --- webhook lifecycle ----------------------------------------------------

function completedEvent(overrides = {}) {
  return {
    id: "evt_pilot_1",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_pilot_1",
        payment_status: "paid",
        customer: "cus_123",
        customer_email: "buyer@example.com",
        payment_intent: "pi_123",
        metadata: {
          solvelang_product: VERIFICATION_PILOT_PRODUCT,
          pilot_email: "buyer@example.com",
          pilot_repo: "acme/widgets",
          pilot_total_cents: "90000",
          pilot_deposit_cents: "45000",
          pilot_balance_due_cents: "45000",
          pilot_credit_on_conversion_cents: "90000",
        },
        ...overrides,
      },
    },
  };
}

test("webhook service writes the exact pilot record and is idempotent on redelivery", async () => {
  const { store } = pilotStore();
  const service = createVerificationPilotService({ pilotStore: store, now: () => Date.parse("2026-11-29T15:00:00.000Z") });
  const first = await service.processEvent(completedEvent());
  assert.deepEqual(first, { handled: true, duplicate: false });
  const { pilot } = await service.getPilot("cs_test_pilot_1");
  assert.deepEqual(pilot, {
    pilotId: "cs_test_pilot_1",
    email: "buyer@example.com",
    repo: "acme/widgets",
    status: "deposit_paid",
    depositPaidCents: 45000,
    totalCents: 90000,
    balanceDueCents: 45000,
    creditOnConversionCents: 90000,
    stripeCustomerId: "cus_123",
    stripePaymentIntentId: "pi_123",
    stripeCheckoutSessionId: "cs_test_pilot_1",
    balancePaidCents: 0,
    converted: false,
    createdAt: "2026-11-29T15:00:00.000Z",
    updatedAt: "2026-11-29T15:00:00.000Z",
  });
  const second = await service.processEvent(completedEvent());
  assert.deepEqual(second, { handled: true, duplicate: true });
  assert.equal((await service.listPilots()).pilots.length, 1);
});

test("webhook service skips non-pilot and unpaid sessions without writing", async () => {
  const { store } = pilotStore();
  const service = createVerificationPilotService({ pilotStore: store });
  const other = completedEvent();
  other.data.object.metadata = { solvelang_product: "something_else" };
  assert.deepEqual(await service.processEvent(other), { handled: false, duplicate: false });
  const unpaid = completedEvent({ payment_status: "unpaid" });
  const result = await service.processEvent(unpaid);
  assert.equal(result.handled, false);
  assert.equal((await service.listPilots()).pilots.length, 0);
});

// --- handler routes ---------------------------------------------------------

function event(method, path, body, headers = {}) {
  return {
    requestContext: { http: { method, sourceIp: "203.0.113.8" } },
    rawPath: path,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

function handlerFixture({ botOk = true } = {}) {
  const { store } = pilotStore();
  const pilot = createVerificationPilotService({ pilotStore: store });
  const stripe = fakeStripe();
  const checkout = createVerificationPilotCheckoutService({ stripe, priceId: "price_pilot900", siteOrigin, logger: { error() {} } });
  const verifyCalls = [];
  const handler = createApiAccessHandler({
    service: {},
    enabled: true,
    adminSecret,
    siteOrigin,
    subscriptionBillingEnabled: true,
    subscriptionCheckout: {},
    subscriptionLifecycle: { processEvent: async () => ({ handled: false, duplicate: false }) },
    stripeGateway: {
      constructWebhookEvent(rawBody) {
        return JSON.parse(rawBody.toString("utf8"));
      },
    },
    verificationPilotCheckout: checkout,
    verificationPilot: pilot,
    botProtection: { verify: async (input) => { verifyCalls.push(input); return botOk; } },
    logger: { error() {} },
  });
  return { handler, pilot, verifyCalls };
}

test("public checkout route returns 201 behind the Turnstile guard", async () => {
  const { handler } = handlerFixture();
  const ok = await handler(event("POST", "/public/verification-pilot/checkout", { email: "buyer@example.com", repo: "acme/widgets", turnstileToken: "tok" }));
  assert.equal(ok.statusCode, 201);
  assert.deepEqual(JSON.parse(ok.body), { sessionId: "cs_test_pilot_1", clientSecret: "cs_test_pilot_1_secret_x" });
});

test("public checkout route verifies the Turnstile token with the checkout action", async () => {
  const { handler, verifyCalls } = handlerFixture();
  const ok = await handler(event("POST", "/public/verification-pilot/checkout", { email: "buyer@example.com", repo: "acme/widgets", turnstileToken: "tok" }));
  assert.equal(ok.statusCode, 201);
  assert.equal(verifyCalls.length, 1);
  assert.equal(verifyCalls[0].expectedAction, "checkout");
  assert.equal(verifyCalls[0].token, "tok");
  assert.equal(verifyCalls[0].remoteIp, "203.0.113.8");
});

test("public checkout route refuses when the bot check fails", async () => {
  const { handler } = handlerFixture({ botOk: false });
  const blocked = await handler(event("POST", "/public/verification-pilot/checkout", { email: "buyer@example.com", turnstileToken: "bad" }));
  assert.equal(blocked.statusCode, 403);
  assert.equal(JSON.parse(blocked.body).code, "bot_check_failed");
});

test("webhook route branches pilot sessions before the subscription lifecycle and survives redelivery", async () => {
  const { handler, pilot } = handlerFixture();
  const payload = completedEvent();
  const webhookEvent = {
    requestContext: { http: { method: "POST", sourceIp: "203.0.113.8" } },
    rawPath: "/stripe/subscriptions/webhook",
    headers: { "stripe-signature": "sig" },
    body: JSON.stringify(payload),
  };
  const first = await handler(webhookEvent);
  assert.equal(first.statusCode, 200);
  assert.deepEqual(JSON.parse(first.body), { received: true, handled: true, duplicate: false });
  const second = await handler(webhookEvent);
  assert.deepEqual(JSON.parse(second.body), { received: true, handled: true, duplicate: true });
  assert.equal((await pilot.listPilots()).pilots.length, 1);
});

test("internal pilot reads require the admin secret", async () => {
  const { handler, pilot } = handlerFixture();
  await pilot.processEvent(completedEvent());
  const denied = await handler(event("GET", "/internal/verification-pilots"));
  assert.equal(denied.statusCode, 403);
  const list = await handler(event("GET", "/internal/verification-pilots", undefined, { "x-solvelang-admin-secret": adminSecret }));
  assert.equal(list.statusCode, 200);
  assert.equal(JSON.parse(list.body).pilots.length, 1);
  const one = await handler(event("GET", "/internal/verification-pilots/cs_test_pilot_1", undefined, { "x-solvelang-admin-secret": adminSecret }));
  assert.equal(one.statusCode, 200);
  assert.equal(JSON.parse(one.body).pilot.email, "buyer@example.com");
  const missing = await handler(event("GET", "/internal/verification-pilots/cs_nope", undefined, { "x-solvelang-admin-secret": adminSecret }));
  assert.equal(missing.statusCode, 404);
});

// --- wiring contract --------------------------------------------------------

test("template and handler wiring carry the pilot surface", async () => {
  const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");
  assert.ok(template.includes("StripeVerificationPilotPriceId:"), "template parameter exists");
  assert.ok(template.includes("VerificationPilotTable:"), "pilot table resource exists");
  assert.ok(template.includes("Path: /public/verification-pilot/checkout"), "public checkout route exists");
  assert.ok(template.includes("Path: /internal/verification-pilots"), "internal list route exists");
  const envWiring = template.split("STRIPE_VERIFICATION_PILOT_PRICE_ID: !Ref StripeVerificationPilotPriceId").length - 1;
  // Env-scope deploy fixes (#1670 + follow-up): the price pointer
  // lives ONLY on VerificationPilotFunction — ApiAccessFunction
  // measured 4137 bytes (over Lambda's 4 KB env limit) with it, and
  // its checkout service fails closed without the pointer on a
  // function that serves no checkout route. The table pointer stays
  // on both functions (webhook writer + operator reader).
  assert.equal(envWiring, 1, `price env wired into exactly the checkout function block (found ${envWiring})`);
  const tableWiring = template.split("VERIFICATION_PILOT_TABLE: !Ref VerificationPilotTable").length - 1;
  assert.equal(tableWiring, 2, `table env wired into the writer and reader function blocks (found ${tableWiring})`);
  const handlerSource = await readFile(new URL("../src/handler.js", import.meta.url), "utf8");
  assert.ok(handlerSource.includes("createVerificationPilotCheckoutService"));
  assert.ok(handlerSource.includes("createDynamoVerificationPilotStore"));
  assert.ok(handlerSource.includes("verificationPilotCheckout,"));
  assert.ok(handlerSource.includes("verificationPilot,"));
});

test("pilot routes ride the VerificationPilotFunction satellite, never ApiAccessFunction", async () => {
  const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");
  const satelliteStart = template.indexOf("\n  VerificationPilotFunction:");
  assert.notEqual(satelliteStart, -1, "satellite function exists");
  const satellite = template.slice(satelliteStart, template.indexOf("\n  ApiAccessFunction:", satelliteStart));
  assert.ok(satellite.includes("Handler: src/handler.handler"));
  assert.ok(satellite.includes("Role: !GetAtt ApiAccessFunctionRole.Arn"), "satellite shares the ApiAccess execution role");
  assert.equal(satellite.includes("      Policies:"), false, "satellite declares no policies of its own");
  assert.ok(satellite.includes("Path: /public/verification-pilot/checkout"));
  assert.ok(satellite.includes("Path: /internal/verification-pilots/{pilotId}"));
  assert.ok(template.includes("VerificationPilotFunctionLogGroup:"));
  assert.ok(template.includes('LogGroupName: !Sub "/aws/lambda/${VerificationPilotFunction}"'));
  const mainStart = template.indexOf("\n  ApiAccessFunction:");
  const main = template.slice(mainStart, template.indexOf("\n  GitHubFunction:", mainStart));
  assert.equal(main.includes("verification-pilot"), false, "ApiAccessFunction carries no pilot routes (44-event ceiling)");
  assert.ok(main.includes("TableName: !Ref VerificationPilotTable"), "the shared role's policy grants the pilot table");
});
