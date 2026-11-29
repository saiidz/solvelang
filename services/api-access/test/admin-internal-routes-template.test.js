import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");

function eventBlock(name) {
  const match = new RegExp(`\\n        ${name}:\\n          Type: HttpApi\\n          Properties:\\n            ApiId: !Ref ApiAccessHttpApi\\n            Path: ([^\\n]+)\\n            Method: ([A-Z]+)`).exec(template);
  return match ? { path: match[1], method: match[2] } : null;
}

test("the phase-1 admin endpoints are routed on the HTTP API", () => {
  assert.deepEqual(eventBlock("AdminAccounts"), { path: "/internal/admin/accounts", method: "GET" });
  assert.deepEqual(eventBlock("AdminBalances"), { path: "/internal/admin/balances", method: "GET" });
  assert.deepEqual(eventBlock("AdminAccounting"), { path: "/internal/admin/accounting", method: "GET" });
  assert.deepEqual(eventBlock("AdminSessionLogin"), { path: "/internal/admin/session/login", method: "POST" });
  // The pre-existing admin routes stay exactly as they were.
  assert.deepEqual(eventBlock("AdminCustomers"), { path: "/internal/admin/customers", method: "GET" });
});
