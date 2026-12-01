import { randomUUID } from "node:crypto";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// The error codes Cloudflare's siteverify endpoint can return (the
// documented set). Only these strings are ever copied into a log
// record — the token and the secret never appear in diagnostics.
const TURNSTILE_ERROR_CODES = new Set([
  "missing-input-secret",
  "invalid-input-secret",
  "missing-input-response",
  "invalid-input-response",
  "bad-request",
  "timeout-or-duplicate",
  "internal-error",
]);

// Server-side Cloudflare Turnstile verification for the public auth routes,
// mirroring services/entitlements: the token, the client IP and a fresh
// idempotency key go to the canonical siteverify endpoint, and the result
// must be a success for this hostname and the expected action. Every
// failure — missing token, network error, timeout, malformed reply,
// hostname/action mismatch — returns false (fail closed): the caller then
// sends nothing and creates nothing. Failures are logged with the
// siteverify error codes and the failure reason (never the token or the
// secret) so a rejected legitimate check can be diagnosed from the logs.
export function createTurnstileVerifier({ secret, expectedHostname, fetchImpl = fetch, createIdempotencyKey = randomUUID, logger = console } = {}) {
  if (typeof secret !== "string" || !secret) throw new Error("Turnstile secret is required.");
  if (typeof expectedHostname !== "string" || !expectedHostname) throw new Error("Turnstile expected hostname is required.");

  function logFailure(reason, result) {
    try {
      const record = { type: "turnstile_verify_failed", reason };
      const codes = Array.isArray(result?.["error-codes"])
        ? result["error-codes"].filter((code) => TURNSTILE_ERROR_CODES.has(code))
        : [];
      if (codes.length) record.errorCodes = codes;
      logger.error(record);
    } catch {
      // Diagnostics must not replace the original failure.
    }
  }

  return {
    async verify({ token, remoteIp, expectedAction } = {}) {
      if (typeof token !== "string" || !token || token.length > 2_048) {
        logFailure("missing_token");
        return false;
      }
      let response;
      try {
        response = await fetchImpl(TURNSTILE_VERIFY_URL, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            secret,
            response: token,
            ...(remoteIp ? { remoteip: remoteIp } : {}),
            idempotency_key: createIdempotencyKey(),
          }),
          signal: AbortSignal.timeout(5_000),
        });
      } catch {
        logFailure("transport_error");
        return false;
      }
      if (!response.ok) {
        logFailure("http_error");
        return false;
      }
      const result = await response.json().catch(() => null);
      if (!result?.success) {
        logFailure("rejected", result);
        return false;
      }
      if (result.hostname !== expectedHostname) {
        logFailure("hostname_mismatch", result);
        return false;
      }
      if (result.action !== expectedAction) {
        logFailure("action_mismatch", result);
        return false;
      }
      return true;
    },
  };
}
