import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// QA pins for the Verification Pilot env-scope deploy fix (#1670):
// the pilot variables (STRIPE_VERIFICATION_PILOT_PRICE_ID and
// VERIFICATION_PILOT_TABLE) were originally declared on every
// src/handler.handler function, which pushed GitHubFunction's
// environment to 4133 bytes — over Lambda's 4 KB environment
// limit — and the production Redeploy (run 46308590796) failed
// and rolled back. Only two functions serve the pilot:
// ApiAccessFunction (the Stripe webhook writes the pilot record)
// and VerificationPilotFunction (checkout creation + operator
// reads). These pins keep the variables scoped to exactly those
// two functions so the deploy failure cannot regress silently.

const templateUrl = new URL("../template.yaml", import.meta.url);

const PILOT_VARIABLES = [
  "STRIPE_VERIFICATION_PILOT_PRICE_ID: !Ref StripeVerificationPilotPriceId",
  "VERIFICATION_PILOT_TABLE: !Ref VerificationPilotTable",
];
const PILOT_FUNCTIONS = ["ApiAccessFunction", "VerificationPilotFunction"];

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

test("the two pilot-serving functions declare both pilot variables", async () => {
  const source = await readFile(templateUrl, "utf8");
  for (const name of PILOT_FUNCTIONS) {
    const block = resourceBlock(source, name);
    for (const variable of PILOT_VARIABLES) {
      assert.ok(block.includes(variable), `${name} must declare ${variable.split(":")[0]}`);
    }
  }
});

test("no other function declares the pilot variables (Lambda 4 KB env limit)", async () => {
  const source = await readFile(templateUrl, "utf8");
  const names = serverlessFunctionNames(source);
  assert.ok(names.length > PILOT_FUNCTIONS.length, `expected more functions than the pilot pair, saw ${names.join(", ")}`);
  for (const name of names) {
    if (PILOT_FUNCTIONS.includes(name)) continue;
    const block = resourceBlock(source, name);
    for (const variable of PILOT_VARIABLES) {
      assert.ok(
        !block.includes(variable),
        `${name} must NOT declare ${variable.split(":")[0]} — pilot env is scoped to ${PILOT_FUNCTIONS.join(" + ")}`,
      );
    }
  }
});

test("the pilot variables appear exactly twice each in the whole template", async () => {
  const source = await readFile(templateUrl, "utf8");
  for (const variable of PILOT_VARIABLES) {
    const occurrences = source.split(variable).length - 1;
    assert.equal(occurrences, 2, `${variable.split(":")[0]} must be declared on exactly the two pilot functions`);
  }
});
