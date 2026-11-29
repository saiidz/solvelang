// SIEM webhook delivery (Slice 3, item 2) — every audit record the
// service writes (runs, dismissals, corrections) is also delivered
// to the repo owner's SIEM-shaped webhook endpoint when one is
// configured (VERIFICATION_SIEM_WEBHOOK_URL).
//
// Deliveries are signed: the raw JSON body is HMAC-SHA256'd with the
// shared secret (VERIFICATION_SIEM_WEBHOOK_SECRET) and the hex
// digest rides in the x-solvelang-signature header as
// "sha256=<hex>", the shape receivers already verify for GitHub
// webhooks. A failed delivery is retried with backoff up to a
// bounded number of attempts and then logged — delivery trouble
// never fails a verification run; the audit store remains the
// record of truth and the export (src/export.js) is the
// reconciliation path.

import { createHmac } from "node:crypto";

export function signSiemBody(secret, bodyText) {
  return `sha256=${createHmac("sha256", secret).update(bodyText).digest("hex")}`;
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createSiemDeliverer({
  url,
  secret = "",
  fetchImpl = fetch,
  sleep = defaultSleep,
  maxAttempts = 3,
  log = () => {},
} = {}) {
  const enabled = typeof url === "string" && url !== "";

  async function deliver(event) {
    if (!enabled) return { ok: false, skipped: true, attempts: 0 };
    const bodyText = JSON.stringify(event);
    let attempts = 0;
    while (attempts < maxAttempts) {
      attempts += 1;
      try {
        const response = await fetchImpl(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "user-agent": "solvelang-verification",
            ...(secret
              ? { "x-solvelang-signature": signSiemBody(secret, bodyText) }
              : {}),
          },
          body: bodyText,
        });
        if (response && response.ok) return { ok: true, attempts };
      } catch {
        // Network failure — same retry path as a non-2xx response.
      }
      if (attempts < maxAttempts) {
        await sleep(200 * attempts * attempts);
      }
    }
    log("siem_delivery_failed", `attempts=${attempts}`);
    return { ok: false, attempts };
  }

  return { deliver, enabled };
}
