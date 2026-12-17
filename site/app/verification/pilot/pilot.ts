// SolveLang Verification Pilot — the fixed public terms and the pure
// request/success helpers for the pilot checkout. The terms here are the
// owner-approved pilot terms (Nov 29, 2026); the page renders them from
// these constants so the copy and the contract tests cannot drift apart.

export const PILOT_CHECKOUT_PATH = "/customer/verification-pilot/checkout";

export const PILOT_TERMS = {
  name: "SolveLang Verification Pilot",
  totalDollars: 900,
  depositDollars: 450,
  balanceDollars: 450,
  durationDays: 14,
  maxPrChecks: 200,
  creditWindowDaysAfterPilotEnd: 14,
} as const;

export const PILOT_POST_PILOT_PLANS = [
  { name: "Starter", monthlyDollars: 100 },
  { name: "Team", monthlyDollars: 200 },
  { name: "Scale", monthlyDollars: 400 },
] as const;

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizePilotRepo(value: string): string | undefined {
  const trimmed = value
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  if (!trimmed) return undefined;
  return REPO_PATTERN.test(trimmed) ? trimmed : undefined;
}

export function isValidPilotRepo(value: string): boolean {
  return value.trim() === "" || normalizePilotRepo(value) !== undefined;
}

export function isValidPilotEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

export interface PilotCheckoutRequest {
  repo?: string;
  turnstileToken?: string;
  requestId: string;
}

export function buildPilotCheckoutRequest(input: {
  repo: string;
  turnstileToken?: string;
  requestId: string;
}): PilotCheckoutRequest | null {
  if (!isValidPilotRepo(input.repo)) return null;
  const repo = normalizePilotRepo(input.repo);
  const turnstileToken = input.turnstileToken?.trim();
  return {
    ...(repo ? { repo } : {}),
    ...(turnstileToken ? { turnstileToken } : {}),
    requestId: input.requestId,
  };
}

// Payment confirmation returns to
// /verification/pilot/?checkout=success&payment_intent={id} (the
// legacy Checkout Session shape used session_id instead and is still
// accepted). A success claim is made only when checkout=success and a
// payment_intent or session_id parameter are present — the bare page
// (or a hand-typed ?checkout=success) shows the normal form.
export function isPilotCheckoutSuccess(search: string): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const paymentIntent = params.get("payment_intent");
  const sessionId = params.get("session_id");
  const hasPaymentIntent = typeof paymentIntent === "string" && paymentIntent.trim().length > 0;
  const hasSessionId = typeof sessionId === "string" && sessionId.trim().length > 0;
  return params.get("checkout") === "success" && (hasPaymentIntent || hasSessionId);
}
