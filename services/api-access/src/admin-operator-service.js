import { ApiAccessError } from "./service.js";
import { verifyAccountPassword } from "./customer-auth.js";
import { matchingTotpStep } from "./totp.js";

// Named admin operator accounts (the CRS pattern: every admin
// signs in as themselves). Operators are ordinary SolveLang
// accounts in the product's own auth store, gated by ALL of:
//
//   1. the account's email is on the operator allowlist
//      (API_ADMIN_OPERATOR_EMAILS, parsed in config.js);
//   2. the account's access state is "active";
//   3. the password verifies with the product's own scrypt check;
//   4. when the account has TOTP enabled, a current TOTP code
//      verifies through the same protector + step matcher the
//      customer MFA flow uses.
//
// The gateway delegates credential verification here over the
// admin-secret channel and issues its own session cookie; this
// service never creates a session and never returns anything
// beyond the operator's public identity. Every failure except a
// missing TOTP code is the same 401, so a caller cannot tell
// which gate refused. Known v1 limitation: the matched TOTP step
// is not persisted (customer MFA persists it via its challenge
// records), so a code's replay window is its own validity window
// - behind the password, the allowlist and the gateway's login
// throttling.

function totpEnabled(account) {
  return typeof account?.totpEnabledAt === "string" && account.totpEnabledAt.length > 0
    && typeof account?.totpSecretCiphertext === "string" && account.totpSecretCiphertext.length > 0;
}

function denied() {
  return new ApiAccessError(401, "invalid_credentials", "Invalid credentials.");
}

export function createAdminOperatorService({
  identityResolver,
  authStore,
  accountAccess,
  allowlist,
  totpProtector,
  now = Date.now,
}) {
  if (!identityResolver || typeof identityResolver.resolve !== "function") throw new Error("Account identity resolver is required.");
  if (!authStore || typeof authStore.getAccount !== "function") throw new Error("Customer auth store is required.");
  if (!accountAccess || typeof accountAccess.getStatus !== "function") throw new Error("Account access service is required.");
  const allowed = new Set((allowlist ?? []).map((email) => String(email).trim().toLowerCase()).filter(Boolean));

  return {
    async login({ email, password, totpCode } = {}) {
      const presentedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      if (!presentedEmail || typeof password !== "string" || !password) throw denied();

      let lookup;
      try {
        lookup = await identityResolver.resolve({ email: presentedEmail });
      } catch {
        throw denied();
      }
      const account = await authStore.getAccount(lookup.accountId);
      if (!account) throw denied();

      const accountEmail = typeof account.email === "string" ? account.email.trim().toLowerCase() : "";
      if (!accountEmail || accountEmail !== presentedEmail || !allowed.has(accountEmail)) throw denied();

      const access = await accountAccess.getStatus(lookup.accountId);
      if (access?.state !== "active") throw denied();

      if (!(await verifyAccountPassword(account, password))) throw denied();

      if (totpEnabled(account)) {
        if (typeof totpCode !== "string" || !totpCode.trim()) {
          throw new ApiAccessError(401, "admin_totp_required", "An authenticator code is required.");
        }
        if (!totpProtector || typeof totpProtector.decrypt !== "function") {
          throw new ApiAccessError(503, "admin_totp_unavailable", "Authenticator verification is temporarily unavailable.");
        }
        let secret;
        try {
          secret = await totpProtector.decrypt(lookup.accountId, account.totpSecretCiphertext);
        } catch {
          throw new ApiAccessError(503, "admin_totp_unavailable", "Authenticator verification is temporarily unavailable.");
        }
        if (matchingTotpStep(secret, totpCode.trim(), now()) === undefined) throw denied();
      }

      return {
        accountId: lookup.accountId,
        email: accountEmail,
        username: typeof account.username === "string" ? account.username : null,
      };
    },
  };
}
