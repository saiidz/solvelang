import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

// Phase 2 Stage C: the api-access CI workflows moved to the private
// platform repo with the service. Their public copies are deleted so
// the public repo no longer runs (or appears to run) CI over a tree it
// no longer owns. These pins keep the deletion from silently
// reverting: the platform repo carries the live copies.
const MOVED_WORKFLOWS = [
  "api-access-ci.yml",
  "customer-priority-api-ci.yml",
  "customer-priority-foundation-rollout-ci.yml",
];

for (const name of MOVED_WORKFLOWS) {
  test(`moved CI workflow ${name} is absent from the public tree`, () => {
    const url = new URL(`../../../.github/workflows/${name}`, import.meta.url);
    assert.equal(existsSync(url), false);
  });
}
