import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseApiAccessEnvironment } from "../src/config.js";
import {
  REPO_FIX_AUDIT_PRICE_CENTS,
  REPO_FIX_AUDIT_PRODUCT,
  createRepoFixAuditCheckoutService,
  createRepoFixAuditService,
} from "../src/repo-fix-audit-checkout.js";
import { createDynamoRepoFixAuditStore } from "../src/repo-fix-audit-store.js";

// --- fakes ---------------------------------------------------------------

function fakeStripe({ paymentIntent } = {}) {
  const calls = [];
  return {
    calls,
    paymentIntents: {
      async create(params, options) {
        calls.push({ params, options });
        return paymentIntent ?? { id: "pi_test_audit_1", client_secret: "pi_test_audit_1_secret_x", status: "requires_payment_method" };
      },
    },
  };
}

class FakeDocumentClient {
  constructor() { this.items = new Map(); }
  async send(command) {
    const input = command.input;
    if (command.constructor.name === "PutCommand") {
      if (this.items.has(input.Item.auditId)) {
        throw Object.assign(new Error("duplicate"), { name: "ConditionalCheckFailedException" });
      }
      this.items.set(input.Item.auditId, input.Item);
      return {};
    }
    if (command.constructor.name === "GetCommand") {
      return { Item: this.items.get(input.Key.auditId) };
    }
    if (command.constructor.name === "ScanCommand") {
      return { Items: [...this.items.values()] };
    }
    throw new Error(`unexpected command ${command.constructor.name}`);
  }
}

function auditStore() {
  const client = new FakeDocumentClient();
  return { client, store: createDynamoRepoFixAuditStore(client, "audits") };
}

function baseEnvironment(overrides = {}) {
  return {
    API_KEY_PEPPER: "p".repeat(40),
    API_ACCOUNTS_TABLE: "accounts",
    API_KEYS_TABLE: "keys",
    API_USAGE_TABLE: "usage",
    API_USAGE_IDEMPOTENCY_TABLE: "usage-idempotency",
    API_SUBSCRIPTION_EVENTS_TABLE: "events",
    API_ACCESS_ADMIN_SECRET: "a".repeat(40),
    SITE_ORIGIN: "https://www.solve-lang.com",
    ...overrides,
  };
}

const silentLogger = { error() {} };

function succeededEvent(overrides = {}) {
  return {
    type: "payment_intent.succeeded",
    data: {
      object: {
        id: "pi_test_audit_1",
        status: "succeeded",
        amount_received: REPO_FIX_AUDIT_PRICE_CENTS,
        receipt_email: "buyer@example.com",
        customer: "cus_test_1",
        metadata: {
          solvelang_product: REPO_FIX_AUDIT_PRODUCT,
          audit_email: "buyer@example.com",
          audit_account_id: "acct_buyer",
          audit_repo: "octocat/Hello-World",
          audit_price_cents: String(REPO_FIX_AUDIT_PRICE_CENTS),
        },
        ...overrides,
      },
    },
  };
}

// --- config ---------------------------------------------------------------

test("repo fix audit config pointers are optional and parsed independently", () => {
  const bare = parseApiAccessEnvironment(baseEnvironment());
  assert.equal(bare.repoFixAuditPriceId, undefined);
  assert.equal(bare.repoFixAuditTable, undefined);
  const wired = parseApiAccessEnvironment(baseEnvironment({
    STRIPE_REPO_FIX_AUDIT_PRICE_ID: "price_1TestAudit0000000000",
    REPO_FIX_AUDIT_TABLE: "audits-table",
  }));
  assert.equal(wired.repoFixAuditPriceId, "price_1TestAudit0000000000");
  assert.equal(wired.repoFixAuditTable, "audits-table");
});

// --- checkout ---------------------------------------------------------------

test("checkout creates one upfront PaymentIntent for the full audit price", async () => {
  const stripe = fakeStripe();
  const service = createRepoFixAuditCheckoutService({ stripe, priceId: "price_1TestAudit0000000000", logger: silentLogger });
  const result = await service.createCheckout({
    accountId: "acct_buyer",
    email: "Buyer@Example.com",
    repo: "octocat/Hello-World",
    requestId: "req-1",
  });
  assert.equal(result.paymentIntentId, "pi_test_audit_1");
  assert.equal(result.clientSecret, "pi_test_audit_1_secret_x");
  assert.equal(stripe.calls.length, 1);
  const { params, options } = stripe.calls[0];
  // Upfront in full: the whole $399, no deposit split, no manual capture.
  assert.equal(params.amount, 39_900);
  assert.equal(params.amount, REPO_FIX_AUDIT_PRICE_CENTS);
  assert.equal(params.currency, "usd");
  assert.equal(params.capture_method, undefined);
  assert.equal(params.metadata.solvelang_product, "repo_fix_audit");
  assert.equal(params.metadata.audit_email, "buyer@example.com");
  assert.equal(params.metadata.audit_account_id, "acct_buyer");
  assert.equal(params.metadata.audit_repo, "octocat/Hello-World");
  assert.equal(params.metadata.audit_price_cents, "39900");
  assert.equal(params.receipt_email, "buyer@example.com");
  assert.deepEqual(params.automatic_payment_methods, { enabled: true });
  assert.equal(options.idempotencyKey, "repo-fix-audit-acct_buyer-req-1");
});

test("checkout without a request id sends no idempotency key and omits an absent repo", async () => {
  const stripe = fakeStripe();
  const service = createRepoFixAuditCheckoutService({ stripe, priceId: "price_1TestAudit0000000000", logger: silentLogger });
  await service.createCheckout({ accountId: "acct_buyer", email: "buyer@example.com" });
  const { params, options } = stripe.calls[0];
  assert.equal(options, undefined);
  assert.equal("audit_repo" in params.metadata, false);
});

test("checkout fails closed with 503 when the price pointer is absent or malformed", async () => {
  for (const priceId of [undefined, "", "not-a-price"]) {
    const service = createRepoFixAuditCheckoutService({ stripe: fakeStripe(), priceId, logger: silentLogger });
    await assert.rejects(
      service.createCheckout({ accountId: "acct_buyer", email: "buyer@example.com" }),
      (error) => error.statusCode === 503 && error.code === "repo_fix_audit_checkout_disabled",
    );
  }
});

test("checkout rejects an invalid email before any Stripe call", async () => {
  const stripe = fakeStripe();
  const service = createRepoFixAuditCheckoutService({ stripe, priceId: "price_1TestAudit0000000000", logger: silentLogger });
  await assert.rejects(
    service.createCheckout({ accountId: "acct_buyer", email: "not-an-email" }),
    (error) => error.statusCode === 400,
  );
  assert.equal(stripe.calls.length, 0);
});

// --- webhook + operator reads ----------------------------------------------

test("a succeeded intent with the audit metadata and exact amount records a paid audit", async () => {
  const { client, store } = auditStore();
  const service = createRepoFixAuditService({ auditStore: store, now: () => 1_767_000_000_000 });
  const outcome = await service.processEvent(succeededEvent());
  assert.deepEqual(outcome, { handled: true, duplicate: false });
  assert.equal(client.items.size, 1);
  const record = client.items.get("pi_test_audit_1");
  assert.equal(record.status, "paid");
  assert.equal(record.pricePaidCents, 39_900);
  assert.equal(record.email, "buyer@example.com");
  assert.equal(record.accountId, "acct_buyer");
  assert.equal(record.repo, "octocat/Hello-World");
  assert.equal(record.stripePaymentIntentId, "pi_test_audit_1");
  assert.equal(record.stripeCustomerId, "cus_test_1");
});

test("a duplicate webhook delivery is reported and never double-records", async () => {
  const { client, store } = auditStore();
  const service = createRepoFixAuditService({ auditStore: store });
  await service.processEvent(succeededEvent());
  const second = await service.processEvent(succeededEvent());
  assert.deepEqual(second, { handled: true, duplicate: true });
  assert.equal(client.items.size, 1);
});

test("the webhook ignores other products, other amounts and other event types", async () => {
  const { client, store } = auditStore();
  const service = createRepoFixAuditService({ auditStore: store });

  const otherProduct = succeededEvent();
  otherProduct.data.object.metadata = { ...otherProduct.data.object.metadata, solvelang_product: "verification_pilot" };
  assert.deepEqual(await service.processEvent(otherProduct), { handled: false, duplicate: false });

  const wrongAmount = await service.processEvent(succeededEvent({ amount_received: 45_000 }));
  assert.equal(wrongAmount.handled, false);
  assert.equal(wrongAmount.ignored, "repo-fix-audit-unpaid");

  const otherType = succeededEvent();
  otherType.type = "payment_intent.created";
  assert.deepEqual(await service.processEvent(otherType), { handled: false, duplicate: false });

  assert.equal(client.items.size, 0);
});

test("operator reads list recorded audits and 404 on a missing one", async () => {
  const { store } = auditStore();
  const service = createRepoFixAuditService({ auditStore: store });
  await service.processEvent(succeededEvent());
  const { audits } = await service.listAudits();
  assert.equal(audits.length, 1);
  assert.equal(audits[0].auditId, "pi_test_audit_1");
  const { audit } = await service.getAudit("pi_test_audit_1");
  assert.equal(audit.status, "paid");
  await assert.rejects(service.getAudit("pi_missing"), (error) => error.statusCode === 404);
});

// --- wiring contract ---------------------------------------------------------

test("template and handler wiring carry the repo fix audit surface", async () => {
  const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");
  assert.ok(template.includes("StripeRepoFixAuditPriceId:"), "template parameter exists");
  assert.ok(template.includes("RepoFixAuditTable:"), "audit table resource exists");
  assert.ok(template.includes("RepoFixAuditFunction:"), "satellite function exists");
  assert.ok(template.includes("RepoFixAuditFunctionLogGroup:"), "satellite log group exists");
  assert.ok(template.includes("Path: /customer/repo-fix-audit/checkout"), "customer checkout route exists");
  assert.ok(template.includes("Path: /internal/repo-fix-audits"), "internal list route exists");
  assert.ok(template.includes("Path: /internal/repo-fix-audits/{auditId}"), "internal read route exists");
  assert.equal(template.includes("/public/repo-fix-audit/checkout"), false, "no public checkout route");

  const priceWiring = template.split("STRIPE_REPO_FIX_AUDIT_PRICE_ID: !Ref StripeRepoFixAuditPriceId").length - 1;
  assert.equal(priceWiring, 1, "price pointer lives only on the checkout function");
  const tableWiring = template.split("REPO_FIX_AUDIT_TABLE: !Ref RepoFixAuditTable").length - 1;
  assert.equal(tableWiring, 2, "table pointer lives on the webhook writer and the satellite");

  const satelliteStart = template.indexOf("\n  RepoFixAuditFunction:");
  const satellite = template.slice(satelliteStart, template.indexOf("\n  ApiAccessFunction:", satelliteStart));
  assert.ok(satellite.includes("Handler: src/handler.handler"));
  assert.ok(satellite.includes("Role: !GetAtt ApiAccessFunctionRole.Arn"), "satellite shares the ApiAccess execution role");
  assert.equal(satellite.includes("STRIPE_VERIFICATION_PILOT_PRICE_ID"), false, "satellite carries no pilot price pointer");
  assert.equal(satellite.includes("VERIFICATION_PILOT_TABLE"), false, "satellite carries no pilot table pointer");
  assert.equal(satellite.includes("Path: /stripe/subscriptions/webhook"), false, "satellite never receives the webhook");

  const mainStart = template.indexOf("\n  ApiAccessFunction:");
  const main = template.slice(mainStart, template.indexOf("\n  GitHubFunction:", mainStart));
  assert.equal(main.includes("repo-fix-audit/checkout"), false, "ApiAccessFunction serves no audit checkout route");
  assert.ok(main.includes("TableName: !Ref RepoFixAuditTable"), "the shared role's policy grants the audit table");

  const handlerSource = await readFile(new URL("../src/handler.js", import.meta.url), "utf8");
  assert.ok(handlerSource.includes("createRepoFixAuditCheckoutService"));
  assert.ok(handlerSource.includes("createDynamoRepoFixAuditStore"));
  assert.ok(handlerSource.includes("repoFixAuditCheckout,"));
  assert.ok(handlerSource.includes("repoFixAudit,"));
});

test("the audit checkout is embedded-only: no Checkout Session shape anywhere", async () => {
  const source = await readFile(new URL("../src/repo-fix-audit-checkout.js", import.meta.url), "utf8");
  assert.equal(source.includes("checkout.sessions"), false);
  assert.equal(source.includes("checkoutSession"), false);
});
