import assert from "node:assert/strict";
import test from "node:test";
import { createDynamoCustomerAuthStore } from "../src/customer-auth-store.js";

function clientWith(handler) {
  return { send: handler };
}

test("source throttling uses a bounded atomic counter", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    return {};
  }), "auth-table");

  assert.equal(
    await store.reserveSourceRequest({ sourceKey: "source", window: 42, limit: 10, expiresAt: 120 }),
    "created",
  );
  assert.deepEqual(commands[0].Key, { authKey: "source#source#42" });
  assert.equal(commands[0].ConditionExpression, "attribute_not_exists(#count) OR #count < :limit");
  assert.equal(commands[0].ExpressionAttributeValues[":limit"], 10);
});

test("email throttling can replace an expired Dynamo record", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    return {};
  }), "auth-table");

  assert.equal(await store.reserveEmailRequest({ throttleKey: "abc", now: 100, expiresAt: 160 }), "created");
  assert.equal(commands[0].ConditionExpression, "attribute_not_exists(authKey) OR expiresAt <= :now");
  assert.deepEqual(commands[0].ExpressionAttributeValues, { ":now": 100 });
});

test("active throttles are classified without hiding Dynamo failures", async () => {
  const limited = createDynamoCustomerAuthStore(clientWith(async () => {
    const error = new Error("conditional");
    error.name = "ConditionalCheckFailedException";
    throw error;
  }), "auth-table");
  assert.equal(await limited.reserveEmailRequest({ throttleKey: "abc", now: 100, expiresAt: 160 }), "limited");
  assert.equal(
    await limited.reserveSourceRequest({ sourceKey: "source", window: 1, limit: 10, expiresAt: 160 }),
    "limited",
  );

  const failed = createDynamoCustomerAuthStore(clientWith(async () => {
    throw new Error("Dynamo unavailable");
  }), "auth-table");
  await assert.rejects(
    () => failed.reserveEmailRequest({ throttleKey: "abc", now: 100, expiresAt: 160 }),
    /Dynamo unavailable/,
  );
  await assert.rejects(
    () => failed.reserveSourceRequest({ sourceKey: "source", window: 1, limit: 10, expiresAt: 160 }),
    /Dynamo unavailable/,
  );
});

test("magic-link consumption checks account auth version before the atomic fingerprint condition", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    if (commands.length === 1) {
      return {
        Item: {
          kind: "magic",
          authKey: "magic#token",
          accountId: "acct_1",
          email: "dev@example.com",
          authVersion: 2,
          expiresAt: 200,
        },
      };
    }
    if (commands.length === 2) {
      return {
        Item: {
          authKey: "account#acct_1",
          kind: "account",
          accountId: "acct_1",
          email: "dev@example.com",
          authVersion: 2,
        },
      };
    }
    const error = new Error("transaction canceled");
    error.name = "TransactionCanceledException";
    throw error;
  }), "auth-table");

  const result = await store.consumeMagicLinkAndCreateSession({
    tokenId: "token",
    presentedFingerprint: "wrong-fingerprint",
    now: 100,
    session: { sessionId: "session", secretFingerprint: "session-fingerprint", authVersion: 1, expiresAt: 300 },
  });
  assert.equal(result, undefined);
  const deletion = commands[2].TransactItems[0].Delete;
  assert.match(deletion.ConditionExpression, /secretFingerprint = :fingerprint/);
  assert.equal(deletion.ExpressionAttributeValues[":fingerprint"], "wrong-fingerprint");
  assert.equal(commands[2].TransactItems[1].Put.Item.authVersion, 2);
});

test("a magic link issued before an auth-version change is rejected", async () => {
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    if (command.input.Key?.authKey === "magic#token") {
      return {
        Item: {
          kind: "magic",
          authKey: "magic#token",
          accountId: "acct_1",
          email: "dev@example.com",
          authVersion: 2,
          expiresAt: 200,
        },
      };
    }
    return {
      Item: {
        authKey: "account#acct_1",
        kind: "account",
        accountId: "acct_1",
        email: "dev@example.com",
        authVersion: 3,
      },
    };
  }), "auth-table");

  assert.equal(await store.consumeMagicLinkAndCreateSession({
    tokenId: "token",
    presentedFingerprint: "fingerprint",
    now: 100,
    session: { sessionId: "session", secretFingerprint: "session-fingerprint", expiresAt: 300 },
  }), undefined);
});

test("verified accounts start at auth version one without overwriting an existing identity", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    if (commands.length === 1) return {};
    return {
      Item: {
        authKey: "account#acct_1",
        kind: "account",
        accountId: "acct_1",
        email: "dev@example.com",
        authVersion: 1,
      },
    };
  }), "auth-table");

  const account = await store.ensureAccount({
    accountId: "acct_1",
    email: "dev@example.com",
    createdAt: "2026-08-12T22:00:00.000Z",
  });
  assert.equal(commands[0].Item.kind, "account");
  assert.equal(commands[0].Item.authVersion, 1);
  assert.equal(commands[0].ConditionExpression, "attribute_not_exists(authKey)");
  assert.equal(account.email, "dev@example.com");
});

test("initial credential setup atomically claims username, bumps auth version, and refreshes only the current session", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    if (commands.length === 1) {
      return {
        Item: {
          authKey: "account#acct_1",
          kind: "account",
          accountId: "acct_1",
          email: "dev@example.com",
          authVersion: 1,
        },
      };
    }
    return {};
  }), "auth-table");

  const result = await store.setCredentials({
    accountId: "acct_1",
    sessionId: "session_1",
    username: "devuser",
    passwordSalt: "salt",
    passwordHash: "hash",
    passwordScheme: "scrypt-v1",
    passwordUpdatedAt: "2026-08-12T22:00:00.000Z",
  });
  assert.equal(result, "updated");
  const transaction = commands[1].TransactItems;
  assert.equal(transaction.length, 3);
  assert.deepEqual(transaction[0].Put.Item, {
    authKey: "username#devuser",
    kind: "username",
    username: "devuser",
    accountId: "acct_1",
    createdAt: "2026-08-12T22:00:00.000Z",
  });
  assert.equal(transaction[0].Put.ConditionExpression, "attribute_not_exists(authKey)");
  assert.match(transaction[1].Update.ConditionExpression, /attribute_not_exists\(username\)/);
  assert.equal(transaction[1].Update.ExpressionAttributeValues[":nextAuthVersion"], 2);
  assert.equal(transaction[2].Update.Key.authKey, "session#session_1");
  assert.equal(transaction[2].Update.ExpressionAttributeValues[":nextAuthVersion"], 2);
  assert.match(transaction[2].Update.ConditionExpression, /accountId = :accountId/);
});

test("password replacement increments the account version and current session together", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    if (commands.length === 1) {
      return {
        Item: {
          authKey: "account#acct_1",
          kind: "account",
          accountId: "acct_1",
          email: "dev@example.com",
          username: "devuser",
          authVersion: 4,
        },
      };
    }
    return {};
  }), "auth-table");

  assert.equal(await store.setCredentials({
    accountId: "acct_1",
    sessionId: "session_1",
    username: "devuser",
    passwordSalt: "new-salt",
    passwordHash: "new-hash",
    passwordScheme: "scrypt-v1",
    passwordUpdatedAt: "2026-08-12T22:05:00.000Z",
  }), "updated");
  const transaction = commands[1].TransactItems;
  assert.equal(transaction.length, 2);
  assert.equal(transaction[0].Update.Key.authKey, "account#acct_1");
  assert.match(transaction[0].Update.UpdateExpression, /passwordHash/);
  assert.equal(transaction[0].Update.ExpressionAttributeValues[":username"], "devuser");
  assert.equal(transaction[0].Update.ExpressionAttributeValues[":currentAuthVersion"], 4);
  assert.equal(transaction[0].Update.ExpressionAttributeValues[":nextAuthVersion"], 5);
  assert.equal(transaction[1].Update.Key.authKey, "session#session_1");
  assert.equal(transaction[1].Update.ExpressionAttributeValues[":nextAuthVersion"], 5);
});

test("password sessions use a conditional write and preserve account ownership and auth version", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    return {};
  }), "auth-table");

  await store.putSession({
    session: {
      sessionId: "session",
      secretFingerprint: "fingerprint",
      authVersion: 3,
      createdAt: "2026-08-12T22:00:00.000Z",
      expiresAt: 999,
    },
    accountId: "acct_1",
    email: "dev@example.com",
  });
  assert.equal(commands[0].Item.authKey, "session#session");
  assert.equal(commands[0].Item.accountId, "acct_1");
  assert.equal(commands[0].Item.authVersion, 3);
  assert.equal(commands[0].ConditionExpression, "attribute_not_exists(authKey)");
});

test("session revocation uses the supplied clock value", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    return {};
  }), "auth-table");
  await store.revokeSession("session", "2026-07-29T20:00:00.000Z");
  assert.equal(
    commands[0].ExpressionAttributeValues[":expiresAt"],
    Date.parse("2026-07-29T20:00:00.000Z") / 1_000,
  );
});

test("revoke-all bumps the account version and revokes the initiating session in one transaction", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    if (command.input.Key?.authKey === "account#acct_1") {
      return {
        Item: {
          authKey: "account#acct_1",
          kind: "account",
          accountId: "acct_1",
          email: "dev@example.com",
          authVersion: 2,
        },
      };
    }
    return {};
  }), "auth-table");

  assert.equal(
    await store.revokeAllSessions({ accountId: "acct_1", sessionId: "sess_1", updatedAt: "2026-07-29T16:00:00.000Z" }),
    "updated",
  );
  assert.equal(commands.length, 2);
  const [accountUpdate, sessionUpdate] = commands[1].TransactItems.map((item) => item.Update);
  assert.deepEqual(accountUpdate.Key, { authKey: "account#acct_1" });
  assert.match(accountUpdate.ConditionExpression, /authVersion = :currentAuthVersion/);
  assert.equal(accountUpdate.ExpressionAttributeValues[":nextAuthVersion"], 3);
  assert.deepEqual(sessionUpdate.Key, { authKey: "session#sess_1" });
  assert.match(sessionUpdate.UpdateExpression, /revokedAt = :revokedAt/);
  assert.equal(sessionUpdate.ExpressionAttributeValues[":revokedAt"], "2026-07-29T16:00:00.000Z");
  assert.equal(
    sessionUpdate.ExpressionAttributeValues[":expiresAt"],
    Math.floor(Date.parse("2026-07-29T16:00:00.000Z") / 1_000),
  );
});

test("revoke-all reports canceled transactions as conflicts and unknown accounts as missing", async () => {
  const canceled = createDynamoCustomerAuthStore(clientWith(async (command) => {
    if (command.input.Key?.authKey === "account#acct_1") {
      return {
        Item: {
          authKey: "account#acct_1",
          kind: "account",
          accountId: "acct_1",
          email: "dev@example.com",
          authVersion: 1,
        },
      };
    }
    const error = new Error("transaction canceled");
    error.name = "TransactionCanceledException";
    throw error;
  }), "auth-table");
  assert.equal(
    await canceled.revokeAllSessions({ accountId: "acct_1", sessionId: "sess_1", updatedAt: "2026-07-29T16:00:00.000Z" }),
    "conflict",
  );

  const missing = createDynamoCustomerAuthStore(clientWith(async () => ({})), "auth-table");
  assert.equal(
    await missing.revokeAllSessions({ accountId: "acct_missing", sessionId: "sess_1", updatedAt: "2026-07-29T16:00:00.000Z" }),
    "missing",
  );
});

test("ensureAccount writes first-touch attribution only at creation (SEO P0)", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    if (commands.length === 1) return {};
    return {
      Item: {
        authKey: "account#acct_1",
        kind: "account",
        accountId: "acct_1",
        email: "dev@example.com",
        authVersion: 1,
      },
    };
  }), "auth-table");

  await store.ensureAccount({
    accountId: "acct_1",
    email: "dev@example.com",
    createdAt: "2026-11-28T12:00:00.000Z",
    attribution: { utmSource: "solve-lang.com", utmMedium: "seo", utmCampaign: "minutes-cost" },
  });
  assert.equal(commands[0].Item.firstTouchSource, "solve-lang.com");
  assert.equal(commands[0].Item.firstTouchMedium, "seo");
  assert.equal(commands[0].Item.firstTouchCampaign, "minutes-cost");
  // The conditional create is what makes it first-touch: an existing
  // account is never rewritten by ensureAccount.
  assert.equal(commands[0].ConditionExpression, "attribute_not_exists(authKey)");
});

test("listAccounts scans only account records with cursor passthrough", async () => {
  const commands = [];
  const store = createDynamoCustomerAuthStore(clientWith(async (command) => {
    commands.push(command.input);
    return {
      Items: [{ authKey: "account#acct_x", kind: "account", accountId: "acct_x", email: "x@example.com" }],
      LastEvaluatedKey: { authKey: "account#acct_x" },
    };
  }), "auth-table");

  const page = await store.listAccounts({ limit: 25, exclusiveStartKey: { authKey: "account#acct_prev" } });
  assert.equal(commands[0].TableName, "auth-table");
  assert.equal(commands[0].FilterExpression, "kind = :account");
  assert.deepEqual(commands[0].ExpressionAttributeValues, { ":account": "account" });
  assert.equal(commands[0].Limit, 25);
  assert.deepEqual(commands[0].ExclusiveStartKey, { authKey: "account#acct_prev" });
  assert.equal(page.items.length, 1);
  assert.deepEqual(page.lastEvaluatedKey, { authKey: "account#acct_x" });
});
