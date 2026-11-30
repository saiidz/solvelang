"use client";

import { loadStripe, type Stripe, type StripeElements, type StripePaymentElement } from "@stripe/stripe-js";
import Link from "next/link";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import {
  CustomerApiError,
  type CustomerDashboard,
  customerApi,
  newRequestId,
  normalizeApiBase,
} from "@/app/account/core/customer-api";
import { persistApiCheckoutRequestId } from "@/app/account/core/api-checkout";
import {
  PILOT_CHECKOUT_PATH,
  buildPilotCheckoutRequest,
  isPilotCheckoutSuccess,
  isValidPilotRepo,
} from "./pilot";

const API_BASE = normalizeApiBase(process.env.NEXT_PUBLIC_API_ACCESS_BASE_URL);
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? "";
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

type PilotCheckoutResponse = {
  paymentIntentId: string;
  clientSecret: string;
};

type Phase = "preparing" | "signed-out" | "form" | "creating" | "pay" | "confirming" | "success";

type Turnstile = {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: "checkout";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
};

function turnstileApi(): Turnstile | undefined {
  return (window as unknown as { turnstile?: Turnstile }).turnstile;
}

function siteStripeTheme(): "stripe" | "night" {
  // The embedded Stripe form follows the site theme resolved before
  // first paint: a light site gets Stripe's light theme, a dark site
  // gets its "night" theme. Read once, when the form is created.
  return document.documentElement.getAttribute("data-theme") === "light" ? "stripe" : "night";
}

// The payment form is Stripe's Payment Element, mounted with the
// client secret of a PaymentIntent created behind login — the same
// pattern as the other SolveLang checkouts — so the form stays
// inside SolveLang and follows the site theme via siteStripeTheme.

// Cloudflare Turnstile widget for the pilot form, following the same
// explicit-render pattern as the sign-in and checkout clients. It renders
// only when a site key is configured; the token is passed to the customer
// checkout endpoint, which verifies it server-side when configured.
function PilotTurnstile({
  onToken,
  resetSignal = 0,
}: {
  onToken: (token: string) => void;
  resetSignal?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const tokenRef = useRef(onToken);
  useEffect(() => {
    tokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!ready || !TURNSTILE_SITE_KEY || !containerRef.current) return;
    const turnstile = turnstileApi();
    if (!turnstile) return;
    const widgetId = turnstile.render(containerRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      action: "checkout",
      callback: (token) => tokenRef.current(token),
      "expired-callback": () => tokenRef.current(""),
      "error-callback": () => tokenRef.current(""),
    });
    widgetRef.current = widgetId;
    return () => {
      turnstile.remove(widgetId);
      widgetRef.current = null;
    };
  }, [ready]);

  useEffect(() => {
    if (resetSignal === 0) return;
    const turnstile = turnstileApi();
    if (turnstile && widgetRef.current) turnstile.reset(widgetRef.current);
  }, [resetSignal]);

  if (!TURNSTILE_SITE_KEY) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onLoad={() => setReady(true)}
      />
      <div
        ref={containerRef}
        className="cf-turnstile"
        data-sitekey={TURNSTILE_SITE_KEY}
        data-action="checkout"
        aria-label="Human verification"
      />
    </>
  );
}

const NEXT_STEPS = [
  "We email you within one business day to kick off the pilot.",
  "You install the SolveLang Verification GitHub App on the pilot repository.",
  "You receive written summaries on day 7 and day 14; the $450 balance invoice arrives with the week-1 (day-7) summary.",
] as const;

export function PilotCheckout() {
  const mountRef = useRef<HTMLDivElement>(null);
  const stripeRef = useRef<Stripe | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const paymentElementRef = useRef<StripePaymentElement | null>(null);
  const paymentIntentIdRef = useRef("");
  const startedRef = useRef(false);
  const accountRef = useRef<CustomerDashboard | null>(null);
  const [email, setEmail] = useState("");
  const [accountReady, setAccountReady] = useState(false);
  const [repo, setRepo] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [phase, setPhase] = useState<Phase>("preparing");
  const [error, setError] = useState("");
  const [payError, setPayError] = useState("");

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let active = true;
    async function prepare() {
      // The success state exists only on the payment return URL:
      // ?checkout=success&payment_intent={id} (legacy session returns
      // used session_id). Anything else continues to the session gate.
      if (isPilotCheckoutSuccess(window.location.search)) {
        if (active) setPhase("success");
        return;
      }
      try {
        const account = await customerApi<CustomerDashboard>(API_BASE, "/customer/account", { method: "GET" });
        if (!active) return;
        accountRef.current = account;
        setEmail(account.email);
        setAccountReady(true);
        setPhase("form");
      } catch (caught) {
        if (!active) return;
        if (caught instanceof CustomerApiError && caught.status === 401) {
          setPhase("signed-out");
          return;
        }
        setError(caught instanceof Error ? caught.message : "Checkout could not be started.");
        setPhase("form");
      }
    }
    void prepare();
    return () => {
      active = false;
      paymentElementRef.current?.destroy();
      paymentElementRef.current = null;
    };
  }, []);

  const repoValid = isValidPilotRepo(repo);
  const turnstilePending = TURNSTILE_SITE_KEY.length > 0 && !turnstileToken;
  const busy = phase === "creating";

  async function startPayment() {
    const account = accountRef.current;
    if (!account || phase === "creating" || phase === "pay" || phase === "confirming") return;
    if (!isValidPilotRepo(repo)) {
      setError("If you name a repository, use the owner/repo form.");
      return;
    }
    if (!PUBLISHABLE_KEY) {
      setError("Stripe checkout is not configured.");
      return;
    }
    setPhase("creating");
    setError("");
    setPayError("");
    try {
      const requestId = persistApiCheckoutRequestId(window.location, window.history, newRequestId);
      const result = await customerApi<PilotCheckoutResponse>(API_BASE, PILOT_CHECKOUT_PATH, {
        method: "POST",
        csrfToken: account.csrfToken,
        body: JSON.stringify(buildPilotCheckoutRequest({ repo, turnstileToken: turnstileToken || undefined, requestId })),
      });
      if (!result.clientSecret) throw new Error("Stripe checkout did not return a secure payment session.");
      paymentIntentIdRef.current = result.paymentIntentId;
      const stripe = await loadStripe(PUBLISHABLE_KEY);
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
      // Mount after React renders the pay phase container.
      requestAnimationFrame(() => {
        if (mountRef.current) paymentElement.mount(mountRef.current);
      });
    } catch (caught) {
      // Turnstile tokens are single-use: a failed attempt needs a fresh one.
      setTurnstileToken("");
      setTurnstileReset((value) => value + 1);
      setError(
        caught instanceof CustomerApiError || caught instanceof Error
          ? caught.message
          : "Checkout could not be started.",
      );
      setPhase("form");
    }
  }

  async function confirmPayment() {
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    if (!stripe || !elements || phase !== "pay") return;
    setPhase("confirming");
    setPayError("");
    const successUrl = `${window.location.origin}/verification/pilot/?checkout=success&payment_intent=${paymentIntentIdRef.current}`;
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: successUrl },
      redirect: "if_required",
    });
    if (result.error) {
      setPayError(result.error.message ?? "Payment could not be completed. Check your details and try again.");
      setPhase("pay");
      return;
    }
    if (result.paymentIntent && (result.paymentIntent.status === "succeeded" || result.paymentIntent.status === "processing")) {
      window.location.replace(successUrl);
      return;
    }
    setPayError("Payment is still being processed. If it does not complete, you can try again; you will not be charged twice.");
    setPhase("pay");
  }

  if (phase === "success") {
    return (
      <section className="rounded-[2rem] bg-panel p-4 text-ink shadow-2xl sm:p-7" aria-labelledby="pilot-next-heading">
        <div className="mx-2 rounded-2xl border border-success bg-success-soft p-5 text-sm font-medium text-success">
          <p>Your $450 pilot deposit is confirmed. The pilot starts on activation — here is what happens next.</p>
        </div>
        <h3 id="pilot-next-heading" className="mx-2 mt-6 text-2xl font-bold">What happens next</h3>
        <ol className="mx-2 mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-body">
          <li>{NEXT_STEPS[0]}</li>
          <li>
            {NEXT_STEPS[1]}{" "}
            <a className="font-semibold text-ink underline" href="https://verify.solve-lang.com/install">Install the SolveLang Verification GitHub App</a>
          </li>
          <li>{NEXT_STEPS[2]}</li>
        </ol>
        <p className="mx-2 mt-5 text-sm leading-6 text-muted">
          The full $900 is credited against subscription fees if you subscribe within 14 days of the pilot end.
        </p>
      </section>
    );
  }

  if (phase === "signed-out") {
    return (
      <section className="rounded-[2rem] bg-panel p-4 text-ink shadow-2xl sm:p-7" aria-labelledby="pilot-checkout-heading">
        <div className="mb-5 px-2 pt-2">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Secure payment</p>
          <h3 id="pilot-checkout-heading" className="mt-2 text-2xl font-bold">Start the pilot — $450 deposit today</h3>
          <p className="mt-2 text-sm text-muted">The payment form stays inside SolveLang and is securely provided by Stripe. We accept cards and Link, processed securely by Stripe.</p>
        </div>
        <div className="mx-2 rounded-2xl border border-line-strong bg-panel-alt p-5 text-sm leading-6 text-body">
          <p>The pilot starts from a signed-in SolveLang account, so the deposit is tied to your account.</p>
          <Link href="/account/" className="mt-4 inline-block rounded-xl bg-canvas px-4 py-3 text-sm font-semibold text-ink hover:bg-panel-alt">
            Sign in to start the pilot
          </Link>
          <p className="mt-4 text-sm leading-6 text-muted">After signing in, return to this page to start the pilot.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-[2rem] bg-panel p-4 text-ink shadow-2xl sm:p-7" aria-labelledby="pilot-checkout-heading">
      <div className="mb-5 px-2 pt-2">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Secure payment</p>
        <h3 id="pilot-checkout-heading" className="mt-2 text-2xl font-bold">Start the pilot — $450 deposit today</h3>
        <p className="mt-2 text-sm text-muted">The payment form stays inside SolveLang and is securely provided by Stripe. We accept cards and Link, processed securely by Stripe.</p>
      </div>

      {error ? (
        <div role="alert" className="mx-2 mb-5 rounded-2xl border border-danger bg-danger-soft p-5 text-sm font-medium text-danger">
          <p>{error}</p>
        </div>
      ) : null}

      {phase === "preparing" ? <div className="grid min-h-[420px] place-items-center text-sm font-medium text-muted">Loading secure checkout…</div> : null}

      {phase === "creating" ? <div className="grid min-h-[420px] place-items-center text-sm font-medium text-muted">Preparing your secure payment form…</div> : null}

      {(phase === "pay" || phase === "confirming") ? (
        <div className="mx-2">
          <div ref={mountRef} aria-label="Secure Stripe payment form" />
          {payError ? (
            <div role="alert" className="mt-4 rounded-2xl border border-danger bg-danger-soft p-4 text-sm font-medium text-danger">
              <p>{payError}</p>
            </div>
          ) : null}
          <p className="mt-5 text-sm leading-6 text-muted">
            Due today: <strong className="text-ink">$450.00</strong> — the pilot deposit. The $450 balance is invoiced on delivery of the week-1 summary.
          </p>
          <button
            type="button"
            disabled={phase === "confirming"}
            onClick={() => void confirmPayment()}
            className="mt-4 w-full rounded-xl bg-canvas px-4 py-3 text-sm font-semibold text-ink hover:bg-panel-alt disabled:opacity-60"
          >
            {phase === "confirming" ? "Processing…" : "Pay $450.00"}
          </button>
        </div>
      ) : null}

      {(phase === "form" || phase === "creating") ? (
        <div className="mx-2">
          <p className="text-sm leading-6 text-muted">Pilot for {email}</p>

          <label htmlFor="pilot-repo" className="mt-5 block text-sm font-semibold text-body">Pilot repository (optional)</label>
          <input
            id="pilot-repo"
            type="text"
            value={repo}
            onChange={(event) => setRepo(event.target.value)}
            placeholder="owner/repo"
            autoComplete="off"
            className="mt-2 w-full rounded-xl border border-line-strong px-4 py-3 text-sm text-ink outline-none focus:border-accent"
          />
          {!repoValid ? (
            <p className="mt-2 text-sm font-medium text-danger">Use the owner/repo form, for example acme/widgets.</p>
          ) : null}
          <p className="mt-2 text-sm leading-6 text-muted">One repository per pilot. You can also name it in the kickoff email instead.</p>

          <div className="mt-5">
            <PilotTurnstile onToken={setTurnstileToken} resetSignal={turnstileReset} />
          </div>

          <p className="mt-4 text-sm leading-6 text-muted">
            Due today: <strong className="text-ink">$450.00</strong> deposit. Total pilot price $900 — the $450 balance is due on delivery of the week-1 summary.
          </p>
          <button
            type="button"
            disabled={busy || !accountReady || !repoValid || turnstilePending}
            onClick={() => void startPayment()}
            className="mt-5 w-full rounded-xl bg-canvas px-4 py-3 text-sm font-semibold text-ink hover:bg-panel-alt disabled:opacity-60"
          >
            {busy ? "Preparing…" : "Continue to payment — pay $450 deposit"}
          </button>
          <p className="mt-5 text-xs leading-5 text-muted">
            UPCOMINGSOUNDS S.R.L. is the operator and merchant; your statement may show that name. Stripe securely processes payment details, and SolveLang never receives your full card number. Review the amount Stripe actually displays at checkout before confirming payment.
          </p>
          <p className="mt-3 text-xs leading-5 text-muted">Review the <Link className="underline" href="/terms/">Terms</Link>, <Link className="underline" href="/refund-policy/">Refund Policy</Link>, and <Link className="underline" href="/billing/">Billing FAQ</Link> before purchase.</p>
        </div>
      ) : null}
    </section>
  );
}
