import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const template = await readFile(new URL("../template.yaml", import.meta.url), "utf8");

test("template declares the AdminOperatorEmails parameter with the owner as the default operator", () => {
  assert.match(template, /AdminOperatorEmails:\n\s+Type: String\n\s+Default: saiidzeidan@gmail\.com/);
});

test("every function carrying the admin CRM environment also carries the operator allowlist", () => {
  const crmBlocks = template.match(/API_ADMIN_CRM_ENABLED: !Ref AdminCrmEnabled/g) ?? [];
  const operatorBlocks = template.match(/API_ADMIN_OPERATOR_EMAILS: !Ref AdminOperatorEmails/g) ?? [];
  assert.ok(crmBlocks.length >= 1, "expected at least one admin-serving function");
  assert.equal(operatorBlocks.length, crmBlocks.length);
});
