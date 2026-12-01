import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// QA child for the ApiAccessFunction env-scope follow-up: the cure
// relies on a duty split between the two pilot functions, so these
// pins lock the route placement that makes the split sound —
// ApiAccessFunction serves the Stripe webhook (where paid pilot
// deposits become pilot records) and VerificationPilotFunction
// serves the checkout doorway plus the operator reads. If a route
// ever moves, the env scoping pinned in
// verification-pilot-env-scope.test.js must be revisited with it.

const templateUrl = new URL("../template.yaml", import.meta.url);

function resourceBlock(source, name) {
  const start = source.indexOf(`\n  ${name}:`);
  assert.notEqual(start, -1, `${name} exists in the template`);
  const rest = source.slice(start + 1);
  const next = rest.slice(name.length + 3).search(/\n  [A-Z][A-Za-z0-9]+:/);
  return next === -1 ? rest : rest.slice(0, name.length + 3 + next);
}

test("ApiAccessFunction serves the Stripe webhook and holds the pilot table pointer", async () => {
  const source = await readFile(templateUrl, "utf8");
  const block = resourceBlock(source, "ApiAccessFunction");
  assert.ok(block.includes("Path: /stripe/subscriptions/webhook"), "ApiAccessFunction serves the Stripe webhook route");
  assert.ok(
    block.includes("VERIFICATION_PILOT_TABLE: !Ref VerificationPilotTable"),
    "the webhook writer must hold the pilot table pointer",
  );
  assert.ok(
    !block.includes("Path: /customer/verification-pilot/checkout"),
    "ApiAccessFunction must not serve the pilot checkout route (that doorway is VerificationPilotFunction's)",
  );
});

test("VerificationPilotFunction serves the checkout doorway and the operator reads", async () => {
  const source = await readFile(templateUrl, "utf8");
  const block = resourceBlock(source, "VerificationPilotFunction");
  assert.ok(block.includes("Path: /customer/verification-pilot/checkout"), "VerificationPilotFunction serves the checkout doorway");
  assert.ok(block.includes("Path: /internal/verification-pilots"), "VerificationPilotFunction serves the operator list read");
  assert.ok(block.includes("Path: /internal/verification-pilots/{pilotId}"), "VerificationPilotFunction serves the operator single read");
  assert.ok(
    block.includes("STRIPE_VERIFICATION_PILOT_PRICE_ID: !Ref StripeVerificationPilotPriceId"),
    "the checkout function must hold the pilot price pointer",
  );
});
