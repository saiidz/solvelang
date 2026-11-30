import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// QA pins for the Verification Pilot env-scope deploy fixes
// (#1670 + the ApiAccessFunction follow-up): the pilot variables
// were originally declared on every src/handler.handler function,
// which pushed function environments over Lambda's 4 KB limit —
// GitHubFunction measured 4133 bytes in Redeploy run 46308590796,
// and once the pilot pair was scoped off the other functions,
// ApiAccessFunction itself measured 4137 bytes in run 46312820544.
// The split that deploys is duty-based:
//   - VERIFICATION_PILOT_TABLE lives on ApiAccessFunction (the
//     Stripe webhook writes the pilot record) AND on
//     VerificationPilotFunction (operator reads).
//   - STRIPE_VERIFICATION_PILOT_PRICE_ID lives ONLY on
//     VerificationPilotFunction (checkout creation). The checkout
//     service is constructed on every billing-enabled function but
//     fails closed (503) when the price pointer is absent
//     (config.js maps it with `|| undefined`), and ApiAccessFunction
//     serves no checkout route — so the pointer is dead weight
//     there and its bytes are the overage.
// These pins keep the variables scoped exactly so the deploy
// failure cannot regress silently.

const templateUrl = new URL("../template.yaml", import.meta.url);

const PRICE_VARIABLE = "STRIPE_VERIFICATION_PILOT_PRICE_ID: !Ref StripeVerificationPilotPriceId";
const TABLE_VARIABLE = "VERIFICATION_PILOT_TABLE: !Ref VerificationPilotTable";
const TABLE_FUNCTIONS = ["ApiAccessFunction", "VerificationPilotFunction"];
const PRICE_FUNCTIONS = ["VerificationPilotFunction"];

function resourceBlock(source, name) {
  const start = source.indexOf(`\n  ${name}:`);
  assert.notEqual(start, -1, `${name} exists in the template`);
  const rest = source.slice(start + 1);
  const next = rest.slice(name.length + 3).search(/\n  [A-Z][A-Za-z0-9]+:/);
  return next === -1 ? rest : rest.slice(0, name.length + 3 + next);
}

function serverlessFunctionNames(source) {
  const resources = source.slice(source.indexOf("\nResources:"));
  return [...resources.matchAll(/\n  ([A-Z][A-Za-z0-9]+):\n    Type: AWS::Serverless::Function/g)]
    .map((match) => match[1]);
}

test("the pilot table pointer is declared on exactly the webhook writer and the reader", async () => {
  const source = await readFile(templateUrl, "utf8");
  for (const name of TABLE_FUNCTIONS) {
    assert.ok(resourceBlock(source, name).includes(TABLE_VARIABLE), `${name} must declare VERIFICATION_PILOT_TABLE`);
  }
  for (const name of serverlessFunctionNames(source)) {
    if (TABLE_FUNCTIONS.includes(name)) continue;
    assert.ok(!resourceBlock(source, name).includes(TABLE_VARIABLE), `${name} must NOT declare VERIFICATION_PILOT_TABLE`);
  }
  assert.equal(source.split(TABLE_VARIABLE).length - 1, 2, "VERIFICATION_PILOT_TABLE appears exactly twice");
});

test("the pilot price pointer is declared only on the checkout function", async () => {
  const source = await readFile(templateUrl, "utf8");
  for (const name of PRICE_FUNCTIONS) {
    assert.ok(resourceBlock(source, name).includes(PRICE_VARIABLE), `${name} must declare STRIPE_VERIFICATION_PILOT_PRICE_ID`);
  }
  for (const name of serverlessFunctionNames(source)) {
    if (PRICE_FUNCTIONS.includes(name)) continue;
    assert.ok(
      !resourceBlock(source, name).includes(PRICE_VARIABLE),
      `${name} must NOT declare STRIPE_VERIFICATION_PILOT_PRICE_ID — the price pointer lives only on VerificationPilotFunction`,
    );
  }
  assert.equal(source.split(PRICE_VARIABLE).length - 1, 1, "STRIPE_VERIFICATION_PILOT_PRICE_ID appears exactly once");
});
