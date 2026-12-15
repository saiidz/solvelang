import assert from "node:assert/strict";
import test from "node:test";

import {
  buildEmbedSnippet,
  buildResultUrl,
  CI_BILL_CHECK_EMBED_URL,
  CI_BILL_CHECK_URL,
  parseRepoParam,
  parseRepoSlug,
} from "./share-link";

test("parseRepoSlug accepts owner/repo and full GitHub URLs", () => {
  assert.deepEqual(parseRepoSlug("acme/widgets"), { owner: "acme", repo: "widgets" });
  assert.deepEqual(parseRepoSlug("https://github.com/acme/widgets"), { owner: "acme", repo: "widgets" });
  assert.deepEqual(parseRepoSlug("acme/widgets.git"), { owner: "acme", repo: "widgets" });
  assert.deepEqual(parseRepoSlug(" acme/widgets/ "), { owner: "acme", repo: "widgets" });
});

test("parseRepoSlug refuses anything that is not exactly owner/repo", () => {
  assert.equal(parseRepoSlug(""), null);
  assert.equal(parseRepoSlug("acme"), null);
  assert.equal(parseRepoSlug("acme/widgets/extra"), null);
  assert.equal(parseRepoSlug("/widgets"), null);
});

test("parseRepoParam reads the repo query parameter", () => {
  assert.deepEqual(parseRepoParam("?repo=acme/widgets"), { owner: "acme", repo: "widgets" });
  assert.deepEqual(parseRepoParam("?utm=x&repo=acme%2Fwidgets"), { owner: "acme", repo: "widgets" });
  assert.equal(parseRepoParam(""), null);
  assert.equal(parseRepoParam("?repo=not-a-slug"), null);
});

test("buildResultUrl points at the tool page with the repo attached", () => {
  assert.equal(buildResultUrl("acme/widgets"), `${CI_BILL_CHECK_URL}?repo=acme%2Fwidgets`);
});

test("buildEmbedSnippet iframes the embed route, with the repo when given", () => {
  const bare = buildEmbedSnippet();
  assert.ok(bare.includes(`src="${CI_BILL_CHECK_EMBED_URL}"`));
  assert.ok(bare.startsWith("<iframe"));
  const withRepo = buildEmbedSnippet("acme/widgets");
  assert.ok(withRepo.includes(`src="${CI_BILL_CHECK_EMBED_URL}?repo=acme%2Fwidgets"`));
});
