import { ApiAccessError } from "./service.js";

// Read-only Stripe accounting for the admin console.
//
// The reader is keyed by the stripeCustomerId stored on the
// api-access account record (server-side only). NOTHING here ever
// writes to Stripe, and NOTHING here returns a Stripe identifier:
// no customer, subscription, invoice, charge or price IDs and no
// invoice numbers or hosted URLs - the console's deliberate
// omission discipline (admin-console/README.md) extends to the
// Accounting module. The projection carries only what an operator
// needs: statuses, amounts, currencies and dates.

function cents(value) {
  return Number.isSafeInteger(value) ? value : 0;
}

function isoFromSeconds(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? new Date(value * 1000).toISOString()
    : null;
}

function publicSubscription(subscription) {
  const items = Array.isArray(subscription?.items?.data) ? subscription.items.data : [];
  const firstItem = items[0] ?? {};
  return {
    status: typeof subscription?.status === "string" ? subscription.status : "unknown",
    cancelAtPeriodEnd: subscription?.cancel_at_period_end === true,
    currentPeriodStart: isoFromSeconds(subscription?.current_period_start ?? firstItem.current_period_start),
    currentPeriodEnd: isoFromSeconds(subscription?.current_period_end ?? firstItem.current_period_end),
    items: items.map((item) => {
      const price = item?.price ?? {};
      return {
        amount: cents(price.unit_amount),
        currency: typeof price.currency === "string" ? price.currency : null,
        interval: typeof price.recurring?.interval === "string" ? price.recurring.interval : null,
        intervalCount: Number.isSafeInteger(price.recurring?.interval_count) ? price.recurring.interval_count : 1,
        quantity: Number.isSafeInteger(item?.quantity) ? item.quantity : 1,
        nickname: typeof price.nickname === "string" && price.nickname ? price.nickname : null,
      };
    }),
  };
}

function publicInvoice(invoice) {
  return {
    status: typeof invoice?.status === "string" ? invoice.status : "unknown",
    currency: typeof invoice?.currency === "string" ? invoice.currency : null,
    amountDue: cents(invoice?.amount_due),
    amountPaid: cents(invoice?.amount_paid),
    amountRemaining: cents(invoice?.amount_remaining),
    createdAt: isoFromSeconds(invoice?.created),
    dueDate: isoFromSeconds(invoice?.due_date),
  };
}

function publicCharge(charge) {
  return {
    status: typeof charge?.status === "string" ? charge.status : "unknown",
    currency: typeof charge?.currency === "string" ? charge.currency : null,
    amount: cents(charge?.amount),
    amountRefunded: cents(charge?.amount_refunded),
    paid: charge?.paid === true,
    refunded: charge?.refunded === true,
    createdAt: isoFromSeconds(charge?.created),
  };
}

function totalsByCurrency(invoices, charges) {
  const totals = new Map();
  const bucket = (currency) => {
    const key = currency ?? "unknown";
    if (!totals.has(key)) totals.set(key, { currency: key, collected: 0, refunded: 0, openInvoices: 0 });
    return totals.get(key);
  };
  for (const charge of charges) {
    if (charge.status !== "succeeded") continue;
    const entry = bucket(charge.currency);
    entry.collected += Math.max(0, charge.amount - charge.amountRefunded);
    entry.refunded += charge.amountRefunded;
  }
  for (const invoice of invoices) {
    if (invoice.status !== "open") continue;
    bucket(invoice.currency).openInvoices += invoice.amountRemaining;
  }
  return [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

export function createStripeAccountingReader({ stripe } = {}) {
  if (!stripe
    || typeof stripe.subscriptions?.list !== "function"
    || typeof stripe.invoices?.list !== "function"
    || typeof stripe.charges?.list !== "function") {
    throw new Error("A Stripe client is required for the accounting reader.");
  }

  return {
    async getCustomerAccounting(stripeCustomerId) {
      if (typeof stripeCustomerId !== "string" || !stripeCustomerId) {
        throw new ApiAccessError(400, "invalid_request", "Stripe customer reference is invalid.");
      }
      let subscriptions;
      let invoices;
      let charges;
      try {
        [subscriptions, invoices, charges] = await Promise.all([
          stripe.subscriptions.list({ customer: stripeCustomerId, limit: 20 }),
          stripe.invoices.list({ customer: stripeCustomerId, limit: 25 }),
          stripe.charges.list({ customer: stripeCustomerId, limit: 50 }),
        ]);
      } catch {
        // Upstream internals never surface - the same discipline as
        // the Live Center proxy's 502 mapping.
        throw new ApiAccessError(502, "accounting_upstream_unavailable", "Accounting data is temporarily unavailable.");
      }
      const publicInvoices = (invoices?.data ?? []).map(publicInvoice);
      const publicCharges = (charges?.data ?? []).map(publicCharge);
      return {
        subscriptions: (subscriptions?.data ?? []).map(publicSubscription),
        invoices: publicInvoices,
        payments: publicCharges,
        totals: totalsByCurrency(publicInvoices, publicCharges),
      };
    },
  };
}
