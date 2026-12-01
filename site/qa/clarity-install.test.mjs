import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const repoRoot = path.resolve(root, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

const CLARITY_ID = "zm2iqwj9hv";
const CLARITY_TAG = "https://www.clarity.ms/tag/";

const english = read("app/(english)/layout.tsx");
const romanian = read("app/ro/layout.tsx");

test("english root layout installs Clarity exactly once with the SolveLang project ID", () => {
  assert.equal(english.split(CLARITY_ID).length - 1, 1, "Clarity project ID must appear exactly once");
  assert.equal(english.split(CLARITY_TAG).length - 1, 1, "Clarity loader URL must appear exactly once");
  assert.ok(english.includes('const clarityProjectId = "zm2iqwj9hv"'), "Clarity project ID constant missing");
  assert.ok(english.includes("__html: clarityScript"), "Clarity script tag missing from the layout head");
  assert.ok(
    english.indexOf("__html: gtmDataLayerScript") < english.indexOf("__html: clarityScript"),
    "Clarity script tag must be placed after the GTM block in the head",
  );
  assert.ok(english.indexOf("__html: clarityScript") < english.indexOf("<body"), "Clarity script tag must be in <head>, before <body>");
});

test("romanian root layout deliberately carries no Clarity", () => {
  assert.ok(!romanian.includes("clarity.ms"), "ro layout must not load Clarity");
  assert.ok(!romanian.includes(CLARITY_ID), "ro layout must not reference the Clarity project ID");
  assert.ok(!romanian.toLowerCase().includes("clarity"), "ro layout must not reference Clarity at all");
});

test("admin console surface carries no Clarity", () => {
  const adminDir = path.join(repoRoot, "admin-console-static");
  const stack = [adminDir];
  const files = [];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else files.push(full);
    }
  }
  assert.ok(files.length > 0, "admin console surface must exist for the exclusion pin");
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.ok(!content.includes(CLARITY_ID), `${path.relative(repoRoot, file)} must not reference the Clarity project ID`);
    assert.ok(!content.includes("clarity.ms"), `${path.relative(repoRoot, file)} must not load Clarity`);
  }
});
