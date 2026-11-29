import { createHmac } from "node:crypto";
import { ApiAccessError } from "./service.js";
import { buildInstallUrl } from "./github-app.js";

// Zero-step onboarding (S2): the signed-in customer's connect link for
// the branded product app (SolveLang Process Solution).
//
// The link's `state` is minted here, server-side only, from the
// caller's session account id - the browser never supplies the tenant
// or the expiry, so there is nothing for it to tamper with: state is
//
//   base64url(JSON { tenantId, exp }) + "." + hex HMAC-SHA256
//
// where the HMAC key is the product binding secret
// (PRODUCT_BINDING_SECRET) over the base64url part, and exp is ten
// minutes after minting in epoch SECONDS - the receiving side's
// verifyBindingState compares exp against epoch seconds, so minting
// in milliseconds would leave every state effectively unexpired
// there. The side that receives the customer back from GitHub's
// install screen re-computes the HMAC with the same secret and
// rejects any state whose signature does not match or whose exp has
// passed. Nothing here logs the secret or the state.
//
// Binding-cure companion: before the link is handed out, the freshly
// minted state is anchored on the Merge Governance service as a
// pending-install intent (POST /bindings/install-intent, admin
// token; the upstream re-verifies the state and records its SHA-256
// fingerprint with a 15-minute TTL). The install callback refuses a
// first-ever bind - a tenant with no recorded GitHub identity -
// unless a live intent matches the returning state, so a link whose
// intent could not be recorded must never be issued: an unconfigured
// Merge Governance pair, a transport failure, or a non-2xx answer
// fails the mint closed with a plain 503, the same discipline as the
// bindings read. For a tenant that already has a recorded identity
// the intent is unnecessary and ignored upstream; recording it
// anyway keeps exactly one code path for every mint.

export const PRODUCT_CONNECT_STATE_TTL_MS = 10 * 60 * 1_000;
export const PRODUCT_CONNECT_STATE_TTL_SECONDS = 10 * 60;

export function mintProductConnectState({ tenantId, bindingSecret, now = Date.now } = {}) {
  if (typeof tenantId !== "string" || !tenantId) throw new Error("Tenant account id is required.");
  if (typeof bindingSecret !== "string" || !bindingSecret) throw new Error("Product binding secret is required.");
  const timestamp = typeof now === "function" ? now() : now;
  const payloadPart = Buffer.from(
    JSON.stringify({ tenantId, exp: Math.floor(timestamp / 1_000) + PRODUCT_CONNECT_STATE_TTL_SECONDS }),
    "utf8",
  ).toString("base64url");
  const signature = createHmac("sha256", bindingSecret).update(payloadPart).digest("hex");
  return `${payloadPart}.${signature}`;
}

export function createProductConnectLinkService({
  bindingSecret,
  slug,
  now = Date.now,
  mgovBaseUrl,
  mgovAdminToken,
  fetchImpl = fetch,
} = {}) {
  if (typeof bindingSecret !== "string" || !bindingSecret) {
    throw new Error("Product connect link requires a binding secret.");
  }
  if (typeof slug !== "string" || !slug) {
    throw new Error("Product connect link requires the product app slug.");
  }
  if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required.");
  const intentBase = typeof mgovBaseUrl === "string" ? mgovBaseUrl.replace(/\/+$/, "") : "";
  const intentConfigured = Boolean(intentBase && typeof mgovAdminToken === "string" && mgovAdminToken);

  function intentUnavailable() {
    return new ApiAccessError(503, "connect_intent_unavailable", "The connect link could not be prepared.");
  }

  async function recordInstallIntent(tenantId, state) {
    if (!intentConfigured) throw intentUnavailable();
    let upstream;
    try {
      upstream = await fetchImpl(`${intentBase}/bindings/install-intent`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "x-admin-token": mgovAdminToken,
        },
        body: JSON.stringify({ tenantId, state }),
      });
    } catch {
      throw intentUnavailable();
    }
    if (!upstream || upstream.ok !== true) throw intentUnavailable();
  }

  return {
    async createConnectLink(tenantId) {
      const state = mintProductConnectState({ tenantId, bindingSecret, now });
      await recordInstallIntent(tenantId, state);
      return { installUrl: buildInstallUrl({ slug, state }) };
    },
  };
}
