import assert from "node:assert/strict";
import test from "node:test";
import { parseApiAccessEnvironment } from "../src/config.js";

// The operator allowlist env is deliberately scoped to the one
// function serving the operator login (see the template contract).
// Everywhere else the variable is absent, and the parse must yield
// an empty allowlist - which refuses every operator login - rather
// than throwing or defaulting to anyone.
const base = {
  API_ACCESS_MODE: "live",
  API_KEY_PEPPER: "x".repeat(64),
  API_ACCOUNTS_TABLE: "dummy-table",
  API_KEYS_TABLE: "dummy-table",
  API_USAGE_TABLE: "dummy-table",
  API_USAGE_IDEMPOTENCY_TABLE: "dummy-table",
  API_SUBSCRIPTION_EVENTS_TABLE: "dummy-table",
  SITE_ORIGIN: "https://www.solve-lang.com",
  API_ADMIN_CRM_ENABLED: "true",
  API_ADMIN_CRM_TABLE: "dummy-table",
  API_ACCESS_ADMIN_SECRET: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
};

test("an absent operator allowlist parses to an empty list", () => {
  const config = parseApiAccessEnvironment({ ...base });
  assert.deepEqual(config.adminOperatorEmails, []);
});

test("a present operator allowlist parses trimmed and lowercased", () => {
  const config = parseApiAccessEnvironment({
    ...base,
    API_ADMIN_OPERATOR_EMAILS: " SaiidZeidan@Gmail.com, other@example.com ",
  });
  assert.deepEqual(config.adminOperatorEmails, ["saiidzeidan@gmail.com", "other@example.com"]);
});
