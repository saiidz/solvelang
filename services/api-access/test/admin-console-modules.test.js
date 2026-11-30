import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const staticDirectory = new URL("../../../admin-console-static/", import.meta.url);

async function source(filename) {
  return readFile(new URL(filename, staticDirectory), "utf8");
}

test("console login is a named login with an on-demand authenticator step", async () => {
  const index = await source("index.html");
  const app = await source("app.js");
  assert.match(index, /id="login-email"/);
  assert.match(index, /id="totp-row" class="hidden"/);
  assert.match(index, /id="login-totp"/);
  assert.match(app, /email: \$\("login-email"\)\.value\.trim\(\)/);
  assert.match(app, /totpCode: totp/);
  assert.match(app, /error\.code === "admin_totp_required"/);
  assert.match(app, /Signed in as \$\{operator\.email\}/);
});

test("console wires the three phase-1 modules to the gateway routes", async () => {
  const index = await source("index.html");
  const app = await source("app.js");
  for (const id of ["accounts-form", "accounts-results", "accounts-more", "balances-load", "balances-results", "accounting-results"]) {
    assert.match(index, new RegExp(`id="${id}"`), id);
  }
  assert.match(app, /request\(`\/accounts\?\$\{params\}`\)/);
  assert.match(app, /request\("\/balances"\)/);
  assert.match(app, /request\(`\/accounting\?\$\{new URLSearchParams\(\{ accountId \}\)\}`\)/);
  assert.match(app, /No Stripe record for this customer\./);
  assert.match(app, /tenant\.paused/);
});

test("console never renders stripe identifiers or raw secret-shaped fields", async () => {
  const app = await source("app.js");
  assert.doesNotMatch(app, /stripeCustomerId|stripeSubscriptionId|cus_[A-Za-z0-9]|sub_[A-Za-z0-9]/);
  assert.doesNotMatch(app, /innerHTML/);
});
