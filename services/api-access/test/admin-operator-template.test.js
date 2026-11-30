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

test("template declares the AdminOperatorEmails parameter with the owner as the default operator", () => {
  assert.match(template, /AdminOperatorEmails:\n\s+Type: String\n\s+Default: saiidzeidan@gmail\.com/);
});

// The operator allowlist reaches ONLY the function that serves the
// operator session login (AdminConsoleFunction). ApiAccessFunction's
// environment sits at Lambda's 4 KB env ceiling: adding this one
// variable there pushed the rendered environment to 4,136 bytes and
// the production deploy failed (deploy run 46316618372) until the
// variable was scoped to the satellite. Everywhere else the
// allowlist is dead weight - no admin session route is served - so
// it stays off, and an empty allowlist refuses every login attempt.
test("the operator allowlist reaches the admin console satellite only", () => {
  const satellite = resourceBlock(template, "AdminConsoleFunction");
  assert.match(satellite, /API_ADMIN_OPERATOR_EMAILS: !Ref AdminOperatorEmails/);
  const main = resourceBlock(template, "ApiAccessFunction");
  assert.doesNotMatch(main, /API_ADMIN_OPERATOR_EMAILS/);
});
