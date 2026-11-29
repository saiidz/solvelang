import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

const GTM_ID = "GTM-TNDB6T9F";
const LOADER = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
const NOSCRIPT = `https://www.googletagmanager.com/ns.html?id=${GTM_ID}`;

const english = read("app/(english)/layout.tsx");
const romanian = read("app/ro/layout.tsx");

test("english root layout installs GTM exactly once", () => {
  assert.equal(english.split(LOADER).length - 1, 1, "gtm.js loader must appear exactly once");
  assert.equal(english.split(NOSCRIPT).length - 1, 1, "noscript iframe must appear exactly once");
  assert.ok(english.includes("window.dataLayer = window.dataLayer || []"), "dataLayer init missing");
  assert.ok(english.includes("function gtag(){dataLayer.push(arguments);}"), "gtag stub missing");
  assert.ok(english.includes("gtag('js', new Date())"), "gtag js call missing");
  const ids = english.match(/GTM-[A-Z0-9]+/g) ?? [];
  assert.ok(ids.length >= 2 && ids.every((id) => id === GTM_ID), `only ${GTM_ID} may appear, saw ${ids.join(",")}`);
  assert.ok(english.indexOf(LOADER) < english.indexOf("<body"), "loader must be in <head>, before <body>");
  assert.ok(english.indexOf(NOSCRIPT) > english.indexOf("<body"), "noscript iframe must follow <body>");
});

test("romanian legal root layout deliberately carries no GTM", () => {
  // The /ro/* statutory legal pages are pinned unchanged by
  // qa/public-site.test.mjs ("romanian legal segment has its own root
  // layout and unchanged page content"), so the GTM install covers the
  // English site only. This test pins that exclusion as deliberate.
  assert.ok(!romanian.includes("googletagmanager.com"), "ro layout must not load GTM");
  assert.ok(!romanian.includes(GTM_ID), "ro layout must not reference the GTM container");
});
