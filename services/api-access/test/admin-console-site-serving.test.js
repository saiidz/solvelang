import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../../../", import.meta.url);

test("amplify build publishes the console files into the site export under /admin", async () => {
  const amplify = await readFile(new URL("amplify.yml", root), "utf8");
  const copy = amplify.match(/mkdir -p out\/admin && cp ([^\n]+) out\/admin\//);
  assert.ok(copy, "the /admin copy step exists");
  for (const filename of ["index.html", "styles.css", "config.js", "app.js"]) {
    assert.match(copy[1], new RegExp(`\\.\\./admin-console-static/${filename}`), filename);
  }
  assert.doesNotMatch(copy[1], /build-release\.mjs/);
  const studio = amplify.indexOf("npm run build:studio-acceptance");
  assert.ok(amplify.indexOf("mkdir -p out/admin") > studio, "copy runs after the site build");
});
