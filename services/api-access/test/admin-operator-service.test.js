import assert from "node:assert/strict";
import { randomBytes, scrypt as nodeScrypt } from "node:crypto";
import { promisify } from "node:util";
import test from "node:test";
import { createAdminOperatorService } from "../src/admin-operator-service.js";
import { encodeBase32, generateTotpCode, totpStep } from "../src/totp.js";
import { ApiAccessError } from "../src/service.js";

const scrypt = promisify(nodeScrypt);
const ACCOUNT_ID = `acct_${"c".repeat(32)}`;
const EMAIL = "op@example.com";
const PASSWORD = "correct horse battery staple";
const NOW = Date.parse("2026-11-29T17:00:00.000Z");
const TOTP_SECRET = encodeBase32(randomBytes(20));

async function passwordRecord(password) {
  const salt = randomBytes(16).toString("base64url");
  const derived = await scrypt(password, Buffer.from(salt, "base64url"), 32, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return {
    passwordScheme: "scrypt-v1",
    passwordSalt: salt,
    passwordHash: Buffer.from(derived).toString("base64url"),
  };
}

async function fixture({ accountOverrides = {}, state = "active", allowlist = [EMAIL], withProtector = true } = {}) {
  const account = {
    accountId: ACCOUNT_ID,
    email: EMAIL,
    username: "op",
    authVersion: 2,
    ...(await passwordRecord(PASSWORD)),
    ...accountOverrides,
  };
  const service = createAdminOperatorService({
    identityResolver: {
      async resolve({ email }) {
        if (email !== EMAIL) throw new ApiAccessError(404, "account_not_found", "Account was not found.");
        return { accountId: ACCOUNT_ID, matchedBy: "email" };
      },
    },
    authStore: { async getAccount() { return account; } },
    accountAccess: { async getStatus() { return { accountId: ACCOUNT_ID, state, authVersion: 2 }; } },
    allowlist,
    totpProtector: withProtector ? { async decrypt() { return TOTP_SECRET; } } : undefined,
    now: () => NOW,
  });
  return { service, account };
}

async function assertDenied(promise, code = "invalid_credentials") {
  await assert.rejects(promise, (error) => error instanceof ApiAccessError && error.statusCode === 401 && error.code === code);
}

test("operator login succeeds for an allowlisted active account with its own password", async () => {
  const { service } = await fixture();
  const operator = await service.login({ email: "  OP@example.com ", password: PASSWORD });
  assert.deepEqual(operator, { accountId: ACCOUNT_ID, email: EMAIL, username: "op" });
});

test("operator login refuses wrong passwords, non-operators, suspended and unknown accounts with one uniform 401", async () => {
  const { service } = await fixture();
  await assertDenied(service.login({ email: EMAIL, password: "wrong password entirely" }));
  await assertDenied(service.login({ email: "intruder@example.com", password: PASSWORD }));

  const notAllowlisted = await fixture({ allowlist: ["someone-else@example.com"] });
  await assertDenied(notAllowlisted.service.login({ email: EMAIL, password: PASSWORD }));

  const suspended = await fixture({ state: "suspended" });
  await assertDenied(suspended.service.login({ email: EMAIL, password: PASSWORD }));

  const noPassword = await fixture({ accountOverrides: { passwordHash: undefined, passwordSalt: undefined, passwordScheme: undefined } });
  await assertDenied(noPassword.service.login({ email: EMAIL, password: PASSWORD }));
});

test("operator login requires and verifies a TOTP code when the account has TOTP enabled", async () => {
  const { service } = await fixture({
    accountOverrides: {
      totpEnabledAt: "2026-11-01T00:00:00.000Z",
      totpSecretCiphertext: "ciphertext",
    },
  });
  await assertDenied(service.login({ email: EMAIL, password: PASSWORD }), "admin_totp_required");
  await assertDenied(service.login({ email: EMAIL, password: PASSWORD, totpCode: "000000" }));

  const code = generateTotpCode(TOTP_SECRET, totpStep(NOW));
  const operator = await service.login({ email: EMAIL, password: PASSWORD, totpCode: code });
  assert.equal(operator.accountId, ACCOUNT_ID);
});

test("operator login fails closed when TOTP is enabled but no protector is wired", async () => {
  const { service } = await fixture({
    accountOverrides: {
      totpEnabledAt: "2026-11-01T00:00:00.000Z",
      totpSecretCiphertext: "ciphertext",
    },
    withProtector: false,
  });
  await assert.rejects(
    service.login({ email: EMAIL, password: PASSWORD, totpCode: "123456" }),
    (error) => error instanceof ApiAccessError && error.statusCode === 503 && error.code === "admin_totp_unavailable",
  );
});
