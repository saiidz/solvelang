import {
  createHmac,
  randomBytes as nodeRandomBytes,
  scrypt as nodeScrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { ApiAccessError } from "./service.js";
import { isAllowedStudioOrigin, parseStudioAcceptanceOrigin } from "./studio-acceptance-origin.js";
import { authenticatorUri, encodeBase32, matchingTotpStep } from "./totp.js";

const MAGIC_LINK_TTL_MS = 15 * 60 * 1_000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1_000;
const MFA_CHALLENGE_TTL_MS = 5 * 60 * 1_000;
// A session minted by consuming an email sign-in link (plus the
// authenticator challenge, when one is enabled) has just proven mailbox
// control, so it counts as step-up proof for a credential change this
// long. That keeps email recovery working — the owner can replace a
// forgotten password right after a recovery link — while a session of
// any other origin or age must re-prove before changing credentials.
const RECENT_EMAIL_PROOF_MS = 30 * 60 * 1_000;
const TOTP_SETUP_TTL_MS = 10 * 60 * 1_000;
const EMAIL_THROTTLE_MS = 60 * 1_000;
const SOURCE_THROTTLE_WINDOW_MS = 60 * 1_000;
const SOURCE_THROTTLE_LIMIT = 10;
const PASSWORD_IDENTIFIER_LIMIT = 5;
const MFA_ATTEMPT_LIMIT = 5;
const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 128;
const PASSWORD_SCHEME = "scrypt-v1";
const BACKUP_CODE_COUNT = 10;
const SESSION_COOKIE = "sl_api_session";
const scrypt = promisify(nodeScrypt);

function secureEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function normalizeEmail(value) {
  if (typeof value !== "string") throw new ApiAccessError(400, "invalid_email", "Enter a valid email address.");
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiAccessError(400, "invalid_email", "Enter a valid email address.");
  }
  return email;
}

function normalizeUsername(value) {
  if (typeof value !== "string") throw new ApiAccessError(400, "invalid_username", "Choose a valid username.");
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username) || username.includes("@")) {
    throw new ApiAccessError(400, "invalid_username", "Use 3–32 letters, numbers, dots, underscores, or hyphens.");
  }
  return username;
}

function normalizeIdentifier(value) {
  if (typeof value !== "string") return undefined;
  const identifier = value.trim().toLowerCase();
  if (!identifier || identifier.length > 254) return undefined;
  if (identifier.includes("@")) {
    try {
      return { kind: "email", value: normalizeEmail(identifier) };
    } catch {
      return undefined;
    }
  }
  try {
    return { kind: "username", value: normalizeUsername(identifier) };
  } catch {
    return undefined;
  }
}

function passwordForLogin(value) {
  return typeof value === "string" && value.length > 0 && value.length <= PASSWORD_MAX_LENGTH ? value : undefined;
}

function passwordForSetup(value) {
  if (typeof value !== "string" || value.length < PASSWORD_MIN_LENGTH || value.length > PASSWORD_MAX_LENGTH) {
    throw new ApiAccessError(
      400,
      "invalid_password",
      `Use a password between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`,
    );
  }
  return value;
}

function normalizeSource(value) {
  if (typeof value !== "string") return "unknown";
  const source = value.trim();
  return source && source.length <= 128 && !/[\u0000-\u001f\u007f]/.test(source) ? source : "unknown";
}

function normalizeBackupCode(value) {
  if (typeof value !== "string") return undefined;
  const normalized = value.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-Z2-7]{16}$/.test(normalized) ? normalized : undefined;
}

function authVersionOf(value) {
  if (value === undefined) return 1;
  return Number.isSafeInteger(value) && value >= 1 ? value : undefined;
}

function digest(pepper, purpose, value) {
  return createHmac("sha256", pepper).update(`${purpose}:${value}`).digest("hex");
}

function randomBase64Url(size, randomBytes = nodeRandomBytes) {
  return Buffer.from(randomBytes(size)).toString("base64url");
}

function randomHex(size, randomBytes = nodeRandomBytes) {
  return Buffer.from(randomBytes(size)).toString("hex");
}

function createOpaqueToken(prefix, randomBytes) {
  const id = randomHex(12, randomBytes);
  const secret = randomBase64Url(32, randomBytes);
  return { id, secret, token: `${prefix}_${id}_${secret}` };
}

function parseOpaqueToken(value, prefix, code = "invalid_session", message = "Sign in again to continue.") {
  if (typeof value !== "string") throw new ApiAccessError(401, code, message);
  const match = value.match(new RegExp(`^${prefix}_([a-f0-9]{24})_([A-Za-z0-9_-]{43})$`));
  if (!match) throw new ApiAccessError(401, code, message);
  return { id: match[1], secret: match[2], token: value };
}

// Every value presented under `name`, in header order. A Cookie header
// can legitimately carry the same name twice (a Domain cookie and a
// host-only twin are distinct jar entries), so session parsing must
// consider all of them, not just the first.
function cookieValues(cookieHeader, name) {
  if (typeof cookieHeader !== "string") return [];
  const values = [];
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        values.push(decodeURIComponent(rest.join("=")));
      } catch {
        // Skip an undecodable duplicate; a later twin may still parse.
      }
    }
  }
  return values;
}

// Domain=.solve-lang.com is load-bearing, not cosmetic: the session has
// to reach api.solve-lang.com from top-level browser navigations as well
// as from site fetches — the GitHub install and OAuth flows are plain
// links, and a host-only cookie set through the raw gateway host is never
// sent on a navigation away from that host, which failed
// /github/install/start with invalid_session for signed-in customers.
// The session is only ever set by responses served under solve-lang.com
// (the custom domain fronts sign-in and the GitHub callback), so the
// browser always accepts the Domain attribute when it is emitted.
// handler.js mirrors these cookies for GitHub-issued sessions; the two
// emitters must change together.
function sessionCookie(token, maxAge) {
  return `${SESSION_COOKIE}=${token ? encodeURIComponent(token) : ""}; Path=/; Domain=.solve-lang.com; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`;
}

// Host-only twin of the session cookie: identical attributes, no Domain.
// A browser that picked up a host-only sl_api_session before the Domain
// cookie existed keeps that stale entry as a DISTINCT jar entry and may
// present it first; a Domain-only re-issue never overwrites it, so the
// stale token shadows every fresh sign-in. Emitting the fresh token in
// both variants overwrites the twin and ends the shadow.
function hostOnlySessionCookie(token, maxAge) {
  return `${SESSION_COOKIE}=${token ? encodeURIComponent(token) : ""}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`;
}

// Every session emission (and every clear) carries both variants.
function sessionCookies(token, maxAge) {
  return [sessionCookie(token, maxAge), hostOnlySessionCookie(token, maxAge)];
}

async function derivePassword(password, salt) {
  const result = await scrypt(password, Buffer.from(salt, "base64url"), 32, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return Buffer.from(result).toString("base64url");
}

// Standalone password verification against a stored account
// record - the same scrypt derivation and constant-time compare
// the customer login uses (passwordMatches inside the service),
// exported for the admin operator login, which authenticates
// named operator accounts against this same store but must never
// mint a customer session. The dummy salt only keeps a missing
// account's timing indistinguishable; real accounts always use
// their own stored salt.
export async function verifyAccountPassword(account, password) {
  const dummySalt = Buffer.from("0".repeat(64), "hex").toString("base64url");
  const salt = account?.passwordScheme === PASSWORD_SCHEME && account?.passwordSalt ? account.passwordSalt : dummySalt;
  const derived = await derivePassword(password ?? "invalid-password-value", salt);
  return Boolean(
    password
    && authVersionOf(account?.authVersion)
    && account?.passwordScheme === PASSWORD_SCHEME
    && account?.passwordHash
    && secureEqual(derived, account.passwordHash),
  );
}

function passwordConfigured(account) {
  return Boolean(
    account?.username
    && account?.passwordScheme === PASSWORD_SCHEME
    && account?.passwordHash
    && account?.passwordSalt,
  );
}

function accountTotpState(account) {
  const enabledAt = account?.totpEnabledAt;
  const secretCiphertext = account?.totpSecretCiphertext;
  const enabledAtPresent = enabledAt !== undefined;
  const secretPresent = secretCiphertext !== undefined;
  if (!enabledAtPresent && !secretPresent) return "disabled";
  if (
    typeof enabledAt === "string"
    && enabledAt.length > 0
    && typeof secretCiphertext === "string"
    && secretCiphertext.length > 0
  ) return "enabled";
  return "invalid";
}

function accountTotpEnabled(account) {
  const state = accountTotpState(account);
  if (state === "invalid") {
    throw new ApiAccessError(503, "authenticator_state_invalid", "Authenticator verification is temporarily unavailable.");
  }
  return state === "enabled";
}

export function accountIdForEmail(email, pepper) {
  return `acct_${digest(pepper, "account", normalizeEmail(email)).slice(0, 32)}`;
}

export function createCustomerAuthService({
  store,
  emailGateway,
  pepper,
  previousPepper,
  siteOrigin,
  studioAcceptanceOrigin,
  totpFeatureEnabled = false,
  totpProtector,
  now = Date.now,
  randomBytes = nodeRandomBytes,
}) {
  if (!store || typeof store !== "object") throw new Error("Customer authentication store is required.");
  if (!emailGateway || typeof emailGateway.sendMagicLink !== "function") throw new Error("Customer email gateway is required.");
  if (typeof pepper !== "string" || pepper.length < 32) throw new Error("Customer authentication pepper must contain at least 32 characters.");
  if (previousPepper !== undefined && (typeof previousPepper !== "string" || previousPepper.length < 32)) {
    throw new Error("Previous customer authentication pepper must contain at least 32 characters.");
  }
  // Dual-read rotation window: fingerprint VERIFICATION accepts the current
  // pepper and (when configured) the previous pepper, so sessions, magic
  // links, MFA challenges, and backup codes minted before a rotation keep
  // working until they expire. Everything minted here — sessions, magic
  // links, challenges, backup codes, account IDs — always uses the current
  // pepper. Ephemeral throttle keys and the password timing-equalization
  // salt intentionally stay current-pepper-only: they are recomputed every
  // request and hold no stored state across a rotation.
  const pepperCandidates = [...new Set([pepper, previousPepper].filter((candidate) => typeof candidate === "string"))];

  function candidateDigests(purpose, value) {
    return pepperCandidates.map((candidate) => digest(candidate, purpose, value));
  }

  function digestMatchesAny(purpose, value, expected) {
    return pepperCandidates.some((candidate) => secureEqual(digest(candidate, purpose, value), expected));
  }
  if (typeof siteOrigin !== "string" || !/^https:\/\//.test(siteOrigin)) throw new Error("HTTPS site origin is required.");
  studioAcceptanceOrigin = parseStudioAcceptanceOrigin(studioAcceptanceOrigin, siteOrigin);
  if (totpFeatureEnabled && (!totpProtector || typeof totpProtector.encrypt !== "function" || typeof totpProtector.decrypt !== "function")) {
    throw new Error("TOTP secret protector is required when authenticator 2FA is enabled.");
  }

  function requireTotpSupport() {
    if (!totpFeatureEnabled || !totpProtector) {
      throw new ApiAccessError(503, "authenticator_unavailable", "Authenticator verification is temporarily unavailable.");
    }
  }

  function createSession(timestamp, authVersion = 1, { emailVerifiedAt } = {}) {
    if (!Number.isSafeInteger(authVersion) || authVersion < 1) throw new Error("Customer authentication version is invalid.");
    const session = createOpaqueToken("sess", randomBytes);
    return {
      token: session.token,
      record: {
        sessionId: session.id,
        secretFingerprint: digest(pepper, "session", session.token),
        authVersion,
        createdAt: new Date(timestamp).toISOString(),
        expiresAt: Math.floor((timestamp + SESSION_TTL_MS) / 1_000),
        ...(emailVerifiedAt ? { emailVerifiedAt } : {}),
      },
    };
  }

  function createMfaChallenge(timestamp, authVersion = 1, purpose = "login") {
    if (!Number.isSafeInteger(authVersion) || authVersion < 1) throw new Error("Customer authentication version is invalid.");
    const challenge = createOpaqueToken("mfa", randomBytes);
    return {
      token: challenge.token,
      record: {
        challengeId: challenge.id,
        secretFingerprint: digest(pepper, "mfa-challenge", challenge.token),
        authVersion,
        purpose,
        createdAt: new Date(timestamp).toISOString(),
        expiresAt: Math.floor((timestamp + MFA_CHALLENGE_TTL_MS) / 1_000),
      },
    };
  }

  function sessionResult(session, accountId, email) {
    return {
      accountId,
      email,
      csrfToken: digest(pepper, "csrf", session.token),
      cookie: sessionCookie(session.token, Math.floor(SESSION_TTL_MS / 1_000)),
      cookies: sessionCookies(session.token, Math.floor(SESSION_TTL_MS / 1_000)),
      mfaRequired: false,
    };
  }

  function mfaResult(challenge) {
    return {
      mfaRequired: true,
      challengeToken: challenge.token,
      expiresInSeconds: Math.floor(MFA_CHALLENGE_TTL_MS / 1_000),
    };
  }

  function backupCodeFingerprint(accountId, code) {
    return digest(pepper, "totp-backup", `${accountId}:${code}`);
  }

  function generateBackupCodes(accountId) {
    const codes = [];
    const fingerprints = [];
    const seen = new Set();
    while (codes.length < BACKUP_CODE_COUNT) {
      const normalized = encodeBase32(randomBytes(10));
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      codes.push(normalized.match(/.{1,4}/g).join("-"));
      fingerprints.push(backupCodeFingerprint(accountId, normalized));
    }
    return { codes, fingerprints };
  }

  // True when the session itself is fresh proof of mailbox control: it
  // was minted by an email sign-in link (with the authenticator step,
  // when enabled) within RECENT_EMAIL_PROOF_MS. See the constant.
  function hasRecentEmailProof(session) {
    const verifiedMs = Date.parse(session?.emailVerifiedAt ?? "");
    const nowMs = now();
    return Number.isFinite(verifiedMs) && verifiedMs <= nowMs && nowMs - verifiedMs <= RECENT_EMAIL_PROOF_MS;
  }

  // Security notices are best-effort: the credential change has already
  // committed, so a mail failure must never surface as its failure.
  // Gateways wired without the capability are skipped, not required.
  async function sendSecurityNotice(email, change) {
    if (!email || typeof emailGateway.sendSecurityNotice !== "function") return;
    try {
      await emailGateway.sendSecurityNotice({ email, change });
    } catch {
      // The change stands; the notice is a detection aid, not a gate.
    }
  }

  async function passwordMatches(account, password) {
    const fakeSalt = Buffer.from(digest(pepper, "password-dummy-salt", "constant").slice(0, 32), "hex").toString("base64url");
    const salt = account?.passwordScheme === PASSWORD_SCHEME && account?.passwordSalt ? account.passwordSalt : fakeSalt;
    const derived = await derivePassword(password ?? "invalid-password-value", salt);
    return Boolean(
      password
      && authVersionOf(account?.authVersion)
      && account?.passwordScheme === PASSWORD_SCHEME
      && account?.passwordHash
      && secureEqual(derived, account.passwordHash),
    );
  }

  async function mfaProof(account, presented, { requireFreshTotp = false } = {}) {
    requireTotpSupport();
    if (!accountTotpEnabled(account)) return undefined;
    const code = typeof presented === "string" ? presented.trim() : "";
    if (/^\d{6}$/.test(code)) {
      const secret = await totpProtector.decrypt(account.accountId, account.totpSecretCiphertext);
      const step = matchingTotpStep(secret, code, now());
      if (Number.isSafeInteger(step)) {
        if (requireFreshTotp && Number.isSafeInteger(account.totpLastStep) && step <= account.totpLastStep) return undefined;
        return { totpStep: step };
      }
    }
    const backup = normalizeBackupCode(code);
    if (!backup || !Array.isArray(account.backupCodeFingerprints)) return undefined;
    // Dual-read: backup codes minted under the previous pepper stay valid
    // during a rotation window; the returned fingerprint is the stored one,
    // so consume paths remove exactly the entry that matched.
    for (const candidate of pepperCandidates) {
      const fingerprint = digest(candidate, "totp-backup", `${account.accountId}:${backup}`);
      const backupIndex = account.backupCodeFingerprints.findIndex((stored) => secureEqual(stored, fingerprint));
      if (backupIndex >= 0) return { backupIndex, backupCodeFingerprint: fingerprint };
    }
    return undefined;
  }

  async function requestMagicLink(input, context = {}) {
    const linkOrigin = context.origin === undefined ? siteOrigin : context.origin;
    if (!isAllowedStudioOrigin(linkOrigin, siteOrigin, studioAcceptanceOrigin)) {
      throw new ApiAccessError(403, "invalid_origin", "Request origin is not allowed.");
    }
    const email = normalizeEmail(input?.email);
    const timestamp = now();
    const source = normalizeSource(context.sourceIp);
    const sourceThrottle = await store.reserveSourceRequest({
      sourceKey: digest(pepper, "source-throttle", source),
      window: Math.floor(timestamp / SOURCE_THROTTLE_WINDOW_MS),
      limit: SOURCE_THROTTLE_LIMIT,
      expiresAt: Math.floor((timestamp + 2 * SOURCE_THROTTLE_WINDOW_MS) / 1_000),
    });
    if (sourceThrottle === "limited") return { accepted: true };

    // During a rotation window, an existing account may still be keyed by
    // its previous-pepper account ID. Fall back so the link binds to the
    // real account instead of spawning a duplicate under the new ID.
    let accountId = accountIdForEmail(email, pepper);
    const throttleKey = digest(pepper, "email-throttle", email);
    const throttle = await store.reserveEmailRequest({
      throttleKey,
      now: Math.floor(timestamp / 1_000),
      expiresAt: Math.floor((timestamp + EMAIL_THROTTLE_MS) / 1_000),
    });
    if (throttle === "limited") return { accepted: true };

    let account = await store.getAccount(accountId);
    if (!account && previousPepper) {
      const previousAccountId = accountIdForEmail(email, previousPepper);
      const previousAccount = previousAccountId === accountId ? undefined : await store.getAccount(previousAccountId);
      if (previousAccount) {
        accountId = previousAccountId;
        account = previousAccount;
      }
    }
    const authVersion = authVersionOf(account?.authVersion);
    if (!authVersion) throw new Error("Customer authentication version is invalid.");

    const generated = createOpaqueToken("ml", randomBytes);
    await store.putMagicLink({
      tokenId: generated.id,
      secretFingerprint: digest(pepper, "magic-link", generated.token),
      accountId,
      email,
      authVersion,
      createdAt: new Date(timestamp).toISOString(),
      expiresAt: Math.floor((timestamp + MAGIC_LINK_TTL_MS) / 1_000),
    });
    const url = `${linkOrigin}/account/api-keys/#magic_token=${encodeURIComponent(generated.token)}`;
    await emailGateway.sendMagicLink({ email, url, expiresMinutes: 15 });
    return { accepted: true };
  }

  async function verifyMagicLink(input) {
    const parsed = parseOpaqueToken(input?.token, "ml", "invalid_magic_link", "This sign-in link is invalid or expired.");
    const timestamp = now();
    const session = createSession(timestamp, 1, { emailVerifiedAt: new Date(timestamp).toISOString() });
    const challenge = createMfaChallenge(timestamp, 1, "magic-link");
    // Dual-read: try fingerprints under each candidate pepper. A failed
    // conditional consume changes nothing, so falling back is safe; the
    // first candidate that matches performs the single-use consume.
    let result;
    for (const presentedFingerprint of candidateDigests("magic-link", parsed.token)) {
      result = typeof store.consumeMagicLinkForAuth === "function"
        ? await store.consumeMagicLinkForAuth({
            tokenId: parsed.id,
            presentedFingerprint,
            now: Math.floor(timestamp / 1_000),
            session: session.record,
            mfaChallenge: challenge.record,
          })
        : await store.consumeMagicLinkAndCreateSession({
            tokenId: parsed.id,
            presentedFingerprint,
            now: Math.floor(timestamp / 1_000),
            session: session.record,
          });
      if (result?.accountId && result?.email) break;
    }
    if (!result?.accountId || !result?.email) {
      throw new ApiAccessError(401, "invalid_magic_link", "This sign-in link is invalid or expired.");
    }
    if (result.mfaRequired) {
      requireTotpSupport();
      return mfaResult(challenge);
    }
    await store.ensureAccount({ accountId: result.accountId, email: result.email, createdAt: new Date(timestamp).toISOString() });
    return sessionResult(session, result.accountId, result.email);
  }

  async function loginWithPassword(input, context = {}) {
    const timestamp = now();
    const source = normalizeSource(context.sourceIp);
    const identifier = normalizeIdentifier(input?.identifier);
    const password = passwordForLogin(input?.password);
    const throttleWindow = Math.floor(timestamp / SOURCE_THROTTLE_WINDOW_MS);
    const expiresAt = Math.floor((timestamp + 2 * SOURCE_THROTTLE_WINDOW_MS) / 1_000);

    const sourceThrottle = await store.reserveSourceRequest({
      sourceKey: digest(pepper, "password-source", source),
      window: throttleWindow,
      limit: SOURCE_THROTTLE_LIMIT,
      expiresAt,
    });
    const identifierThrottle = await store.reserveSourceRequest({
      sourceKey: digest(pepper, "password-identifier", identifier?.value ?? "invalid"),
      window: throttleWindow,
      limit: PASSWORD_IDENTIFIER_LIMIT,
      expiresAt,
    });
    if (sourceThrottle === "limited" || identifierThrottle === "limited") {
      throw new ApiAccessError(429, "login_rate_limited", "Sign-in is temporarily unavailable. Try again shortly.");
    }

    let account;
    if (identifier?.kind === "email") {
      account = await store.getAccount(accountIdForEmail(identifier.value, pepper));
      if (!account && previousPepper) {
        // Rotation window: the account may still live under its
        // previous-pepper ID.
        account = await store.getAccount(accountIdForEmail(identifier.value, previousPepper));
      }
    } else if (identifier?.kind === "username") {
      const username = await store.getUsername(identifier.value);
      if (username?.accountId) account = await store.getAccount(username.accountId);
    }

    if (!(await passwordMatches(account, password))) {
      if (account && !passwordConfigured(account)) {
        // The account exists but has no password yet: it arrived
        // through an email sign-in link and password sign-in was
        // never set up. Say so plainly and point at the door that
        // works, instead of the generic wrong-password message that
        // sends the customer in circles. A wrong password on an
        // account WITH a password — and an unknown identifier —
        // keep the generic error below, unchanged.
        throw new ApiAccessError(
          401,
          "password_not_configured",
          "This account does not have a password yet. Sign in with the secure email link, then set up password sign-in from the Sign-in & security section of your account page.",
        );
      }
      throw new ApiAccessError(401, "invalid_credentials", "Email/username or password is incorrect.");
    }
    const version = authVersionOf(account.authVersion);
    if (accountTotpEnabled(account)) {
      requireTotpSupport();
      const challenge = createMfaChallenge(timestamp, version, "password");
      await store.putMfaChallenge({ challenge: challenge.record, accountId: account.accountId, email: account.email });
      return mfaResult(challenge);
    }

    const session = createSession(timestamp, version);
    await store.putSession({ session: session.record, accountId: account.accountId, email: account.email });
    return sessionResult(session, account.accountId, account.email);
  }

  async function verifyMfaChallenge(input, context = {}) {
    requireTotpSupport();
    const parsed = parseOpaqueToken(
      input?.challengeToken,
      "mfa",
      "invalid_mfa_challenge",
      "Authenticator verification is invalid or expired.",
    );
    const timestamp = now();
    const source = normalizeSource(context.sourceIp);
    const sourceThrottle = await store.reserveSourceRequest({
      sourceKey: digest(pepper, "mfa-source", source),
      window: Math.floor(timestamp / SOURCE_THROTTLE_WINDOW_MS),
      limit: SOURCE_THROTTLE_LIMIT,
      expiresAt: Math.floor((timestamp + 2 * SOURCE_THROTTLE_WINDOW_MS) / 1_000),
    });
    if (sourceThrottle === "limited") {
      throw new ApiAccessError(429, "mfa_rate_limited", "Authenticator verification is temporarily unavailable. Try again shortly.");
    }
    // Dual-read: reserve the attempt under whichever candidate pepper
    // minted the challenge fingerprint. A fingerprint mismatch increments
    // nothing, so trying the next candidate is free.
    let presentedFingerprint;
    let challenge;
    for (const candidateFingerprint of candidateDigests("mfa-challenge", parsed.token)) {
      challenge = await store.reserveMfaAttempt({
        challengeId: parsed.id,
        presentedFingerprint: candidateFingerprint,
        now: Math.floor(timestamp / 1_000),
        limit: MFA_ATTEMPT_LIMIT,
      });
      if (challenge) {
        presentedFingerprint = candidateFingerprint;
        break;
      }
    }
    if (!challenge) {
      throw new ApiAccessError(401, "invalid_mfa_challenge", "Authenticator verification is invalid or expired.");
    }
    const account = await store.getAccount(challenge.accountId);
    const version = authVersionOf(account?.authVersion);
    if (!account || !version || version !== challenge.authVersion || !accountTotpEnabled(account)) {
      throw new ApiAccessError(401, "invalid_mfa_challenge", "Authenticator verification is invalid or expired.");
    }
    const proof = await mfaProof(account, input?.code, { requireFreshTotp: true });
    if (!proof) throw new ApiAccessError(401, "invalid_mfa", "Authenticator or backup code is incorrect.");

    const session = createSession(
      timestamp,
      version,
      challenge.purpose === "magic-link" ? { emailVerifiedAt: new Date(timestamp).toISOString() } : {},
    );
    const consumed = await store.consumeMfaChallengeAndCreateSession({
      challenge,
      presentedFingerprint,
      now: Math.floor(timestamp / 1_000),
      session: session.record,
      ...proof,
    });
    if (consumed !== "consumed") {
      throw new ApiAccessError(401, "invalid_mfa", "Authenticator or backup code is incorrect.");
    }
    return sessionResult(session, challenge.accountId, challenge.email);
  }

  async function getProfile(session) {
    const account = await store.getAccount(session?.accountId);
    return {
      username: account?.username ?? null,
      passwordConfigured: passwordConfigured(account),
      totpAvailable: Boolean(totpFeatureEnabled && totpProtector),
      totpEnabled: accountTotpEnabled(account),
      backupCodesRemaining: Number.isSafeInteger(account?.backupCodeCount) ? account.backupCodeCount : 0,
    };
  }

  async function setCredentials(session, input) {
    if (!session?.sessionId || !session?.accountId || !session?.email) {
      throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
    }
    const username = normalizeUsername(input?.username);
    const password = passwordForSetup(input?.password);
    const timestamp = new Date(now()).toISOString();
    await store.ensureAccount({ accountId: session.accountId, email: session.email, createdAt: timestamp });

    // Step-up proof: replacing existing credentials must be proven, or
    // a stolen session cookie becomes silent, persistent takeover. This
    // mirrors the authenticator-change flows — current password, plus a
    // fresh authenticator proof when one is enabled. Proof is excused
    // only when there is nothing to prove against (first-time setup)
    // or the session just proved mailbox control via an email link.
    const existing = await store.getAccount(session.accountId);
    if (passwordConfigured(existing) && !hasRecentEmailProof(session)) {
      if (!(await passwordMatches(existing, passwordForLogin(input?.currentPassword)))) {
        throw new ApiAccessError(401, "invalid_security_proof", "Current password or authenticator code is incorrect.");
      }
      if (accountTotpEnabled(existing)) {
        const proof = await mfaProof(existing, input?.code, { requireFreshTotp: true });
        if (!proof) {
          throw new ApiAccessError(401, "invalid_security_proof", "Current password or authenticator code is incorrect.");
        }
      }
    }

    const salt = randomBase64Url(16, randomBytes);
    const passwordHash = await derivePassword(password, salt);
    const result = await store.setCredentials({
      accountId: session.accountId,
      sessionId: session.sessionId,
      username,
      passwordSalt: salt,
      passwordHash,
      passwordScheme: PASSWORD_SCHEME,
      passwordUpdatedAt: timestamp,
    });
    if (result === "username_locked") {
      throw new ApiAccessError(409, "username_locked", "Your username cannot be changed from this screen.");
    }
    if (result !== "updated") {
      throw new ApiAccessError(409, "username_unavailable", "That username is unavailable or account security changed. Sign in again and try again.");
    }
    const account = await store.getAccount(session.accountId);
    await sendSecurityNotice(account?.email ?? session.email, "password_changed");
    return {
      username,
      passwordConfigured: true,
      totpAvailable: Boolean(totpFeatureEnabled && totpProtector),
      totpEnabled: accountTotpEnabled(account),
      backupCodesRemaining: Number.isSafeInteger(account?.backupCodeCount) ? account.backupCodeCount : 0,
    };
  }

  async function beginTotpSetup(session) {
    requireTotpSupport();
    if (!session?.sessionId || !session?.accountId || !session?.email) throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
    const account = await store.getAccount(session.accountId);
    if (!passwordConfigured(account)) throw new ApiAccessError(409, "password_required", "Set up password sign-in before enabling an authenticator app.");
    if (accountTotpEnabled(account)) throw new ApiAccessError(409, "authenticator_already_enabled", "Authenticator sign-in is already enabled.");
    const secret = encodeBase32(randomBytes(20));
    const secretCiphertext = await totpProtector.encrypt(session.accountId, secret);
    const timestamp = now();
    await store.putTotpPending({
      accountId: session.accountId,
      secretCiphertext,
      createdAt: new Date(timestamp).toISOString(),
      expiresAt: Math.floor((timestamp + TOTP_SETUP_TTL_MS) / 1_000),
    });
    return {
      secret,
      otpauthUri: authenticatorUri({ secret, accountLabel: session.email }),
      expiresInSeconds: Math.floor(TOTP_SETUP_TTL_MS / 1_000),
    };
  }

  async function confirmTotpSetup(session, input) {
    requireTotpSupport();
    if (!session?.sessionId || !session?.accountId || !session?.email) throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
    const account = await store.getAccount(session.accountId);
    if (!passwordConfigured(account) || !(await passwordMatches(account, passwordForLogin(input?.password)))) {
      throw new ApiAccessError(401, "invalid_security_proof", "Password or authenticator code is incorrect.");
    }
    if (accountTotpEnabled(account)) throw new ApiAccessError(409, "authenticator_already_enabled", "Authenticator sign-in is already enabled.");
    const pending = await store.getTotpPending(session.accountId);
    const timestamp = now();
    if (!pending || pending.expiresAt <= Math.floor(timestamp / 1_000)) {
      throw new ApiAccessError(409, "authenticator_setup_expired", "Authenticator setup expired. Start again.");
    }
    const secret = await totpProtector.decrypt(session.accountId, pending.secretCiphertext);
    const step = matchingTotpStep(secret, typeof input?.code === "string" ? input.code.trim() : "", timestamp);
    if (!Number.isSafeInteger(step)) throw new ApiAccessError(401, "invalid_security_proof", "Password or authenticator code is incorrect.");
    const backup = generateBackupCodes(session.accountId);
    const enabledAt = new Date(timestamp).toISOString();
    const result = await store.enableTotp({
      accountId: session.accountId,
      sessionId: session.sessionId,
      secretCiphertext: pending.secretCiphertext,
      enabledAt,
      now: Math.floor(timestamp / 1_000),
      backupCodeFingerprints: backup.fingerprints,
      totpStep: step,
    });
    if (result !== "updated") throw new ApiAccessError(409, "security_state_changed", "Account security changed. Sign in again and retry.");
    await sendSecurityNotice(account?.email ?? session.email, "authenticator_enabled");
    return {
      auth: {
        username: account.username ?? null,
        passwordConfigured: true,
        totpAvailable: true,
        totpEnabled: true,
        backupCodesRemaining: backup.codes.length,
      },
      backupCodes: backup.codes,
    };
  }

  async function regenerateBackupCodes(session, input) {
    requireTotpSupport();
    if (!session?.sessionId || !session?.accountId) throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
    const account = await store.getAccount(session.accountId);
    if (!accountTotpEnabled(account) || !(await passwordMatches(account, passwordForLogin(input?.password)))) {
      throw new ApiAccessError(401, "invalid_security_proof", "Password or authenticator code is incorrect.");
    }
    const proof = await mfaProof(account, input?.code, { requireFreshTotp: true });
    if (!proof) throw new ApiAccessError(401, "invalid_security_proof", "Password or authenticator code is incorrect.");
    const backup = generateBackupCodes(session.accountId);
    const result = await store.rotateBackupCodes({
      accountId: session.accountId,
      sessionId: session.sessionId,
      backupCodeFingerprints: backup.fingerprints,
      updatedAt: new Date(now()).toISOString(),
      proofTotpStep: proof.totpStep,
      proofBackupIndex: proof.backupIndex,
      proofBackupFingerprint: proof.backupCodeFingerprint,
    });
    if (result !== "updated") throw new ApiAccessError(409, "security_state_changed", "Account security changed. Sign in again and retry.");
    await sendSecurityNotice(account?.email ?? session.email, "backup_codes_regenerated");
    return { backupCodes: backup.codes, backupCodesRemaining: backup.codes.length };
  }

  async function disableTotp(session, input) {
    requireTotpSupport();
    if (!session?.sessionId || !session?.accountId) throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
    const account = await store.getAccount(session.accountId);
    if (!accountTotpEnabled(account) || !(await passwordMatches(account, passwordForLogin(input?.password)))) {
      throw new ApiAccessError(401, "invalid_security_proof", "Password or authenticator code is incorrect.");
    }
    const proof = await mfaProof(account, input?.code, { requireFreshTotp: true });
    if (!proof) throw new ApiAccessError(401, "invalid_security_proof", "Password or authenticator code is incorrect.");
    const result = await store.disableTotp({
      accountId: session.accountId,
      sessionId: session.sessionId,
      updatedAt: new Date(now()).toISOString(),
      proofTotpStep: proof.totpStep,
      proofBackupIndex: proof.backupIndex,
      proofBackupFingerprint: proof.backupCodeFingerprint,
    });
    if (result !== "updated") throw new ApiAccessError(409, "security_state_changed", "Account security changed. Sign in again and retry.");
    await sendSecurityNotice(account?.email ?? session.email, "authenticator_disabled");
    return {
      username: account.username ?? null,
      passwordConfigured: passwordConfigured(account),
      totpAvailable: true,
      totpEnabled: false,
      backupCodesRemaining: 0,
    };
  }

  // Sign out everywhere: invalidate every session for the account,
  // including the session making the request. Deliberately requires no
  // password/authenticator proof beyond the authenticated, CSRF-checked
  // session — this is the recovery action for a stolen or lost session, and
  // it grants an attacker holding a session nothing they do not already have.
  async function revokeAllSessions(session) {
    if (!session?.sessionId || !session?.accountId) {
      throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
    }
    const result = await store.revokeAllSessions({
      accountId: session.accountId,
      sessionId: session.sessionId,
      updatedAt: new Date(now()).toISOString(),
    });
    if (result !== "updated") {
      throw new ApiAccessError(409, "security_state_changed", "Account security changed. Sign in again and retry.");
    }
    return {
      accountId: session.accountId,
      currentSessionRevoked: true,
      cookie: sessionCookie("", 0),
      cookies: sessionCookies("", 0),
    };
  }

  async function authenticateToken(raw) {
    const parsed = parseOpaqueToken(raw, "sess");
    const record = await store.getSession(parsed.id);
    const timestamp = Math.floor(now() / 1_000);
    // Dual-read: a session minted under the previous pepper still verifies
    // during a rotation window (it keeps its original expiry).
    if (!record || record.expiresAt <= timestamp || !digestMatchesAny("session", parsed.token, record.secretFingerprint)) {
      throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
    }

    let account = await store.getAccount(record.accountId);
    if (!account) {
      account = await store.ensureAccount({
        accountId: record.accountId,
        email: record.email,
        createdAt: record.createdAt ?? new Date(now()).toISOString(),
      });
    }
    const sessionAuthVersion = authVersionOf(record.authVersion);
    const accountAuthVersion = authVersionOf(account?.authVersion);
    if (
      !account
      || account.email !== record.email
      || !sessionAuthVersion
      || !accountAuthVersion
      || sessionAuthVersion !== accountAuthVersion
    ) {
      throw new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
    }

    return {
      sessionId: parsed.id,
      accountId: record.accountId,
      email: record.email,
      authVersion: accountAuthVersion,
      csrfToken: digest(pepper, "csrf", parsed.token),
      emailVerifiedAt: typeof record.emailVerifiedAt === "string" ? record.emailVerifiedAt : null,
    };
  }

  async function authenticate(cookieHeader) {
    // A browser jar can hold two sl_api_session entries at once — the
    // Domain cookie this service sets and a stale host-only twin from
    // before it — and the header order between them is not ours to
    // choose: the stale twin may be presented first. Try EVERY value
    // and accept the first that verifies; fail closed only when none
    // does. Only an invalid_session rejection moves to the next
    // candidate — a store or account failure must not be masked by a
    // second cookie.
    let lastError;
    for (const raw of cookieValues(cookieHeader, SESSION_COOKIE)) {
      try {
        return await authenticateToken(raw);
      } catch (error) {
        if (!(error instanceof ApiAccessError) || error.code !== "invalid_session") throw error;
        lastError = error;
      }
    }
    throw lastError ?? new ApiAccessError(401, "invalid_session", "Sign in again to continue.");
  }

  function assertCsrf(session, presented) {
    if (!secureEqual(session?.csrfToken, presented)) throw new ApiAccessError(403, "invalid_csrf", "The request could not be verified.");
  }

  async function logout(cookieHeader) {
    // Revoke every parseable session the header presents (a jar can
    // carry the Domain cookie and a host-only twin naming different
    // sessions), then clear BOTH jar entries so neither variant
    // survives sign-out.
    for (const raw of cookieValues(cookieHeader, SESSION_COOKIE)) {
      try {
        const parsed = parseOpaqueToken(raw, "sess");
        await store.revokeSession(parsed.id, new Date(now()).toISOString());
      } catch (error) {
        if (!(error instanceof ApiAccessError)) throw error;
      }
    }
    return sessionCookies("", 0);
  }

  return {
    requestMagicLink,
    verifyMagicLink,
    loginWithPassword,
    verifyMfaChallenge,
    getProfile,
    setCredentials,
    beginTotpSetup,
    confirmTotpSetup,
    regenerateBackupCodes,
    disableTotp,
    revokeAllSessions,
    authenticate,
    assertCsrf,
    logout,
  };
}
