import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// The production maintenance script (scripts/production-maintenance.mjs)
// requires the StudioAcceptanceOriginConfigured condition in the source
// template: it validates the compiled template against the reviewed
// definition and throws "Missing reviewed Studio acceptance-origin
// condition." without it. Commit 1f11cffd dropped the condition as
// unused (cfn-lint W8001) and every maintenance validation failed from
// Nov 4, 2026 until the restore. These pins keep the condition and the
// script requirement from drifting apart again.

const templateUrl = new URL("../template.yaml", import.meta.url);
const scriptUrl = new URL("../scripts/production-maintenance.mjs", import.meta.url);

const CONDITION_LINE =
  "  StudioAcceptanceOriginConfigured: !Not [!Equals [!Ref StudioAcceptanceOrigin, \"\"]]";

test("template defines StudioAcceptanceOriginConfigured exactly as reviewed", async () => {
  const source = await readFile(templateUrl, "utf8");
  const conditionsStart = source.indexOf("\nConditions:\n");
  assert.notEqual(conditionsStart, -1, "template has a Conditions section");
  const conditions = source.slice(conditionsStart, source.indexOf("\nResources:", conditionsStart));
  assert.equal(
    conditions.includes(`\n${CONDITION_LINE}\n`),
    true,
    "Conditions carries the exact reviewed StudioAcceptanceOriginConfigured definition",
  );
});

test("maintenance script still requires the same condition by name", async () => {
  const script = await readFile(scriptUrl, "utf8");
  assert.equal(
    script.includes("const acceptanceCondition = " + String.fromCharCode(39) + "StudioAcceptanceOriginConfigured" + String.fromCharCode(39) + ";"),
    true,
    "production-maintenance.mjs names StudioAcceptanceOriginConfigured as the required condition",
  );
});

test("template carries the cfn-lint W8001 suppression for the intentional non-use", async () => {
  const source = await readFile(templateUrl, "utf8");
  const metadataStart = source.indexOf("\nMetadata:\n");
  assert.notEqual(metadataStart, -1, "template has a Metadata section");
  const metadata = source.slice(metadataStart, source.indexOf("\nParameters:", metadataStart));
  assert.equal(metadata.includes("cfn-lint:"), true, "Metadata configures cfn-lint");
  assert.equal(metadata.includes("ignore_checks:"), true, "Metadata lists ignored checks");
  assert.equal(metadata.includes("- W8001"), true, "W8001 is the suppressed check");
});
