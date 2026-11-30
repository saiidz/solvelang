import assert from "node:assert/strict";
import test from "node:test";
import { createStripeAccountingReader } from "../src/admin-accounting.js";
import { ApiAccessError } from "../src/service.js";

function fakeStripe({ subscriptions = [], invoices = [], charges = [], failOn = null } = {}) {
  const calls = [];
  const list = (kind, data) => async (params) => {
    calls.push({ kind, params });
    if (failOn === kind) throw new Error("stripe exploded internally");
    return { data };
  };
  return {
    calls,
    stripe: {
      subscriptions: { list: list("subscriptions", subscriptions) },
      invoices: { list: list("invoices", invoices) },
      charges: { list: list("charges", charges) },
    },
  };
}

const RAW_SUBSCRIPTION = {
  id: "sub_secretish",
  customer: "cus_secretish",
  status: "active",
  cancel_at_period_end: false,
  items: {
    data: [{
      id: "si_secretish",
      current_period_start: 1764547200,
      current_period_end: 1767225600,
      quantity: 3,
      price: { id: "price_secretish", unit_amount: 800, currency: "usd", nickname: "Team seat", recurring: { interval: "month", interval_count: 1 } },
    }],
  },
};

test("accounting reader projects subscriptions, invoices and payments without any Stripe identifier", async () => {
  const { stripe, calls } = fakeStripe({
    subscriptions: [RAW_SUBSCRIPTION],
    invoices: [{ id: "in_secretish", number: "INV-0001", status: "paid", currency: "usd", amount_due: 2400, amount_paid: 2400, amount_remaining: 0, created: 1764547200, due_date: null }],
    charges: [{ id: "ch_secretish", status: "succeeded", currency: "usd", amount: 2400, amount_refunded: 0, paid: true, refunded: false, created: 1764547300 }],
  });
  const reader = createStripeAccountingReader({ stripe });
  const result = await reader.getCustomerAccounting("cus_secretish");
  assert.deepEqual(calls.map((call) => call.params.customer), ["cus_secretish", "cus_secretish", "cus_secretish"]);
  const [subscription] = result.subscriptions;
  assert.equal(subscription.status, "active");
  assert.equal(subscription.currentPeriodEnd, "2026-01-01T00:00:00.000Z");
  assert.equal(subscription.items[0].amount, 800);
  assert.equal(subscription.items[0].quantity, 3);
  assert.equal(subscription.items[0].interval, "month");
  assert.equal(result.invoices[0].amountPaid, 2400);
  assert.equal(result.payments[0].amount, 2400);
  assert.deepEqual(result.totals, [{ currency: "usd", collected: 2400, refunded: 0, openInvoices: 0 }]);
  assert.doesNotMatch(JSON.stringify(result), /cus_secretish|sub_secretish|in_secretish|ch_secretish|price_secretish|si_secretish|INV-0001/);
});

test("accounting totals net refunds, skip failed charges and sum open invoices per currency", async () => {
  const { stripe } = fakeStripe({
    invoices: [
      { status: "open", currency: "usd", amount_due: 4000, amount_paid: 0, amount_remaining: 4000, created: 1764547200, due_date: 1767225600 },
      { status: "paid", currency: "eur", amount_due: 900, amount_paid: 900, amount_remaining: 0, created: 1764547200, due_date: null },
    ],
    charges: [
      { status: "succeeded", currency: "usd", amount: 10000, amount_refunded: 2500, paid: true, refunded: false, created: 1764547200 },
      { status: "failed", currency: "usd", amount: 5000, amount_refunded: 0, paid: false, refunded: false, created: 1764547200 },
      { status: "succeeded", currency: "eur", amount: 900, amount_refunded: 900, paid: true, refunded: true, created: 1764547200 },
    ],
  });
  const reader = createStripeAccountingReader({ stripe });
  const result = await reader.getCustomerAccounting("cus_x");
  assert.deepEqual(result.totals, [
    { currency: "eur", collected: 0, refunded: 900, openInvoices: 0 },
    { currency: "usd", collected: 7500, refunded: 2500, openInvoices: 4000 },
  ]);
});

test("accounting reader maps upstream failures to a 502 without leaking internals", async () => {
  const { stripe } = fakeStripe({ failOn: "invoices" });
  const reader = createStripeAccountingReader({ stripe });
  await assert.rejects(
    () => reader.getCustomerAccounting("cus_x"),
    (error) => error instanceof ApiAccessError && error.statusCode === 502 && error.code === "accounting_upstream_unavailable",
  );
});

test("accounting reader rejects a missing customer reference and a missing client", async () => {
  const { stripe } = fakeStripe({});
  const reader = createStripeAccountingReader({ stripe });
  await assert.rejects(() => reader.getCustomerAccounting(""), /Stripe customer reference is invalid/);
  assert.throws(() => createStripeAccountingReader({}), /Stripe client is required/);
});
