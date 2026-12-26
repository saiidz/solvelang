import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isStudioAcceptanceBuild, isStudioProductionBuild, PRODUCTION_API_BASE_URL, studioBuildEnvironment } from "../scripts/build-studio-acceptance.mjs";

const base = {
  AWS_BRANCH: "studio-acceptance",
  STUDIO_ACCEPTANCE_PREVIEW_ENABLED: "true",
  NEXT_PUBLIC_STUDIO_ACCOUNT_SAVING_ENABLED: "true",
  NEXT_PUBLIC_STUDIO_ACCEPTANCE_PREVIEW: "true",
  NEXT_PUBLIC_API_ACCESS_BASE_URL: PRODUCTION_API_BASE_URL,
};

test("the repository-root Amplify build runs the guarded selector", () => {
  const spec = readFileSync(new URL("../../amplify.yml", import.meta.url), "utf8");
  assert.match(spec, /appRoot:\s*site/);
  assert.match(spec, /rm -f \.env\.production/);
  assert.match(spec, /npm run test:studio-acceptance-build/);
  assert.match(spec, /npm run build:studio-acceptance/);
});

test("account-saving UI is compiled only for the explicitly opted-in acceptance branch", () => {
  assert.equal(isStudioAcceptanceBuild(base), true);
  const accepted = studioBuildEnvironment(base);
  assert.equal(accepted.NEXT_PUBLIC_STUDIO_ACCOUNT_SAVING_ENABLED, "true");
  assert.equal(accepted.NEXT_PUBLIC_STUDIO_ACCEPTANCE_PREVIEW, "true");
  assert.equal(accepted.NEXT_PUBLIC_API_ACCESS_BASE_URL, base.NEXT_PUBLIC_API_ACCESS_BASE_URL);
});

test("production, other PRs, unapproved previews and malformed PR metadata fail closed", () => {
  const cases = [
    { ...base, AWS_BRANCH: "main" },
    { ...base, AWS_BRANCH: "studio-acceptance-copy" },
    { AWS_BRANCH: "studio-acceptance" },
    { ...base, STUDIO_ACCEPTANCE_PREVIEW_ENABLED: "false" },
  ];
  for (const environment of cases) {
    assert.equal(isStudioAcceptanceBuild(environment), false);
    const result = studioBuildEnvironment(environment);
    assert.equal(result.NEXT_PUBLIC_STUDIO_ACCOUNT_SAVING_ENABLED, undefined);
    assert.equal(result.NEXT_PUBLIC_STUDIO_ACCEPTANCE_PREVIEW, undefined);
  }
});

test("an app-wide public flag cannot enable account saving outside the acceptance preview", () => {
  const result = studioBuildEnvironment({ AWS_BRANCH: "main", NEXT_PUBLIC_STUDIO_ACCOUNT_SAVING_ENABLED: "true" });
  assert.equal(result.NEXT_PUBLIC_STUDIO_ACCOUNT_SAVING_ENABLED, undefined);
});

test("production account saving requires an explicit main selector and the verified API", () => {
  const production = { ...base, AWS_BRANCH: "main", STUDIO_PRODUCTION_ACCOUNT_SAVING_ENABLED: "true" };
  assert.equal(isStudioProductionBuild(production), true);
  const result = studioBuildEnvironment(production);
  assert.equal(result.NEXT_PUBLIC_STUDIO_ACCOUNT_SAVING_ENABLED, "true");
  assert.equal(result.NEXT_PUBLIC_STUDIO_ACCEPTANCE_PREVIEW, undefined);
  assert.equal(result.NEXT_PUBLIC_API_ACCESS_BASE_URL, PRODUCTION_API_BASE_URL);
  assert.throws(() => studioBuildEnvironment({ ...production, NEXT_PUBLIC_API_ACCESS_BASE_URL: "https://api.example.test" }), /verified production API/);
});

test("the production selector cannot enable another branch or acceptance preview", () => {
  for (const AWS_BRANCH of ["studio-acceptance-copy", "preview", undefined]) {
    const result = studioBuildEnvironment({ ...base, AWS_BRANCH, STUDIO_PRODUCTION_ACCOUNT_SAVING_ENABLED: "true" });
    assert.equal(result.NEXT_PUBLIC_STUDIO_ACCOUNT_SAVING_ENABLED, undefined);
    assert.equal(result.NEXT_PUBLIC_STUDIO_ACCEPTANCE_PREVIEW, undefined);
  }
  const acceptance = studioBuildEnvironment({ ...base, STUDIO_PRODUCTION_ACCOUNT_SAVING_ENABLED: "true" });
  assert.equal(acceptance.NEXT_PUBLIC_STUDIO_ACCEPTANCE_PREVIEW, "true");
});

test("the acceptance branch cannot build against a non-production API origin", () => {
  assert.throws(() => studioBuildEnvironment({ ...base, NEXT_PUBLIC_API_ACCESS_BASE_URL: "https://api.example.test" }), /verified production API/);
});

test("the verification service public paths proxy to the verify origin before the catch-all", () => {
  const spec = readFileSync(new URL("../../amplify.yml", import.meta.url), "utf8");
  const expected = [
    ["/setup", "https://verify.solve-lang.com/setup"],
    ["/app-manifest-callback", "https://verify.solve-lang.com/app-manifest-callback"],
    ["/install", "https://verify.solve-lang.com/install"],
    ["/webhooks/github", "https://verify.solve-lang.com/webhooks/github"],
  ];
  const catchAllIndex = spec.indexOf("source: '/<*>'");
  assert.ok(catchAllIndex > -1, "the catch-all 404 rule must remain");
  for (const [source, target] of expected) {
    const block = `source: '${source}'\n        target: '${target}'\n        status: '200'`;
    const idx = spec.indexOf(block);
    assert.ok(idx > -1, `missing 200 rewrite for ${source} -> ${target}`);
    assert.ok(idx < catchAllIndex, `rewrite for ${source} must precede the catch-all rule`);
  }
});

test("security headers live in customHttp.yml, not the ignored amplify.yml block", () => {
  const headers = readFileSync(new URL("../../customHttp.yml", import.meta.url), "utf8");
  const spec = readFileSync(new URL("../../amplify.yml", import.meta.url), "utf8");
  assert.match(headers, /appRoot:\s*site/);
  for (const key of [
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "X-Frame-Options",
    "Content-Security-Policy",
  ]) {
    assert.ok(headers.includes(key), `customHttp.yml must set ${key}`);
  }
  // CSP enforced Dec 24, 2026: the report-only window had no collector
  // (no report-uri/report-to), so readiness was proven by headless
  // enforced-equivalent probe (7/7 pages clean). Guard the widened
  // origins the served site actually loads so enforcement cannot
  // silently regress to breaking Clarity/GA4/Stripe/PostHog.
  assert.ok(!headers.includes("- key: 'Content-Security-Policy-Report-Only'"), "CSP must stay enforced, not report-only");
  for (const origin of [
    "https://scripts.clarity.ms",
    "https://www.google-analytics.com",
    "https://m.stripe.network",
    "https://*.posthog.com",
    "https://challenges.cloudflare.com",
  ]) {
    assert.ok(headers.includes(origin), `CSP must allow ${origin}`);
  }
  // Amplify ignores customHeaders in the build spec; keep them out of it.
  assert.ok(!spec.includes("customHeaders:"), "amplify.yml must not carry the ignored customHeaders block");
});

test("/games/ is noindexed via customHttp.yml and stays crawlable", () => {
  const headers = readFileSync(new URL("../../customHttp.yml", import.meta.url), "utf8");
  const robots = readFileSync(new URL("../app/robots.ts", import.meta.url), "utf8");
  // Catch-all first (last match wins per header): the games patterns
  // must come after '**' or the catch-all would win conflicts.
  const catchAll = headers.indexOf("pattern: '**'");
  assert.ok(catchAll > -1, "customHttp.yml must keep the '**' catch-all");
  for (const pattern of ["/games", "/games/", "/games/*", "/games/**"]) {
    const idx = headers.indexOf(`pattern: '${pattern}'`);
    assert.ok(idx > catchAll, `${pattern} pattern must follow the '**' catch-all`);
    const block = headers.slice(idx, headers.indexOf("- pattern:", idx + 1) === -1 ? undefined : headers.indexOf("- pattern:", idx + 1));
    assert.match(block, /- key: 'X-Robots-Tag'\n\s+value: 'noindex'/, `${pattern} must serve X-Robots-Tag: noindex`);
    // Security headers must not be dropped on the noindexed paths.
    for (const key of ["Strict-Transport-Security", "Content-Security-Policy", "Cache-Control"]) {
      assert.ok(block.includes(key), `${pattern} block must keep ${key}`);
    }
  }
  // Homepage/pricing ride the '**' catch-all: it must NOT noindex.
  const catchAllBlock = headers.slice(catchAll, headers.indexOf("- pattern:", catchAll + 1));
  assert.ok(!catchAllBlock.includes("X-Robots-Tag"), "'**' catch-all must not noindex the whole site");
  // Crawlable on purpose: a robots.txt disallow would stop Google
  // crawling /games/ and it would never read the noindex header.
  assert.ok(!robots.includes('"/games"'), "robots.ts must not disallow /games");
});
