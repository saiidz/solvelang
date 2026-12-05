import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const siteRoot = process.cwd();

async function source(relativePath: string): Promise<string> {
  const fullPath = path.join(siteRoot, relativePath);
  assert.equal(existsSync(fullPath), true, `${relativePath} must exist`);
  return readFile(fullPath, "utf8");
}

// Trial Phase 2 Gate B pins (privacy assessment SS7): the transparency
// texts must be live in the site sources before the first claim is
// processed (C13). Every assertion here fails against the pre-Phase-2
// tree and passes once the Gate B texts ship.
test("privacy policy carries the Phase 2 trial section, retention row and cookie sentence", async () => {
  const privacy = await source("app/(english)/privacy-policy/page.tsx");
  // SS7.1 section, inserted after "Payments, accounts and optional services"
  const paymentsAt = privacy.indexOf("Payments, accounts and optional services");
  const trialAt = privacy.indexOf("Free trials and abuse prevention");
  assert.ok(paymentsAt >= 0, "payments section present");
  assert.ok(trialAt > paymentsAt, "trial section follows the payments section");
  for (const phrase of [
    "one trial per person or legal entity",
    "a coded identifier derived from your device and browser characteristics",
    "a coded identifier derived from your network (IP) address",
    "We do not store your raw device details",
    "They are still personal data, and we treat them that way",
    "We keep them for 12 months from the claim, then delete them",
    "A claim is never finally refused by a computer alone",
    "buying any pack activates your account immediately",
    "object to this processing, or request erasure at hello@solve-lang.com",
  ]) {
    assert.ok(privacy.includes(phrase), `privacy section phrase: ${phrase}`);
  }
  // SS7.2 retention row
  assert.ok(
    privacy.includes('"Trial abuse-prevention coded identifiers (device and network hashes, claim records)", "12 months from the trial claim, then deleted."'),
    "retention row for the security store",
  );
  // SS7.3 cookie sentence
  for (const phrase of [
    "SolveLang uses cookies and similar storage that are strictly necessary to deliver and secure the services you request.",
    "We also use Google Tag Manager and Google Analytics (GA4), provided by Google, to understand how this website is used",
    "we also read a small set of device and browser characteristics to create the coded identifier",
    "That check runs only when you claim a trial, and it is used only to prevent trial abuse.",
  ]) {
    assert.ok(privacy.includes(phrase), `cookie sentence phrase: ${phrase}`);
  }
  assert.ok(!privacy.includes("SolveLang currently uses only the cookies"), "old cookie wording replaced");
  assert.ok(!privacy.includes("we do not use analytics or marketing cookies"), "false no-analytics wording replaced");
});

test("terms carry the Phase 2 claim sentence and the v7 version in both legal copies", async () => {
  const [siteCopy, canonicalCopy] = await Promise.all([
    source("app/legal-content.json"),
    readFile(path.join(siteRoot, "../services/entitlements/src/legal-content.json"), "utf8"),
  ]);
  assert.equal(siteCopy, canonicalCopy, "legal copies stay byte-identical");
  const parsed = JSON.parse(siteCopy) as { termsVersion: string; terms: [string, string[]][] };
  assert.equal(parsed.termsVersion, "2026-12-01-v7");
  const tokens = parsed.terms.find(([heading]) => heading === "Tokens, credits, entitlements, and requests");
  assert.ok(tokens, "tokens section present");
  const trialParagraph = tokens[1].find((p) => p.includes("One trial per person/legal entity"));
  assert.ok(trialParagraph, "trial paragraph present");
  assert.ok(
    trialParagraph.endsWith(
      "Trial activation requires claiming the trial in a signed-in SolveLang account, and we may run device and network checks, as described in the Privacy Policy, to enforce the one-trial rule.",
    ),
    "SS7.5 sentence closes the trial paragraph",
  );
});

test("homepage trial line is reconciled with claim activation (SS7.6)", async () => {
  const landing = await source("app/components/homepage/LandingPage.tsx");
  assert.ok(
    landing.includes("Start with 300 free Standard minutes: they are added when you connect GitHub and claim them in your account"),
    "reconciled homepage trial line",
  );
  assert.ok(!landing.includes("added automatically when you connect GitHub"), "old automatic wording gone");
});

test("cookie policy describes Google Analytics truthfully (GTM wording update)", async () => {
  const [privacy, cookie] = await Promise.all([
    source("app/(english)/privacy-policy/page.tsx"),
    source("app/(english)/cookie-policy/page.tsx"),
  ]);
  for (const phrase of [
    "This website uses Google Tag Manager and Google Analytics (GA4), a web analytics service provided by Google",
    "Google Analytics sets cookies (for example _ga and _ga_HQ727J1C5B)",
    "This website does not load advertising pixels, and analytics information is not used for advertising.",
    "the analytics cookies described above",
  ]) {
    assert.ok(cookie.includes(phrase), `cookie policy phrase: ${phrase}`);
  }
  assert.ok(
    !cookie.includes("does not load advertising pixels or third-party web analytics"),
    "false no-analytics claim removed from cookie policy",
  );
  assert.ok(!cookie.includes("does not enable optional tracking"), "false no-tracking claim removed from cookie policy");
  assert.ok(!privacy.includes("we do not use analytics or marketing cookies"), "false no-analytics claim removed from privacy policy");
});

test("privacy and cookie policies describe Microsoft Clarity truthfully (legal-wording stack)", async () => {
  const [privacy, cookie, siteCopy, canonicalCopy] = await Promise.all([
    source("app/(english)/privacy-policy/page.tsx"),
    source("app/(english)/cookie-policy/page.tsx"),
    source("app/legal-content.json"),
    readFile(path.join(siteRoot, "../services/entitlements/src/legal-content.json"), "utf8"),
  ]);
  assert.equal(siteCopy, canonicalCopy, "legal copies stay byte-identical");
  for (const phrase of [
    "We also use Microsoft Clarity, a behavioural analytics service provided by Microsoft, to understand how this website is used",
    "creates heatmaps and session replays",
    "Clarity sets cookies (for example _clck and _clsk) and uses a CLID identifier cookie",
  ]) {
    assert.ok(privacy.includes(phrase), `privacy Clarity phrase: ${phrase}`);
  }
  for (const phrase of [
    "This website also uses Microsoft Clarity, a behavioural analytics service provided by Microsoft.",
    "Clarity sets cookies (for example _clck and _clsk) and uses a CLID identifier cookie",
    "view heatmaps and session replays",
  ]) {
    assert.ok(cookie.includes(phrase), `cookie Clarity phrase: ${phrase}`);
  }
  const parsed = JSON.parse(siteCopy) as { subprocessors: [string, string, string][] };
  const names = parsed.subprocessors.map(([name]) => name);
  assert.ok(names.some((name) => name.includes("Google")), "Google listed as a sub-processor");
  assert.ok(names.some((name) => name.includes("Microsoft")), "Microsoft listed as a sub-processor");
  const google = parsed.subprocessors.find(([name]) => name.includes("Google"));
  const microsoft = parsed.subprocessors.find(([name]) => name.includes("Microsoft"));
  assert.ok(google?.[1].includes("Google Tag Manager and Google Analytics"), "Google purpose names GTM and GA4");
  assert.ok(microsoft?.[1].includes("Microsoft Clarity"), "Microsoft purpose names Clarity");
  // No consent mechanism exists for analytics, so none may be claimed for Clarity.
  for (const text of [privacy, cookie]) {
    for (const sentence of text.split(". ")) {
      if (sentence.includes("Clarity")) {
        assert.ok(!/consent/i.test(sentence), `no consent claim attached to Clarity: ${sentence.slice(0, 80)}`);
      }
    }
  }
  assert.ok(cookie.includes("no accept-all tracking banner is used"), "cookie policy still states no consent banner is used");
});

test("subprocessors list names Google and Microsoft in both legal copies (QA)", async () => {
  const [siteCopy, canonicalCopy, subprocessorsPage] = await Promise.all([
    source("app/legal-content.json"),
    readFile(path.join(siteRoot, "../services/entitlements/src/legal-content.json"), "utf8"),
    source("app/(english)/subprocessors/page.tsx"),
  ]);
  assert.equal(siteCopy, canonicalCopy, "legal copies stay byte-identical");
  assert.ok(!siteCopy.includes("2026-11-30-v6"), "old legal version fully replaced");
  const parsed = JSON.parse(siteCopy) as {
    termsVersion: string;
    subprocessors: [string, string, string][];
  };
  const canonical = JSON.parse(canonicalCopy) as { termsVersion: string };
  assert.equal(parsed.termsVersion, "2026-12-01-v7");
  assert.equal(canonical.termsVersion, "2026-12-01-v7");
  assert.deepEqual(
    parsed.subprocessors.map(([name]) => name),
    [
      "Amazon Web Services, Inc. (AWS)",
      "Stripe, Inc. and Stripe Payments Europe, Limited",
      "Cloudflare, Inc.",
      "Google LLC and Google Ireland Limited",
      "Microsoft Corporation",
    ],
    "subprocessors list carries exactly the five processors in order",
  );
  const google = parsed.subprocessors.find(([name]) => name.includes("Google"));
  assert.ok(google, "Google entry present");
  assert.ok(google[1].includes("Google Tag Manager and Google Analytics"), "Google purpose names both services");
  assert.equal(google[2], "Ireland and the United States", "Google processing location");
  const microsoft = parsed.subprocessors.find(([name]) => name.includes("Microsoft"));
  assert.ok(microsoft, "Microsoft entry present");
  for (const phrase of ["Microsoft Clarity", "heatmaps", "session replay", "usage insights"]) {
    assert.ok(microsoft[1].includes(phrase), `Microsoft purpose phrase: ${phrase}`);
  }
  assert.ok(!/consent/i.test(microsoft[1]), "Microsoft entry claims no consent mechanism");
  assert.ok(!/consent/i.test(google[1]), "Google entry claims no consent mechanism");
  assert.ok(subprocessorsPage.includes("legalContent.subprocessors"), "subprocessors page renders the legal-content list");
});

test("Clarity cookie names are pinned individually in both policies (QA)", async () => {
  const [privacy, cookie] = await Promise.all([
    source("app/(english)/privacy-policy/page.tsx"),
    source("app/(english)/cookie-policy/page.tsx"),
  ]);
  for (const [label, text] of [["privacy", privacy], ["cookie", cookie]] as const) {
    for (const token of ["Microsoft Clarity", "_clck", "_clsk", "CLID"]) {
      assert.ok(text.includes(token), `${label} policy names ${token}`);
    }
    assert.ok(!text.includes("2026-11-30-v6"), `${label} policy carries no stale version reference`);
    for (const sentence of text.split(/(?<=\.)\s+/)) {
      if (sentence.includes("Clarity")) {
        assert.ok(!/consent/i.test(sentence), `${label}: no consent claim attached to Clarity`);
      }
    }
  }
});
