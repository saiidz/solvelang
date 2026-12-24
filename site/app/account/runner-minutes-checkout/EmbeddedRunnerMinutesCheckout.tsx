"use client";

import { loadStripe, type Stripe, type StripeElements, type StripePaymentElement } from "@stripe/stripe-js";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  type CustomerDashboard,
  customerApi,
  newRequestId,
  normalizeApiBase,
} from "@/app/account/core/customer-api";
import { persistApiCheckoutRequestId } from "@/app/account/core/api-checkout";
import {
  type RunnerMinutesPack,
  RUNNER_MINUTES_CACHE_PACKS,
  RUNNER_MINUTES_FLOW_STEPS,
  RUNNER_MINUTES_HIGH_POWER_PACKS,
  RUNNER_MINUTES_PREMIUM_PACKS,
  RUNNER_MINUTES_LABELS,
  RUNNER_MINUTES_STANDARD_PACKS,
  RUNNER_MINUTES_TERMS,
  resolveRunnerMinutesPack,
} from "@/app/account/core/runner-minutes-checkout";
import { RUNNER_MINUTES_AUTO_RELOAD_BODY } from "@/app/account/core/runner-minutes-auto-reload";
import { firstTouchWire, readFirstTouch } from "@/app/attribution/first-touch";
import {
  RUNNER_MINUTES_PAUSED_LINE,
  runnerMinutesStatus,
  runnerMinutesToggleLabel,
  runnerMinutesTogglePath,
  type RunnerMinutesStatus,
} from "@/app/account/core/runner-minutes-account";

// The account session is gated against the account API (like every
// account page); the purchase itself is served by the Runner Minutes
// service at its own base URL. The service's production home is
// https://runners.solve-lang.com — the page points there by default;
// NEXT_PUBLIC_RUNNER_MINUTES_BASE_URL overrides the base when set
// (for example in a test environment).
const ACCOUNT_API_BASE = normalizeApiBase(process.env.NEXT_PUBLIC_API_ACCESS_BASE_URL);
const RUNNERS_API_BASE = normalizeApiBase(process.env.NEXT_PUBLIC_RUNNER_MINUTES_BASE_URL || "https://runners.solve-lang.com");
const CHECKOUT_CONFIGURED = RUNNERS_API_BASE !== "";

type ElementsCheckoutResponse = {
  clientSecret?: string;
  publishableKey?: string;
  pack: string;
  amountCents: number;
};

// Verification purchase: when the buyer supplies a valid verification
// code, the Runner Minutes service credits the pack without Stripe and
// answers with this shape instead of an Elements session — there is no
// clientSecret and no charge. Contract as pinned with the runners
// service build (Nov 12, 2026): verification: true, amountCents: 0,
// pack, minutes.
type VerificationCheckoutResponse = {
  verification: true;
  amountCents: 0;
  pack: string;
  minutes: number | null;
};

type CheckoutResponse = ElementsCheckoutResponse | VerificationCheckoutResponse;

function isVerificationCheckoutResponse(result: CheckoutResponse): result is VerificationCheckoutResponse {
  return "verification" in result && result.verification === true && result.amountCents === 0;
}

// Runner Minutes account state, read from the runners service at
// GET /customer/runner-minutes/account — the same session-authenticated
// customer pattern as the elements-checkout call below. The status
// semantics (a missing field reads as active, never paused), the
// pause/resume endpoints, and the paused line live in the shared
// core module @/app/account/core/runner-minutes-account: the
// account home's Runner minutes card folds the same control in
// through those helpers, so the two surfaces cannot drift.
type RunnerMinutesAccount = {
  status?: RunnerMinutesStatus;
  balances?: RunnerMinutesAccountBalances;
};

// The balances slice of the same account view, in the shape the
// account home's Runner minutes card renders: the service sends
// per-pool minutes and the cache size, and the checkout's account
// panel shows them so the customer sees the balance they already
// have before buying more (owner decision, Nov 29, 2026: customer
// balances are shown). An older service may not send the slice at
// all - absence renders no balance lines, never an invented number.
type RunnerMinutesAccountBalances = {
  standard: { minutes: number };
  highPower: { minutes: number };
  premium?: { minutes: number };
  cache: { gbMonths: number };
};

type Phase = "preparing" | "select" | "creating" | "pay" | "confirming" | "success-done" | "verified-done";

function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function PackButton({ pack, selected, onSelect }: { pack: RunnerMinutesPack; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={selected ? "flex h-full w-full flex-col rounded-xl border-2 border-accent bg-accent-soft px-4 py-3 text-left text-sm font-semibold text-ink" : "flex h-full w-full flex-col rounded-xl border border-line-strong px-4 py-3 text-left text-sm font-semibold text-body hover:border-line-strong"}
    >
      {pack.label} · ${pack.totalDollars}
      <span className="block text-xs font-medium text-muted">{pack.detail}</span>
    </button>
  );
}

function siteStripeTheme(): "stripe" | "night" {
  // The embedded Stripe form follows the site theme resolved before
  // first paint: a light site gets Stripe's light theme, a dark site
  // gets its "night" theme. Read once, when the form is created.
  return document.documentElement.getAttribute("data-theme") === "light" ? "stripe" : "night";
}

export function EmbeddedRunnerMinutesCheckout() {
  const mountRef = useRef<HTMLDivElement>(null);
  const stripeRef = useRef<Stripe | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const paymentElementRef = useRef<StripePaymentElement | null>(null);
  const startedRef = useRef(false);
  const accountRef = useRef<CustomerDashboard | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [email, setEmail] = useState("");
  const [pack, setPack] = useState<RunnerMinutesPack>(resolveRunnerMinutesPack(null));
  const [phase, setPhase] = useState<Phase>("preparing");
  const [error, setError] = useState("");
  const [payError, setPayError] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [verified, setVerified] = useState<VerificationCheckoutResponse | null>(null);
  const [minutesStatus, setMinutesStatus] = useState<RunnerMinutesStatus>("active");
  const [minutesBalances, setMinutesBalances] = useState<RunnerMinutesAccountBalances | null>(null);
  const [minutesBusy, setMinutesBusy] = useState(false);
  const [minutesError, setMinutesError] = useState("");

  async function loadRunnerMinutesStatus(): Promise<RunnerMinutesStatus> {
    const minutesAccount = await customerApi<RunnerMinutesAccount>(RUNNERS_API_BASE, "/customer/runner-minutes/account", { method: "GET" });
    // The same payload carries the balances; keep them for the
    // account panel so the balance is visible on this page too.
    setMinutesBalances(minutesAccount.balances ?? null);
    return runnerMinutesStatus(minutesAccount);
  }

  async function toggleMinutes() {
    const account = accountRef.current;
    if (!account || minutesBusy) return;
    setMinutesBusy(true);
    setMinutesError("");
    try {
      await customerApi<Record<string, never>>(
        RUNNERS_API_BASE,
        runnerMinutesTogglePath(minutesStatus),
        { method: "POST", csrfToken: account.csrfToken },
      );
      // Re-read the account and render the state the service reports —
      // never a blind local flip.
      setMinutesStatus(await loadRunnerMinutesStatus());
    } catch (caught) {
      setMinutesError(caught instanceof Error ? caught.message : "Your minutes setting could not be changed.");
    } finally {
      setMinutesBusy(false);
    }
  }

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let active = true;

    async function prepare() {
      try {
        const params = new URLSearchParams(window.location.search);
        // Session gate first, exactly like the other checkouts: this
        // call fails with 401 unless the buyer is signed in. There is
        // no guest checkout.
        const account = await customerApi<CustomerDashboard>(ACCOUNT_API_BASE, "/customer/account", { method: "GET" });
        if (!active) return;
        accountRef.current = account;
        setEmail(account.email);
        setAccountReady(true);
        try {
          const status = await loadRunnerMinutesStatus();
          if (!active) return;
          setMinutesStatus(status);
        } catch {
          // An older or unreachable runners service leaves the status
          // at its default — active — and the checkout stays usable.
        }
        setPack(resolveRunnerMinutesPack(params.get("pack")));
        if (params.get("checkout") === "success") {
          setPhase("success-done");
          return;
        }
        setPhase("select");
      } catch (caught) {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : "Checkout could not be started.");
        setPhase("select");
      }
    }

    void prepare();
    return () => {
      active = false;
      paymentElementRef.current?.destroy();
      paymentElementRef.current = null;
    };
  }, []);

  const busy = phase === "preparing" || phase === "creating" || phase === "confirming";

  async function startPayment() {
    const account = accountRef.current;
    if (!account || phase === "creating" || !CHECKOUT_CONFIGURED) return;
    setPhase("creating");
    setError("");
    setPayError("");
    try {
      const requestId = persistApiCheckoutRequestId(window.location, window.history, newRequestId);
      // The verification code rides along only when one was actually
      // entered; with no code the request body is exactly today's.
      const trimmedCode = verificationCode.trim();
      const firstTouch = readFirstTouch();
      // The base body keeps its exact historic shape; the persisted
      // first-touch attribution is merged in only when this visit
      // carries one, so the runners service can copy it into the
      // Stripe session metadata and the sale keeps its source
      // campaign (SEO -> Sales map, section 3, item 2). With no
      // first touch the body is exactly today's.
      const baseBody = trimmedCode
        ? { pack: pack.key, requestId, verificationCode: trimmedCode }
        : { pack: pack.key, requestId };
      const result = await customerApi<CheckoutResponse>(
        RUNNERS_API_BASE,
        "/customer/runner-minutes/elements-checkout",
        {
          method: "POST",
          csrfToken: account.csrfToken,
          body: JSON.stringify(
            firstTouch
              ? { ...baseBody, attribution: firstTouchWire(firstTouch) }
              : baseBody,
          ),
        },
      );
      // A verification purchase never touches Stripe: the service has
      // already credited the pack, so go straight to the $0.00 success.
      // A rejected code throws from customerApi like any other service
      // error and lands in the catch below, leaving the paid path as is.
      if (isVerificationCheckoutResponse(result)) {
        setVerified(result);
        setPhase("verified-done");
        return;
      }
      if (!result.clientSecret || !result.publishableKey) throw new Error("Stripe checkout did not return a secure payment session.");
      const stripe = await loadStripe(result.publishableKey);
      if (!stripe) throw new Error("Stripe checkout could not be loaded.");
      stripeRef.current = stripe;
      const elements = stripe.elements({
        clientSecret: result.clientSecret,
        appearance: { theme: siteStripeTheme(), variables: { borderRadius: "12px" } },
      });
      elementsRef.current = elements;
      const paymentElement = elements.create("payment", {
        layout: "tabs",
        wallets: { applePay: "never", googlePay: "never" },
      });
      paymentElementRef.current = paymentElement;
      setPhase("pay");
      requestAnimationFrame(() => {
        if (mountRef.current) paymentElement.mount(mountRef.current);
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Checkout could not be started.");
      setPhase("select");
    }
  }

  async function confirmPayment() {
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    if (!stripe || !elements || phase !== "pay") return;
    setPhase("confirming");
    setPayError("");
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/account/runner-minutes-checkout/?checkout=success`,
      },
      redirect: "if_required",
    });
    if (result.error) {
      setPayError(result.error.message ?? "Payment could not be completed. Check your details and try again.");
      setPhase("pay");
      return;
    }
    if (result.paymentIntent && (result.paymentIntent.status === "succeeded" || result.paymentIntent.status === "processing")) {
      window.location.replace("/account/runner-minutes-checkout/?checkout=success");
      return;
    }
    setPayError("Payment is still being processed. If it does not complete, you can try again; you will not be charged twice.");
    setPhase("pay");
  }

  return (
    <main className="min-h-screen bg-canvas px-5 py-10 text-ink sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/account/" className="text-sm font-semibold text-body hover:text-ink">
          ← Back to your account
        </Link>

        <div className="mt-8 grid gap-8 lg:grid-cols-[0.78fr_1.22fr] lg:items-start">
          <aside className="rounded-[2rem] border border-accent bg-gradient-to-b from-accent-soft to-panel/5 p-7 shadow-2xl sm:p-9">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Runner Minutes</p>
            <h1 className="mt-3 text-3xl font-bold">Prepaid Linux runner minutes</h1>
            <p className="mt-3 text-body">
              Every GitHub Actions job runs on a fresh Linux machine made for that job alone and destroyed when it ends. Buy minutes once; they meter per second and never auto-renew.
            </p>
            <p className="mt-3 text-body">For {email || "your SolveLang account"}.</p>
            <div className="mt-8 border-t border-line pt-7">
              <div className="flex items-end justify-between gap-4">
                <span className="text-sm text-muted">Selected pack</span>
                <span className="text-4xl font-bold">${pack.totalDollars}</span>
              </div>
              <p className="mt-2 text-sm text-body">{pack.label} — {pack.detail}</p>
              <ul className="mt-7 space-y-3 text-sm text-body">
                <li>✓ Fresh machine per job — never shared, never reused</li>
                <li>✓ Metered per second, 10-second minimum per job</li>
                <li>✓ On-demand fallback minutes draw at 2× — always shown as their own line</li>
                <li>✓ Balances expire 12 months after purchase, always visible</li>
                <li>✓ Speed lane: high-power machines, guaranteed start, colocated cache</li>
              </ul>
            </div>
            <p className="mt-8 text-xs leading-5 text-muted">
              UPCOMINGSOUNDS S.R.L. is the operator and merchant; your statement may show that name. Stripe securely processes payment details, and SolveLang never receives your full card number. The price shown for a pack is the full amount charged for it today.
            </p>
            <p className="mt-3 text-xs leading-5 text-muted">Review the <Link className="underline" href="/terms/">Terms</Link>, <Link className="underline" href="/refund-policy/">Refund Policy</Link>, and <Link className="underline" href="/billing/">Billing FAQ</Link> before purchase.</p>
          </aside>

          <section className="min-h-[620px] rounded-[2rem] bg-panel p-4 text-ink shadow-2xl sm:p-7">
            <div className="mb-5 px-2 pt-2">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Secure payment</p>
              <h2 className="mt-2 text-2xl font-bold">Buy runner minutes</h2>
              {CHECKOUT_CONFIGURED ? (
                <p className="mt-2 text-sm text-muted">The payment form stays inside SolveLang and is securely provided by Stripe. Minutes are credited as soon as Stripe confirms your payment — usually a few seconds.</p>
              ) : (
                <p className="mt-2 text-sm text-muted">Choose a pack below — the packs and prices are final. Payment is not switched on yet: when sales open, it switches on right here on this page, with the payment form inside SolveLang and securely provided by Stripe.</p>
              )}
            </div>

            {phase === "preparing" ? <div className="grid min-h-[420px] place-items-center text-sm font-medium text-muted">Loading secure checkout…</div> : null}

            {error && phase === "select" ? (
              <div role="alert" className="mx-2 mb-5 rounded-2xl border border-danger bg-danger-soft p-5 text-sm font-medium text-danger">
                <p>{error}</p>
                {!accountReady ? (
                  <p className="mt-3">
                    Sign in or create your account to continue — your selection stays here.{" "}
                    <Link className="font-bold underline" href="/account/api-keys/?next=/account/runner-minutes-checkout/">
                      Sign in to continue
                    </Link>
                  </p>
                ) : null}
              </div>
            ) : null}

            {accountReady ? (
              <div className="mx-2 mb-5 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-semibold text-slate-900">Runner minutes: {minutesStatus === "paused" ? "Paused" : "Active"}</p>
                  <button
                    type="button"
                    disabled={minutesBusy}
                    onClick={() => void toggleMinutes()}
                    className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {runnerMinutesToggleLabel(minutesStatus)}
                  </button>
                </div>
                {minutesBalances ? (
                  <div className="mt-3 border-t border-slate-200 pt-3">
                    <p className="font-semibold text-slate-900">
                      {(minutesBalances.standard.minutes + minutesBalances.highPower.minutes + (minutesBalances.premium?.minutes ?? 0)).toLocaleString("en-US")} minutes left
                    </p>
                    <p className="mt-1">
                      Standard: {minutesBalances.standard.minutes.toLocaleString("en-US")} minutes · High-power: {minutesBalances.highPower.minutes.toLocaleString("en-US")} minutes
                    </p>
                    {minutesBalances.premium && minutesBalances.premium.minutes > 0 ? (
                      <p className="mt-1">Premium: {minutesBalances.premium.minutes.toLocaleString("en-US")} minutes</p>
                    ) : null}
                    {minutesBalances.cache.gbMonths > 0 ? (
                      <p className="mt-1">Speed lane cache: {minutesBalances.cache.gbMonths} GB-months</p>
                    ) : null}
                  </div>
                ) : null}
                {minutesStatus === "paused" ? (
                  <p className="mt-2">{RUNNER_MINUTES_PAUSED_LINE}</p>
                ) : null}
                {minutesError ? (
                  <div role="alert" className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
                    <p>{minutesError}</p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {phase === "select" && accountReady ? (
              <div className="mx-2">
                <fieldset>
                  <legend className="text-sm font-semibold text-body">Standard minutes — everyday CI</legend>
                  <div className="mt-2 grid gap-3 sm:grid-cols-3">
                    {RUNNER_MINUTES_STANDARD_PACKS.map((candidate) => (
                      <PackButton key={candidate.key} pack={candidate} selected={pack.key === candidate.key} onSelect={() => setPack(candidate)} />
                    ))}
                  </div>
                </fieldset>

                <fieldset className="mt-6">
                  <legend className="text-sm font-semibold text-body">High-power minutes — 16-core machines for heavy suites</legend>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {RUNNER_MINUTES_HIGH_POWER_PACKS.map((candidate) => (
                      <PackButton key={candidate.key} pack={candidate} selected={pack.key === candidate.key} onSelect={() => setPack(candidate)} />
                    ))}
                  </div>
                </fieldset>

                <fieldset className="mt-6">
                  <legend className="text-sm font-semibold text-body">Premium minutes — 96-core machines for the heaviest suites</legend>
                  <div className="mt-2 grid gap-3 sm:grid-cols-3">
                    {RUNNER_MINUTES_PREMIUM_PACKS.map((candidate) => (
                      <PackButton key={candidate.key} pack={candidate} selected={pack.key === candidate.key} onSelect={() => setPack(candidate)} />
                    ))}
                  </div>
                </fieldset>

                <fieldset className="mt-6">
                  <legend className="text-sm font-semibold text-body">Speed lane cache — stored next to the machines</legend>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {RUNNER_MINUTES_CACHE_PACKS.map((candidate) => (
                      <PackButton key={candidate.key} pack={candidate} selected={pack.key === candidate.key} onSelect={() => setPack(candidate)} />
                    ))}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted">The Speed lane runs your jobs on high-power machines with a guaranteed start — no waiting for spare capacity — and keeps this cache beside them, so dependency and build caches load at local speed.</p>
                </fieldset>

                <p className="mt-6 text-sm leading-6 text-muted">{RUNNER_MINUTES_AUTO_RELOAD_BODY}</p>

                {!CHECKOUT_CONFIGURED ? (
                  <>
                    <p className="mt-6 text-sm leading-6 text-muted" aria-live="polite">
                      Selected: <strong className="text-ink">{pack.label} — ${pack.totalDollars}</strong>
                    </p>
                    <div className="mt-3 rounded-2xl border border-accent bg-accent-soft p-5 text-sm font-medium text-accent">
                      <p>Runner Minutes checkout is being switched on. The packs and prices above are final — when sales open, payment switches on right here on this page.</p>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-6 text-sm leading-6 text-muted">
                      Due today: <strong className="text-ink">{dollars(pack.totalDollars * 100)}</strong> for {pack.label.toLowerCase()}. This is a one-time purchase — nothing renews and nothing is charged again unless you buy more.
                    </p>
                    <label htmlFor="runner-minutes-verification-code" className="mt-6 block text-sm font-semibold text-slate-700">
                      Have a verification code?
                    </label>
                    <input
                      id="runner-minutes-verification-code"
                      type="text"
                      value={verificationCode}
                      onChange={(event) => setVerificationCode(event.target.value)}
                      placeholder="Enter your code"
                      autoComplete="off"
                      spellCheck={false}
                      className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-950 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none"
                    />
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      If your code covers this pack, we credit the minutes right away and charge $0.00 — no card needed. Leave it empty to pay as usual.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void startPayment()}
                      className="mt-5 w-full rounded-xl bg-canvas px-4 py-3 text-sm font-semibold text-ink hover:bg-panel-alt disabled:opacity-60"
                    >
                      Continue to payment
                    </button>
                  </>
                )}
              </div>
            ) : null}

            {phase === "creating" ? <div className="grid min-h-[420px] place-items-center text-sm font-medium text-muted">Preparing your secure payment form…</div> : null}

            {phase === "success-done" ? (
              <div className="mx-2 rounded-2xl border border-success bg-success-soft p-5 text-sm font-medium text-success">
                <p>Payment received. Your {pack.label.toLowerCase()} are credited as soon as Stripe confirms — usually a few seconds — and appear in your account balance, ready for the recommendation step below.</p>
              </div>
            ) : null}

            {phase === "verified-done" && verified ? (
              <div className="mx-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm font-medium text-emerald-900">
                <p>
                  Verification code accepted — <strong>{dollars(verified.amountCents)} charged</strong>.{" "}
                  {verified.minutes !== null ? (
                    <>Your {verified.minutes.toLocaleString("en-US")} minutes are credited to your account balance, ready to use.</>
                  ) : (
                    <>Your {pack.label.toLowerCase()} are credited to your account balance, ready to use.</>
                  )}
                </p>
              </div>
            ) : null}

            {(phase === "pay" || phase === "confirming") ? (
              <div className="mx-2">
                <div ref={mountRef} aria-label="Secure Stripe payment form" />
                {payError ? (
                  <div role="alert" className="mt-4 rounded-2xl border border-danger bg-danger-soft p-4 text-sm font-medium text-danger">
                    <p>{payError}</p>
                  </div>
                ) : null}
                <p className="mt-5 text-sm leading-6 text-muted">
                  Due today: <strong className="text-ink">{dollars(pack.totalDollars * 100)}</strong> — one-time, no renewal.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void confirmPayment()}
                  className="mt-4 w-full rounded-xl bg-canvas px-4 py-3 text-sm font-semibold text-ink hover:bg-panel-alt disabled:opacity-60"
                >
                  {phase === "confirming" ? "Processing…" : `Pay ${dollars(pack.totalDollars * 100)}`}
                </button>
              </div>
            ) : null}
          </section>
        </div>

        <section className="mt-10 rounded-[2rem] border border-line bg-panel p-7 sm:p-9">
          <h2 className="text-2xl font-bold">How Runner Minutes works</h2>
          <ol className="mt-5 grid gap-4 text-sm leading-6 text-body sm:grid-cols-2">
            {RUNNER_MINUTES_FLOW_STEPS.map((step, index) => (
              <li key={step} className="rounded-2xl border border-line bg-panel/60 p-4">
                <span className="font-bold text-accent">{index + 1}.</span> {step}
              </li>
            ))}
          </ol>
          <h3 className="mt-8 text-lg font-bold">Point your workflows at the runners</h3>
          <p className="mt-2 text-sm leading-6 text-body">After your order is placed, jobs pick their pool by the runs-on label in the workflow file:</p>
          <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="font-semibold text-body">Standard</p>
              <pre className="mt-2 whitespace-pre-wrap break-all rounded-xl bg-panel p-3 text-xs text-accent">{RUNNER_MINUTES_LABELS.standard}</pre>
            </div>
            <div>
              <p className="font-semibold text-body">High-power</p>
              <pre className="mt-2 whitespace-pre-wrap break-all rounded-xl bg-panel p-3 text-xs text-accent">{RUNNER_MINUTES_LABELS.highPower}</pre>
            </div>
            <div>
              <p className="font-semibold text-body">Premium</p>
              <pre className="mt-2 whitespace-pre-wrap break-all rounded-xl bg-panel p-3 text-xs text-accent">{RUNNER_MINUTES_LABELS.premium}</pre>
            </div>
            <div>
              <p className="font-semibold text-body">Speed lane</p>
              <pre className="mt-2 whitespace-pre-wrap break-all rounded-xl bg-panel p-3 text-xs text-accent">{RUNNER_MINUTES_LABELS.speedLane}</pre>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-body">
            You can also choose per pull request: label a pull request <code className="rounded bg-panel px-1.5 py-0.5 text-[13px] text-accent">solvelang-runners-premium</code> to
            run its jobs on the Premium pool, <code className="rounded bg-panel px-1.5 py-0.5 text-[13px] text-accent">solvelang-runners-high-power</code> to
            run its jobs on the High-Power pool, or <code className="rounded bg-panel px-1.5 py-0.5 text-[13px] text-accent">solvelang-runners-standard</code> to keep them on the
            Standard pool — the pool a job runs on is the balance its minutes are billed to.
          </p>
          <h3 className="mt-8 text-lg font-bold">The terms, in plain language</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-body">
            {RUNNER_MINUTES_TERMS.map((term) => (
              <li key={term}>{term}</li>
            ))}
            <li>GitHub has announced (and postponed) a $0.002 per minute fee for self-hosted runners in private repositories. If it ever takes effect, SolveLang absorbs it — it is never passed through to you; minutes already in your balance keep their price.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
