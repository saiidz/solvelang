import assert from "node:assert/strict";
import test from "node:test";
import { serializeJsonLd } from "../app/components/jsonLdSerializer.mjs";

test("JSON-LD serialization cannot terminate or alter the surrounding script", () => {
  const hostile = "</script><script>alert('jsonld-xss')</script>&\u2028\u2029";
  const serialized = serializeJsonLd({ name: hostile });

  assert.doesNotMatch(serialized, /<\/?script/i);
  assert.doesNotMatch(serialized, /[<>&\u2028\u2029]/);
  assert.equal(JSON.parse(serialized).name, hostile);
});

test("JSON-LD serialization remains valid for ordinary structured data", () => {
  const data = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "SolveLang",
  };

  assert.deepEqual(JSON.parse(serializeJsonLd(data)), data);
  assert.equal(serializeJsonLd(undefined), "null");
});

test("every application/ld+json script in site/app goes through JsonLd / serializeJsonLd", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const { dirname, join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");

  const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "app");
  const walk = (dir) => {
    const out = [];
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (/\.(tsx?|mjs|jsx?)$/.test(ent.name)) out.push(full);
    }
    return out;
  };

  for (const file of walk(appRoot)) {
    if (file.endsWith("JsonLd.tsx")) continue;
    const src = readFileSync(file, "utf8");
    assert.doesNotMatch(
      src,
      /application\/ld\+json[\s\S]{0,160}JSON\.stringify/,
      `Raw JSON.stringify inside application/ld+json found in ${file}`,
    );
  }
});
