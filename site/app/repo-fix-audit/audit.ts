// SolveLang Repo Fix Audit — the fixed public terms and the pure
// request/success helpers for the audit checkout. The terms here are
// the owner-approved audit terms (Nov 30, 2026: one-time price in
// the $299–499 band, set at $399); the page renders them from these
// constants so the copy and the contract tests cannot drift apart.
//
// Scope honesty is part of the product definition: the autofixes
// are the four deterministic classes in AUDIT_FIX_CLASSES; the
// AUDIT_FINDINGS_ONLY areas are reported, never auto-fixed; and
// coverage is JavaScript/TypeScript-shaped repositories.

export const AUDIT_CHECKOUT_PATH = "/customer/repo-fix-audit/checkout";

export const AUDIT_TERMS = {
  name: "SolveLang Repo Fix Audit",
  priceDollars: 399,
} as const;

export const AUDIT_FIX_CLASSES = [
  "License headers",
  "Import organization",
  "Lint formatting",
  "Error-message wording",
] as const;

export const AUDIT_FINDINGS_ONLY = [
  "Security review",
  "Dependency and secret scanning",
  "Code review",
] as const;

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeAuditRepo(value: string): string | undefined {
  const trimmed = value
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  if (!trimmed) return undefined;
  return REPO_PATTERN.test(trimmed) ? trimmed : undefined;
}

export function isValidAuditRepo(value: string): boolean {
  return normalizeAuditRepo(value) !== undefined;
}

export function isValidAuditEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

export interface AuditCheckoutRequest {
  repo: string;
  turnstileToken?: string;
  requestId: string;
}

// The repository is the deliverable: unlike the pilot, a checkout
// request without a valid owner/repo is not buildable at all.
export function buildAuditCheckoutRequest(input: {
  repo: string;
  turnstileToken?: string;
  requestId: string;
}): AuditCheckoutRequest | null {
  const repo = normalizeAuditRepo(input.repo);
  if (!repo) return null;
  const turnstileToken = input.turnstileToken?.trim();
  return {
    repo,
    ...(turnstileToken ? { turnstileToken } : {}),
    requestId: input.requestId,
  };
}

// Payment confirmation returns to
// /repo-fix-audit/?checkout=success&payment_intent={id}. A success
// claim is made only when checkout=success and a payment_intent
// parameter are present — the bare page (or a hand-typed
// ?checkout=success) shows the normal form. This product has only
// ever had the PaymentIntent shape, so no legacy session parameter
// is accepted.
export function isAuditCheckoutSuccess(search: string): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const paymentIntent = params.get("payment_intent");
  const hasPaymentIntent = typeof paymentIntent === "string" && paymentIntent.trim().length > 0;
  return params.get("checkout") === "success" && hasPaymentIntent;
}
