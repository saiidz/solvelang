import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// The gateway deploy boundary after the admin re-home: the console
// is served on the site origin (www.solve-lang.com/admin), so the
// old "admin origin must differ from the site origin" rule is gone.
// In its place the boundary whitelists exactly the two known console
// origins, so a mistyped or hostile origin value still fails the
// deploy before anything ships.
const workflow = await readFile(
  new URL("../../../.github/workflows/deploy-admin-console-gateway-production.yml", import.meta.url),
  "utf8",
);

test("gateway deploy boundary whitelists the two known console origins", () => {
  assert.match(workflow, /\$ADMIN_ORIGIN" == "https:\/\/admin\.solve-lang\.com"/);
  assert.match(workflow, /\$ADMIN_ORIGIN" == "https:\/\/www\.solve-lang\.com"/);
  assert.doesNotMatch(workflow, /Private admin origin must be separate from the public site origin/);
});

test("gateway deploy boundary also accepts the exact www+apex origin pair", () => {
  assert.match(workflow, /\$ADMIN_ORIGIN" == "https:\/\/www\.solve-lang\.com,https:\/\/solve-lang\.com"/);
});
