import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");

function resourceBlock(source, name) {
  const start = source.indexOf(`\n  ${name}:`);
  assert.notEqual(start, -1, `${name} exists in the template`);
  const rest = source.slice(start + 1);
  const next = rest.slice(name.length + 3).search(/\n  [A-Z][A-Za-z0-9]+:/);
  return next === -1 ? rest : rest.slice(0, name.length + 3 + next);
}

function eventBlock(block, name) {
  const match = new RegExp(`\\n        ${name}:\\n          Type: HttpApi\\n          Properties:\\n            ApiId: !Ref ApiAccessHttpApi\\n            Path: ([^\\n]+)\\n            Method: ([A-Z]+)`).exec(block);
  return match ? { path: match[1], method: match[2] } : null;
}

test("the phase-1 admin endpoints are routed on the AdminConsoleFunction satellite", () => {
  const satellite = resourceBlock(template, "AdminConsoleFunction");
  assert.deepEqual(eventBlock(satellite, "AdminAccounts"), { path: "/internal/admin/accounts", method: "GET" });
  assert.deepEqual(eventBlock(satellite, "AdminBalances"), { path: "/internal/admin/balances", method: "GET" });
  assert.deepEqual(eventBlock(satellite, "AdminAccounting"), { path: "/internal/admin/accounting", method: "GET" });
  assert.deepEqual(eventBlock(satellite, "AdminSessionLogin"), { path: "/internal/admin/session/login", method: "POST" });
  // Same code, shared execution role, no policies of its own - the
  // satellite discipline the agent-actions function established.
  assert.match(satellite, /Handler: src\/handler\.handler/);
  assert.match(satellite, /Role: !GetAtt ApiAccessFunctionRole\.Arn/);
  assert.doesNotMatch(satellite, /Policies:/);
  assert.match(template, /\n  AdminConsoleFunctionLogGroup:/);
});

test("the new admin routes stay off ApiAccessFunction (44-event ceiling)", () => {
  const main = resourceBlock(template, "ApiAccessFunction");
  for (const name of ["AdminAccounts", "AdminBalances", "AdminAccounting", "AdminSessionLogin"]) {
    assert.equal(eventBlock(main, name), null, `${name} must not sit on ApiAccessFunction`);
  }
  // The pre-existing admin routes stay exactly where they were.
  assert.deepEqual(eventBlock(main, "AdminCustomers"), { path: "/internal/admin/customers", method: "GET" });
});
