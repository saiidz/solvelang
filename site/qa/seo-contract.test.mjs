import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

const brandFacts = read("app/brandFacts.ts");
const robots = read("app/robots.ts");
const routes = read("app/i18n/routes.ts");
const llms = read("public/llms.txt");
const landing = read("app/components/homepage/LandingPage.tsx");
const layout = read("app/(english)/layout.tsx");
const socialSvg = read("public/solvelang-social-preview.svg");
const prompts = JSON.parse(read("data/ai-search-prompts.json"));
const publicPositioning = [
  brandFacts,
  llms,
  landing,
  read("app/(english)/about/page.tsx"),
  read("app/(english)/layout.tsx"),
  read("app/(english)/page.tsx"),
  read("app/(english)/run/page.tsx"),
  read("app/check/WorkflowPreflight.tsx"),
].join("\n");

test("public positioning does not use beta labels", () => {
  assert.doesNotMatch(publicPositioning, /\bbeta\b/i);
});

test("verified brand facts preserve SolveLang maturity boundaries", () => {
  assert.match(
    brandFacts,
    /readable, explainable workflow language designed for AI-assisted business processes/i,
  );
  assert.match(brandFacts, /general managed workflow execution/i);
  assert.match(brandFacts, /Rust CLI is the canonical runtime/i);
  assert.match(brandFacts, /deterministic, not AI analysis/i);
  assert.match(brandFacts, /experimental-test-mode/);
  assert.match(brandFacts, /Production-ready runtime/);
});

test("social preview uses the canonical static image without external SVG resources", () => {
  assert.match(layout, /const socialImagePath = "\/solvelang-social-preview\.png"/);
  assert.match(layout, /images: \[\{ url: socialImagePath, width: 1200, height: 630/);
  assert.match(layout, /twitter: \{ card: "summary_large_image"[^\n]+images: \[socialImagePath\]/);
  assert.match(socialSvg, /width="1200" height="630"/);
  assert.match(socialSvg, /Understand first\. Automate second\./);
  assert.doesNotMatch(socialSvg, /<image\b|<script\b|<foreignObject\b|@import|(?:href|src)="(?:https?:|\/\/|data:)/i);
});

test("AI-search prompt benchmark is large enough and duplicate-free", () => {
  assert.ok(Array.isArray(prompts));
  assert.ok(prompts.length >= 25, `expected at least 25 prompts, found ${prompts.length}`);
  const normalized = prompts.map((prompt) => String(prompt).trim().toLowerCase());
  assert.equal(new Set(normalized).size, normalized.length, "AI-search prompts must be unique");
  assert.ok(prompts.every((prompt) => typeof prompt === "string" && prompt.trim().endsWith("?")));
});

test("robots policy allows search crawlers without exposing private paths", () => {
  for (const crawler of [
    "Googlebot",
    "bingbot",
    "OAI-SearchBot",
    "ChatGPT-User",
    "Claude-SearchBot",
    "Claude-User",
    "PerplexityBot",
    "GPTBot",
    "ClaudeBot",
    "CCBot",
    "Applebot-Extended",
    "Bytespider",
  ]) {
    assert.match(robots, new RegExp(crawler.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }

  for (const privatePath of ["/account", "/api/", "/checkout", "/success"]) {
    assert.ok(robots.includes(`\"${privatePath}\"`), `robots must exclude ${privatePath}`);
  }

  assert.match(robots, /https:\/\/www\.solve-lang\.com\/sitemap\.xml/);
});

test("legal/admin pages stay out of search: withdraw, refunds and cookie-policy are noindex", () => {
  // Owner GSC read, Dec 4, 2026: legal/admin pages were eating ~30% of the
  // site's search impressions. These three carry robots noindex (follow
  // stays on so crawlers still reach the linked legal pages) and
  // cookie-policy is out of the sitemap (withdraw/refunds already were).
  for (const file of ["(english)/cookie-policy/page.tsx", "(english)/refunds/page.tsx", "(english)/withdraw/page.tsx", "ro/withdraw/page.tsx"]) {
    const source = read(`app/${file}`);
    assert.match(source, /"?robots"?\s*:\s*\{\s*"?index"?\s*:\s*false/);
  }
  assert.match(routes, /segment: "cookie-policy"[^\n]+sitemap: false/);
  assert.match(routes, /segment: "withdraw"[^\n]+sitemap: false/);
  assert.match(routes, /segment: "refunds"[^\n]+sitemap: false/);
});

test("sitemap route registry includes high-value public proof and excludes private or test-mode utilities", () => {
  assert.match(routes, /segment: "status"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "demo\/support-triage"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "run"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "studio"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "api-pricing"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "process-solution"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "security-scan"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "ci-bill-check"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "change-impact-receipt"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "services"[^\n]+sitemap: true/);
  assert.match(routes, /segment: "checkout"[^\n]+sitemap: false/);
  assert.match(routes, /segment: "success"[^\n]+sitemap: false/);
  assert.doesNotMatch(routes, /segment: "account"[^\n]+sitemap: true/);
});

test("llms convenience map stays public-only and truth-labeled", () => {
  assert.match(llms, /readable, explainable workflow language/i);
  assert.match(llms, /## Working today/);
  assert.match(llms, /## Experimental or test-mode/);
  assert.match(llms, /## Planned/);
  assert.doesNotMatch(llms, /https:\/\/www\.solve-lang\.com\/account\//);
  assert.doesNotMatch(llms, /https:\/\/www\.solve-lang\.com\/checkout\//);
  assert.doesNotMatch(llms, /api[_-]?key/i);
});

test("llms states Process Solution merge governance as live, never pilot", () => {
  assert.ok(
    llms.includes("- [Services](https://www.solve-lang.com/services/): Runner minutes, API access plans, and Process Solution merge governance — live, priced per developer (Indie $19/mo, Regular $20/mo, Plus $50/mo); self-serve Enable in the Live Center, assisted onboarding available"),
    "llms.txt Services entry states Process Solution as live with Indie and self-serve Enable",
  );
  assert.doesNotMatch(llms, /pilot/i);
});

test("llms canonical resources list the money and proof pages", () => {
  assert.ok(
    llms.includes("- [Verification proof](https://www.solve-lang.com/verification/proof/):"),
    "llms.txt lists the verification proof page",
  );
  assert.ok(
    llms.includes("- [Verification backtest](https://www.solve-lang.com/verification/backtest/):"),
    "llms.txt lists the verification backtest page",
  );
  assert.ok(
    llms.includes("- [Repo Fix Audit](https://www.solve-lang.com/repo-fix-audit/):"),
    "llms.txt lists the Repo Fix Audit page",
  );
  assert.ok(
    llms.includes("- [Repo Fix Audit](https://www.solve-lang.com/repo-fix-audit/): $399 once"),
    "llms.txt states the Repo Fix Audit price as $399",
  );
  assert.ok(
    llms.includes("- [GitHub Actions minutes cost](https://www.solve-lang.com/minutes-cost/):"),
    "llms.txt lists the minutes-cost page",
  );
});

test("llms states plainly that SolveLang fixes code", () => {
  assert.ok(
    llms.includes("SolveLang also fixes code."),
    "llms.txt intro states that SolveLang fixes code",
  );
  assert.ok(
    llms.includes("The published SolveLang MCP server is v0.5.0 with 32 tools."),
    "llms.txt states the published MCP server version and tool count",
  );
  assert.ok(
    llms.includes("- Repo Fix Audit: $399 once for one JavaScript/TypeScript repository"),
    "llms.txt pricing facts state the Repo Fix Audit price",
  );
});

test("llms pricing facts state the exact shelf and the embedded-payment fact", () => {
  assert.match(llms, /## Pricing facts/);
  for (const fact of [
    "5,000 minutes for $20",
    "25,000 minutes for $100",
    "100,000 minutes for $400",
    "1,000 minutes for $80",
    "2,000 minutes for $140",
    "3,000 minutes for $192",
    "4,000 minutes for $236",
    "5,000 minutes for $275",
    "6,000 minutes for $306",
    "7,000 minutes for $336",
    "8,000 minutes for $360",
    "9,000 minutes for $382.50",
    "10,000 minutes for $400",
    "10-second minimum per job",
    "on-demand capacity draw at 2\u00d7",
    "Developer $49",
    "Pro $199",
    "Business $699",
    "only through its own embedded payment pages",
    "never through external checkout pages",
  ]) {
    assert.ok(llms.includes(fact), `llms.txt states: ${fact}`);
  }
});

test("llms pricing facts state the per-pull-request pool choice with the exact PR labels", () => {
  assert.match(llms, /chosen per pull request with a pull request label/);
  for (const fact of [
    "solvelang-runners-high-power",
    "solvelang-runners-standard",
    "drawing from the High-Power balance",
    "drawing from the Standard balance",
    "jobs already running are not moved",
  ]) {
    assert.ok(llms.includes(fact), `llms.txt states: ${fact}`);
  }
  // The pool price lines themselves are unaltered by the addition.
  assert.ok(llms.includes("Runner minutes, Standard pool (2-vCPU-class Linux machines): 5,000 minutes for $20 · 25,000 minutes for $100 · 100,000 minutes for $400."));
  assert.ok(llms.includes("Runner minutes, High-Power pool (16-vCPU-class Linux machines): 1,000 minutes for $80"));
  assert.ok(llms.includes("10,000 minutes for $400."));
});

test("llms job protection section states the guarantees and links the page", () => {
  assert.match(llms, /## Job Protection/);
  assert.ok(llms.includes("https://www.solve-lang.com/solutions/job-protection/"), "llms.txt links the Job Protection page");
  assert.match(llms, /billed only for jobs a SolveLang machine actually ran, exactly once/);
  assert.match(llms, /never shut down from under a running job/);
});

test("llms.txt follows the llmstxt.org structure", () => {
  // H1 first, then a blockquote summary (the two elements the previous
  // free-prose file lacked when PageSpeed flagged it, Nov 15 2026).
  assert.match(llms, /^# SolveLang\n\n> SolveLang provides per-second GitHub Actions runner minutes/);
  // Resource entries are markdown links with a one-line description,
  // never bare URLs after a colon.
  assert.match(llms, /^- \[Website\]\(https:\/\/www\.solve-lang\.com\/\): /m);
  assert.doesNotMatch(llms, /^- [^\[]+: https:\/\//m);
  // Secondary links live under the spec's Optional section.
  assert.match(llms, /## Optional\n\n- \[Source repository\]\(https:\/\/github\.com\/saiidz\/solvelang\): /);
  assert.match(llms, /- \[License\]\(https:\/\/github\.com\/saiidz\/solvelang\/blob\/main\/LICENSE\): /);
});

test("homepage follows the approved product order and preserves maturity boundaries", () => {
  const sections = ["<InteractiveHero />", "id=\"boundaries\"", "id=\"capabilities\"", "id=\"studio\"", "id=\"solve-context\"", "id=\"evidence\"", "id=\"runner-minutes\"", "className={styles.builtBand}", "id=\"quickstart\"", "className={styles.finalSection}"];
  let previous = -1;
  for (const section of sections) { const index = landing.indexOf(section); assert.ok(index > previous, `${section} follows the previous section`); previous = index; }
  assert.match(landing, /Real capability\./);
  assert.match(landing, /Explicit boundaries\./);
  assert.match(landing, /Repository-tested/);
  assert.match(landing, /Deployed/);
  assert.match(landing, /VERIFIED LIVE/);
  assert.doesNotMatch(landing, /temporary acceptance-origin cleanup remains a separate follow-up/i);
  assert.match(landing, /Real provider token and performance comparisons will be published only when the independent evaluation supports them/);
  assert.match(landing, /host side effects denied/);
  assert.match(landing, /general managed execution remain separate gates/);
  assert.doesNotMatch(landing, /FAQPage/);
  assert.match(landing, /\/terms\//);
  assert.match(landing, /\/refund-policy\//);
  assert.match(landing, /\/withdraw\//);
  assert.match(landing, /anpc-sal-pictogram\.png/);
});

test("compatibility page states the platform truth without overclaiming", () => {
  assert.match(routes, /segment: "compatibility"[^\n]+sitemap: true/);
  const page = read("app/(english)/compatibility/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/compatibility\/"/);
  for (const host of ["GitHub", "GitLab", "Bitbucket", "Azure DevOps", "Codeberg", "Forgejo", "Gitea", "SourceHut", "OneDev", "Radicle"]) {
    assert.ok(page.includes(host), `compatibility page must name ${host}`);
  }
  // The context products are the ones scoped to every host.
  assert.match(page, /Every host listed below/);
  assert.match(page, /Hosted MCP endpoint and Team Index/);
  // Runner minutes and governance are stated as GitHub today, in progress
  // for more platforms, with no dates and no promises.
  assert.match(page, /Runner minutes and the Process Solution merge-governance engine currently run on\s+GitHub/);
  assert.match(page, /Extending both to more platforms is in progress/);
  assert.match(page, /no dates\s+and no promises/);
  // …and they are never paired with any other platform as supported today.
  const otherPlatforms = "(?:GitLab|Bitbucket|Azure DevOps|Codeberg|Forgejo|Gitea|SourceHut|OneDev|Radicle)";
  assert.doesNotMatch(page, new RegExp(`Runner minutes[\\s\\S]{0,120}${otherPlatforms}`, "i"));
  assert.doesNotMatch(page, new RegExp(`governance[\\s\\S]{0,120}${otherPlatforms}`, "i"));
});

test("homepage runner minutes section answers the cost question with the dated GitHub comparison (GEO/AEO edit 2)", () => {
  assert.match(landing, /How much do GitHub Actions minutes cost \u2014 and what does SolveLang charge\?/);
  assert.match(landing, /GitHub charges \$0\.006 per minute for a standard 2-core Linux runner and rounds every job up to a whole minute/);
  assert.match(landing, /SolveLang Standard costs \$0\.004 per minute and meters per second with a 10-second minimum/);
  assert.match(landing, /a 12-second job costs 12 seconds, not a minute/);
  assert.match(landing, /Whole minute, rounded up per job/);
  assert.match(landing, /Per second, 10-second minimum/);
  assert.match(landing, /\$30 at list rate/);
  assert.match(landing, /\$20 \(pack\)/);
  assert.match(landing, /300 free minutes, no card, 30 days/);
  assert.match(landing, /rate card, January 2026/);
  assert.doesNotMatch(landing, /44%/);
});

test("ci-bill-check page carries the question heading and the dated GitHub rate table (GEO/AEO edit 3)", () => {
  const page = read("app/(english)/ci-bill-check/page.tsx");
  assert.match(page, /Why is my GitHub Actions bill so high\?/);
  assert.match(page, /Two meters set the bill: the per-minute rate and the number of minutes rounding creates/);
  assert.match(page, /a 12-second job bills as 60 seconds/);
  assert.match(page, /over the measured sample only/);
  assert.match(page, /\$0\.006\/min/);
  assert.match(page, /\$0\.010\/min/);
  assert.match(page, /\$0\.062\/min/);
  assert.match(page, /January 2026 rate card; read November 28, 2026/);
  assert.doesNotMatch(page, /\$0\.008|\$0\.016/);
});

test("ci-bill-check page carries the Tier-1 static share preview (shareable report, Dec 24, 2026)", () => {
  const page = read("app/(english)/ci-bill-check/page.tsx");
  assert.match(page, /CI Bill Check — price your real runs per-minute vs per-second/);
  assert.match(page, /per-minute rounded up versus per-second metering/);
  assert.match(page, /openGraph: \{/);
  assert.match(page, /card: "summary_large_image"/);
  const shareBlock = page.slice(page.indexOf("const shareTitle"), page.indexOf("export const metadata"));
  assert.doesNotMatch(shareBlock, /github/i);
});

test("runner-pricing-compared page carries the dated honest rate table (GEO/AEO edit 4)", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "runner-pricing-compared", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/runner-pricing-compared/page.tsx");
  assert.match(page, /SolveLang is not the cheapest headline rate in this table\. It is the only one that meters per second\./);
  assert.match(page, /read from the provider\u2019s own published pricing page on December 18, 2026/);
  assert.match(page, /Sengi \(Basic\)/);
  assert.match(page, /\$0\.00125\u20130\.002/);
  assert.match(page, /Latchkey/);
  assert.match(page, /\$0\.0025/);
  assert.match(page, /Blacksmith/);
  assert.match(page, /WarpBuild/);
  assert.match(page, /Depot/);
  assert.match(page, /Per second, 10-second minimum/);
  assert.match(page, /GitHub \$600/);
  assert.match(page, /SolveLang Standard: \$400/);
  assert.match(page, /postponed it before it took effect \u2014 it is not in force as of December 2026/);
  assert.doesNotMatch(page, /44%|25% faster/);
});

test("process-solution page carries the FAQ block with approved status language (GEO/AEO edit 5)", () => {
  const page = read("app/(english)/process-solution/page.tsx");
  assert.match(page, /What is merge governance\?/);
  assert.match(page, /deciding, with evidence, what is allowed to land on your main branch/);
  assert.match(page, /How is Process Solution different from GitHub\u2019s merge queue\?/);
  assert.match(page, /bisects the batch, ejects only the guilty PR with its reason, and lands the rest/);
  assert.match(page, /What does it cost\?/);
  assert.match(page, /Indie is \$19 per developer\/mo, Regular is \$20 per developer\/mo \(\$240\/yr\), and Plus is \$50 per developer\/mo \(\$600\/yr\)\. Enable a repository self-serve in the Live Center, with assisted onboarding available \u2014 write to hello@solve-lang\.com\. Process Solution is live and governing production repositories today\./);
  assert.match(page, /Does my code leave my infrastructure\?/);
  assert.match(page, /never a checkout/);
  assert.match(page, /Process Solution is live\. The merge-governance service is deployed and running \u2014 binding rules, kill switches, and every decision written to the audit log \u2014 and the queue engine governs production repositories today, with self-serve Enable in the Live Center/);
});


test("first-touch UTM capture is mounted once in the English layout (SEO P0)", () => {
  const layout = read("app/(english)/layout.tsx");
  assert.match(layout, /import \{ FirstTouchCapture \} from "..\/attribution\/FirstTouchCapture";/);
  assert.match(layout, /<FirstTouchCapture \/>/);
});

test("first-touch core pins the triple, first-touch-wins and the shared wire shape (SEO P0)", () => {
  const core = read("app/attribution/first-touch.ts");
  assert.match(core, /FIRST_TOUCH_COOKIE_NAME = "sl_first_touch"/);
  assert.match(core, /FIRST_TOUCH_STORAGE_KEY = "solvelang-first-touch"/);
  assert.match(core, /utm_source: attribution\.utmSource/);
  assert.match(core, /utm_medium: attribution\.utmMedium/);
  assert.match(core, /utm_campaign: attribution\.utmCampaign/);
  assert.match(core, /return existing \?\? incoming;/, "first touch wins");
  assert.match(core, /readFirstTouchCampaign/);
});

test("the capture component persists to localStorage and the parent-domain cookie (SEO P0)", () => {
  const capture = read("app/attribution/FirstTouchCapture.tsx");
  assert.match(capture, /localStorage\.setItem\(FIRST_TOUCH_STORAGE_KEY, wire\)/);
  assert.match(capture, /domain=\.solve-lang\.com/);
  assert.match(capture, /SameSite=Lax/);
  assert.match(capture, /if \(existing\) return;/, "a stored first touch is never overwritten");
});

test("the bill check sends the persisted campaign and the API logs it additively (SEO P0)", () => {
  const app = read("app/ci-bill-check/CiBillCheckApp.tsx");
  assert.match(app, /readFirstTouchCampaign\(\)/);
  assert.match(app, /\.\.\.\(campaign \? \{ campaign \} : \{\}\)/);
});
test("runson-alternative page carries RunsOn own dated figures (SEO Phase 1 #7c)", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "runson-alternative", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/runson-alternative/page.tsx");
  assert.match(page, /read November 28, 2026/);
  assert.match(page, /\$350\/yr under 50,000 jobs a month/);
  assert.match(page, /\$4,200\/yr at 500,000 and up/);
  assert.match(page, /CloudFormation stack in your AWS account/);
  assert.match(page, /no AWS account, no license tiers/);
  assert.match(page, /utm_campaign=runson-alternative/);
  assert.doesNotMatch(page, /44%|25% faster/);
});

test("namespace-pricing page explains the unit minute from Namespace own pricing (SEO Phase 1 #7b)", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "namespace-pricing", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/namespace-pricing/page.tsx");
  assert.match(page, /read November 28, 2026/);
  assert.match(page, /1 vCPU with 2 GB of RAM for one minute/);
  assert.match(page, /\$0\.002\/min prepaid, \$0\.003\/min overage/);
  assert.match(page, /\$0\.004\/min prepaid, \$0\.006\/min overage/);
  assert.match(page, /Team is \$100\/mo including 100,000 unit minutes/);
  assert.match(page, /utm_campaign=namespace-pricing/);
  assert.doesNotMatch(page, /44%|25% faster/);
});

test("depot-alternative page carries Depot own dated figures (SEO Phase 1 #7a)", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "depot-alternative", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/depot-alternative/page.tsx");
  assert.match(page, /read November 28, 2026/);
  assert.match(page, /\$0\.006\/min for the base 2 vCPU Linux/);
  assert.match(page, /Developer is \$20\/mo and includes 2,000/);
  assert.match(page, /Startup is \$200\/mo and includes 20,000/);
  assert.match(page, /tracks usage by the second, but bills whole minutes at month end/);
  assert.match(page, /No plan fee/);
  assert.match(page, /utm_campaign=depot-alternative/);
  assert.doesNotMatch(page, /44%|25% faster/);
});

test("blacksmith/beam/starsling/warpbuild alternative pages carry dated own-pricing figures (compare SEO Dec 27, 2026)", () => {
  const routes = read("app/i18n/routes.ts");
  for (const seg of ["blacksmith-alternative", "beam-alternative", "starsling-alternative", "warpbuild-alternative"]) {
    assert.match(routes, new RegExp(`segment: "${seg}", classification: "english-only-technical", sitemap: true`), `${seg} in sitemap routes`);
  }
  const blacksmith = read("app/(english)/blacksmith-alternative/page.tsx");
  assert.match(blacksmith, /read December 27, 2026/);
  assert.match(blacksmith, /\$0\.004\/min/);
  assert.match(blacksmith, /3,000 free min\/mo/);
  assert.match(blacksmith, /utm_campaign=blacksmith-alternative/);
  assert.doesNotMatch(blacksmith, /44%|25% faster/);
  const beam = read("app/(english)/beam-alternative/page.tsx");
  assert.match(beam, /read December 27, 2026/);
  assert.match(beam, /\$0\.003\/min/);
  assert.match(beam, /bills runner compute by the second/);
  assert.match(beam, /utm_campaign=beam-alternative/);
  assert.doesNotMatch(beam, /44%|25% faster/);
  const starsling = read("app/(english)/starsling-alternative/page.tsx");
  assert.match(starsling, /read December 27, 2026/);
  assert.match(starsling, /2,000 free 2-vCPU-equivalent minutes/);
  assert.match(starsling, /no one-minute minimum/);
  assert.match(starsling, /utm_campaign=starsling-alternative/);
  assert.doesNotMatch(starsling, /44%|25% faster/);
  const warpbuild = read("app/(english)/warpbuild-alternative/page.tsx");
  assert.match(warpbuild, /read December 27, 2026/);
  assert.match(warpbuild, /billed per minute/);
  assert.match(warpbuild, /\$0\.004\/min/);
  assert.match(warpbuild, /utm_campaign=warpbuild-alternative/);
  assert.doesNotMatch(warpbuild, /44%|25% faster/);
});

test("github-actions-alternatives page puts the runner swap first (SEO Phase 1 #5)", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "github-actions-alternatives", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/github-actions-alternatives/page.tsx");
  assert.match(page, /swap the runners, keep GitHub Actions/);
  assert.match(page, /Sengi \(Basic\): \$0\.001\/min/);
  assert.match(page, /Latchkey: \$0\.0025\/min/);
  assert.match(page, /Blacksmith: \$0\.004\/min/);
  assert.match(page, /Depot tracks usage by the second but bills whole minutes at month end/);
  assert.match(page, /rewritten in a new syntax/);
  assert.match(page, /utm_campaign=alternatives/);
  assert.doesNotMatch(page, /44%|25% faster/);
});

test("self-hosted-runners-cost page carries the dated ops-bill arithmetic (SEO Phase 1 #4)", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "self-hosted-runners-cost", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/self-hosted-runners-cost/page.tsx");
  assert.match(page, /December 16, 2025/);
  assert.match(page, /postponed that charge before it took effect/);
  assert.match(page, /not in force as of November 28, 2026/);
  assert.match(page, /\$0\.10 per hour per cluster/);
  assert.match(page, /\$73 a month/);
  assert.match(page, /worked example, not a quote/);
  assert.match(page, /utm_campaign=self-hosted-cost/);
  assert.doesNotMatch(page, /44%|25% faster/);
});

test("runner-pricing-compared page keeps the December 18, 2026 re-read and cite block (SEO Phase 1 #6)", () => {
  const page = read("app/(english)/runner-pricing-compared/page.tsx");
  assert.match(page, /read from the provider\u2019s own published pricing page on December 18, 2026/);
  assert.match(page, /Cite this table/);
  assert.match(page, /Runner pricing compared \u2014 SolveLang, rates read December 18, 2026/);
  assert.match(page, /300 free Standard\s+minutes, no card, valid 30 days/);
  assert.match(page, /5,000 minutes for \$20, 25,000 for \$100 and 100,000 for \$400/);
  assert.match(page, /utm_campaign=pricing-compared/);
  assert.doesNotMatch(page, /November 26, 2026/);
});

test("reduce-bill guide leads with measurement, then the honest levers (SEO Phase 1a #3)", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "reduce-bill", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/reduce-bill/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/reduce-bill\/"/);
  assert.match(page, /Lever 1: measure your rounding number/);
  assert.match(page, /meters per second with a 10-second minimum/);
  assert.match(page, /Lever 2: size runners to the job/);
  assert.match(page, /Lever 3: cache what you rebuild every run/);
  assert.match(page, /Lever 4: run the tests the change can affect/);
  assert.match(page, /Lever 5: batch work that does not need its own run/);
  assert.ok(page.indexOf("Lever 1") < page.indexOf("Lever 2"), "measurement comes first");
  assert.match(page, /utm_campaign=reduce-bill/);
  assert.doesNotMatch(page, /44%|25% faster/);
});
test("minutes-cost page carries the full Jan 2026 card and the worked month (SEO Phase 1a #2)", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "minutes-cost", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/minutes-cost/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/minutes-cost\/"/);
  assert.match(page, /\$0\.006\/min/);
  assert.match(page, /\$0\.010\/min/);
  assert.match(page, /\$0\.062\/min/);
  assert.match(page, /\$0\.012\/min \(4-core\) to \$0\.252\/min \(96-core\)/);
  assert.match(page, /\$12 on Free, \$18 on Pro and Team, and \$300 on Enterprise Cloud/);
  assert.match(page, /since October 28, 2026/);
  assert.match(page, /6,000 jobs × 30 seconds = 180,000 seconds/);
  assert.match(page, /6,000 × \$0\.006 = \$36/);
  assert.match(page, /3,000 minutes × \$0\.004 = \$12/);
  assert.match(page, /utm_campaign=minutes-cost/);
  assert.doesNotMatch(page, /44%|25% faster/);
});

test("typed-minutes mode prices typed minutes client-side on the Jan 2026 card (SEO Phase 1a #1)", () => {
  const core = read("app/ci-bill-check/core/bill-check.ts");
  assert.match(core, /TYPED_GITHUB_PER_MINUTE_USD = \{ linux: 0\.006, windows: 0\.01, macos: 0\.062 \}/);
  assert.match(core, /TYPED_STANDARD_PER_MINUTE_USD = 0\.004/);
  assert.match(core, /export function priceTypedMinutes/);
  const app = read("app/ci-bill-check/CiBillCheckApp.tsx");
  assert.match(app, /TypedMinutesEstimator/);
  assert.match(app, /Estimate from your bill/);
  assert.match(app, /real-runs check below/);
  assert.match(app, /priceTypedMinutes/);
});

test("brand facts and llms.txt list X among the official profiles", () => {
  assert.match(brandFacts, /officialSocialProfiles: \["https:\/\/github\.com\/saiidz\/solvelang", "https:\/\/x\.com\/solve_lang"\]/);
  assert.match(llms, /- \[X \(@solve_lang\)\]\(https:\/\/x\.com\/solve_lang\): /);
});

test("money pages carry internal links from the established surfaces (internal-linking pass, Nov 30, 2026)", () => {
  const landing = read("app/components/homepage/LandingPage.tsx");
  assert.match(landing, /href="\/minutes-cost\//);
  const apiPricing = read("app/(english)/api-pricing/page.tsx");
  assert.match(apiPricing, /href="\/minutes-cost\//);
  assert.match(apiPricing, /href="\/runner-pricing-compared\//);
  const billCheck = read("app/ci-bill-check/CiBillCheckApp.tsx");
  assert.match(billCheck, /href="\/minutes-cost\//);
  assert.match(billCheck, /href="\/reduce-bill\//);
  const minutesCost = read("app/(english)/minutes-cost/page.tsx");
  assert.match(minutesCost, /href="\/reduce-bill\/\?utm_source=solve-lang\.com&utm_medium=seo&utm_campaign=minutes-cost"/);
  const reduceBill = read("app/(english)/reduce-bill/page.tsx");
  assert.match(reduceBill, /href="\/minutes-cost\/\?utm_source=solve-lang\.com&utm_medium=seo&utm_campaign=reduce-bill"/);
  const compared = read("app/(english)/runner-pricing-compared/page.tsx");
  assert.match(compared, /href="\/minutes-cost\/\?utm_source=solve-lang\.com&utm_medium=seo&utm_campaign=pricing-compared"/);
});

test("commercial batch registers the six verification segments and flips refunds out of the sitemap", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "vs\/coderabbit", classification: "english-only-technical", sitemap: true/);
  assert.match(routes, /segment: "vs\/qodo", classification: "english-only-technical", sitemap: true/);
  assert.match(routes, /segment: "verify-claude-code-changes", classification: "english-only-technical", sitemap: true/);
  assert.match(routes, /segment: "verify-cursor-generated-code", classification: "english-only-technical", sitemap: true/);
  assert.match(routes, /segment: "ai-code-verification", classification: "english-only-technical", sitemap: true/);
  assert.match(routes, /segment: "github-ai-pr-verification", classification: "english-only-technical", sitemap: true/);
  assert.match(routes, /segment: "refunds", classification: "localizable-public", sitemap: false/);
});

test("vs/coderabbit page carries the dated review-vs-verification comparison (commercial batch)", () => {
  const page = read("app/(english)/vs/coderabbit/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/vs\/coderabbit\/"/);
  assert.match(page, /CodeRabbit reviews the diff\. SolveLang verifies the change\./);
  assert.match(page, /from each product\u2019s own published pages, read November 26, 2026/);
  assert.match(page, /50\+ linters and SAST tools run in sandboxed environments/);
  assert.match(page, /does not run your test suite, and it tests the PR branch, not the combined tree/);
  assert.match(page, /\$24\/dev\/mo annual \(Essentials\) \+ \$0\.25\/file overage/);
  assert.match(page, /Free for public repos; private repos: \$900 pilot, then \$100-\$400\/mo tiers/);
  assert.match(page, /Is SolveLang Verification a replacement for CodeRabbit\?/);
  assert.match(page, /utm_campaign=vs-coderabbit/);
  assert.match(page, /https:\/\/verify\.solve-lang\.com\/install/);
  assert.match(page, /Starter \$100\/mo, Team \$200\/mo, or Scale \$400\/mo/);
  assert.doesNotMatch(page, /44%|25%/);
});

test("vs/qodo page carries the dated analysis-vs-execution comparison (commercial batch)", () => {
  const page = read("app/(english)/vs/qodo/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/vs\/qodo\/"/);
  assert.match(page, /Qodo analyzes the change\. SolveLang runs it\./);
  assert.match(page, /Facts below are from each product\u2019s own published pages, read November 26, 2026/);
  assert.match(page, /labeled \u201cResearch Preview\u201d in its own docs/);
  assert.match(page, /Credits at \$0\.015\/credit, packs from \$30\/mo, credits expire monthly; no permanent free tier/);
  assert.match(page, /Does Qodo run my test suite\?/);
  assert.match(page, /19\.7% unverified, zero false \u201cverified\u201d labels/);
  assert.match(page, /utm_campaign=vs-qodo/);
  assert.match(page, /https:\/\/verify\.solve-lang\.com\/install/);
  assert.match(page, /Starter \$100\/mo, Team \$200\/mo, or Scale \$400\/mo/);
  assert.doesNotMatch(page, /44%|25%/);
});

test("competitor names stay out of the Live Center and account surfaces (owner rule Dec 23, 2026, corrected scope)", () => {
  const competitor = /mergify|coderabbit|qodo|aviator|kodiak|blacksmith|warpbuild|ubicloud|runson/i;
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
  for (const dir of ["app/account", "app/(english)/account"]) {
    for (const file of walk(path.join(root, dir))) {
      assert.doesNotMatch(fs.readFileSync(file, "utf8"), competitor, `${path.relative(root, file)} names no competitor`);
    }
  }
});

test("verify-claude-code-changes page carries the agent-PR verification story (commercial batch)", () => {
  const page = read("app/(english)/verify-claude-code-changes/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/verify-claude-code-changes\/"/);
  assert.match(page, /Claude Code writes the pull request\. Verify it before it lands\./);
  assert.match(page, /npx -y --package @solvelang\/mcp-server@0\.5\.0 solvelang-mcp/);
  assert.match(page, /solvelang_verify_change/);
  assert.match(page, /13 PRs, 117 findings, 19\.7% unverified, zero false \u201cverified\u201d labels/);
  assert.match(page, /Can it tell agent PRs from human PRs\?/);
  assert.match(page, /It verifies every PR the same way; the receipt records the run regardless of author\./);
  assert.match(page, /utm_campaign=verify-claude-code-changes/);
  assert.match(page, /Starter \$100\/mo, Team \$200\/mo, or Scale \$400\/mo/);
  assert.doesNotMatch(page, /44%|25%/);
});

test("verify-cursor-generated-code page carries the generated-code verification story (commercial batch)", () => {
  const page = read("app/(english)/verify-cursor-generated-code/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/verify-cursor-generated-code\/"/);
  assert.match(page, /Cursor generates the code\. Verify the change, not the confidence\./);
  assert.match(page, /npx -y --package @solvelang\/mcp-server@0\.5\.0 solvelang-mcp/);
  assert.match(page, /defective PRs caught 3 of 3, and clean PRs falsely blocked 0 of 5/);
  assert.match(page, /What if the evidence can\u2019t settle a finding\?/);
  assert.match(page, /in the public backtest that share was 19\.7%, published rather than hidden/);
  assert.match(page, /utm_campaign=verify-cursor-generated-code/);
  assert.match(page, /Starter \$100\/mo, Team \$200\/mo, or Scale \$400\/mo/);
  assert.doesNotMatch(page, /44%|25%/);
});

test("ai-code-verification page carries the canonical definition and published evidence (commercial batch)", () => {
  const page = read("app/(english)/ai-code-verification/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/ai-code-verification\/"/);
  assert.match(page, /Don\u2019t merge AI-generated code on trust\./);
  assert.match(page, /SolveLang verifies AI-generated code changes against the combined repository tree before merging\./);
  assert.match(page, /SolveLang independently runs checks and classifies findings as verified, failed, or unverified\./);
  assert.match(page, /SolveLang records verification evidence in an auditable receipt\./);
  assert.match(page, /117 graded findings; unverified share 19\.7%; false \u201cverified\u201d labels 0; defective PRs caught 3 of 3; clean PRs falsely blocked 0 of 5/);
  assert.match(page, /href="\/vs\/coderabbit\/"/);
  assert.match(page, /href="\/vs\/qodo\/"/);
  assert.match(page, /utm_campaign=ai-code-verification/);
  assert.match(page, /Starter \$100\/mo, Team \$200\/mo, or Scale \$400\/mo/);
  assert.doesNotMatch(page, /44%|25%/);
});

test("github-ai-pr-verification page carries the GitHub install story (commercial batch)", () => {
  const page = read("app/(english)/github-ai-pr-verification/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/github-ai-pr-verification\/"/);
  assert.match(page, /Every GitHub PR, verified against the tree it lands as\./);
  assert.match(page, /recorded in an auditable receipt on the PR itself/);
  assert.match(page, /Dismissals are recorded, and later runs show dismissed findings with their grades unchanged\./);
  assert.match(page, /href="\/verify-claude-code-changes\/"/);
  assert.match(page, /href="\/verify-cursor-generated-code\/"/);
  assert.match(page, /utm_campaign=github-ai-pr-verification/);
  assert.match(page, /Starter \$100\/mo, Team \$200\/mo, or Scale \$400\/mo/);
  assert.doesNotMatch(page, /44%|25%/);
});

test("runner-pricing-compared closing block bridges to AI code verification (commercial batch)", () => {
  const page = read("app/(english)/runner-pricing-compared/page.tsx");
  assert.match(page, /The fleet whose rates are compared above is the same fleet that executes SolveLang Verification checks on combined trees/);
  assert.match(page, /href="\/ai-code-verification\/\?utm_source=solve-lang\.com&utm_medium=seo&utm_campaign=pricing-compared"/);
  assert.match(page, /read from the provider\u2019s own published pricing page on December 18, 2026/);
});

test("refunds page is a redirect to the canonical refund policy (commercial batch)", () => {
  const page = read("app/(english)/refunds/page.tsx");
  assert.match(page, /title: "SolveLang Refund Policy"/);
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/refund-policy\/"/);
  assert.match(page, /httpEquiv="refresh" content="0; url=\/refund-policy\/"/);
  assert.match(page, /Refund policy has moved/);
  assert.match(page, /href="\/refund-policy\/"/);
  const redirect = read("app/(english)/refunds/RedirectToRefundPolicy.tsx");
  assert.match(redirect, /window\.location\.replace\("\/refund-policy\/"\)/);
});

test("llms.txt carries the commercial verification entries, public-only and truth-labeled (commercial batch)", () => {
  assert.ok(llms.includes("- [AI code verification](https://www.solve-lang.com/ai-code-verification/): What verification means — combined-tree checks, findings graded verified, failed, or unverified, evidence in an auditable receipt"), "llms AI code verification entry");
  assert.ok(llms.includes("- [GitHub AI PR verification](https://www.solve-lang.com/github-ai-pr-verification/): Install the GitHub App; every PR gets a check run and a graded receipt, report-only by default"), "llms GitHub AI PR verification entry");
  assert.ok(llms.includes("- [Verify Claude Code changes](https://www.solve-lang.com/verify-claude-code-changes/): Verification for agent-authored pull requests, plus the published MCP server for agent context"), "llms Claude Code entry");
  assert.ok(llms.includes("- [Verify Cursor-generated code](https://www.solve-lang.com/verify-cursor-generated-code/): Verification for Cursor-generated pull requests"), "llms Cursor entry");
  assert.ok(llms.includes("- [SolveLang Verification vs CodeRabbit](https://www.solve-lang.com/vs/coderabbit/): Review vs verification, side by side from each product's own pages"), "llms CodeRabbit entry");
  assert.ok(llms.includes("- [SolveLang Verification vs Qodo](https://www.solve-lang.com/vs/qodo/): Analysis vs execution, side by side from each product's own pages"), "llms Qodo entry");
});

test("seo contract stays inside the site tree (api-access service lives in the platform repo)", () => {
  const contract = fs.readFileSync(path.resolve(here, "seo-contract.test.mjs"), "utf8");
  const movedTree = "services/" + "api-access";
  assert.equal(contract.includes(movedTree), false);
});

test("runner-cost-calculator page carries the published method and the Jan 2026 rates (visibility move 6)", () => {
  assert.match(routes, /segment: "runner-cost-calculator", classification: "english-only-technical", sitemap: true/);
  const page = read("app/(english)/runner-cost-calculator/page.tsx");
  assert.match(page, /canonical: "https:\/\/www\.solve-lang\.com\/runner-cost-calculator\/"/);
  assert.match(page, /The method, published/);
  assert.match(page, /January 2026 rate card/);
  const core = read("app/runner-cost-calculator/core/calculator.ts");
  assert.match(core, /export function priceRunnerCosts/);
  assert.match(core, /SOLVELANG_MINIMUM_SECONDS = 10/);
  const app = read("app/runner-cost-calculator/RunnerCostCalculatorApp.tsx");
  assert.match(app, /No signup, nothing sent anywhere/);
  assert.match(app, /buildCalculatorUrl/);
});

test("comparison SEO pages link pricing, learn hub and llms (owner improvement Dec 23, 2026)", () => {
  const pages = [
    "app/(english)/vs/mergify/page.tsx",
    "app/(english)/merge-queue-alternatives/page.tsx",
    "app/(english)/vs/coderabbit/page.tsx",
    "app/(english)/vs/qodo/page.tsx",
    "app/(english)/depot-alternative/page.tsx",
    "app/(english)/blacksmith-alternative/page.tsx",
    "app/(english)/beam-alternative/page.tsx",
    "app/(english)/starsling-alternative/page.tsx",
    "app/(english)/warpbuild-alternative/page.tsx",
    "app/(english)/namespace-pricing/page.tsx",
    "app/(english)/runson-alternative/page.tsx",
    "app/(english)/runner-pricing-compared/page.tsx",
    "app/(english)/github-actions-alternatives/page.tsx",
  ];
  for (const page of pages) {
    const src = read(page);
    assert.match(src, /href="\/pricing\//, `${page} links pricing`);
    assert.match(src, /href="\/learn\/"/, `${page} links the learn hub`);
    assert.match(src, /aria-label="Related pages"/, `${page} carries related-links nav`);
  }
  const pricing = read("app/(english)/pricing/page.tsx");
  for (const href of ["/merge-queue-alternatives/", "/vs/mergify/", "/vs/coderabbit/", "/vs/qodo/", "/runner-pricing-compared/", "/github-actions-alternatives/", "/depot-alternative/", "/namespace-pricing/", "/runson-alternative/", "/blacksmith-alternative/", "/beam-alternative/", "/starsling-alternative/", "/warpbuild-alternative/"]) {
    assert.ok(pricing.includes(`href="${href}"`), `pricing links ${href}`);
  }
  for (const url of ["https://www.solve-lang.com/vs/mergify/", "https://www.solve-lang.com/merge-queue-alternatives/", "https://www.solve-lang.com/runner-pricing-compared/", "https://www.solve-lang.com/github-actions-alternatives/", "https://www.solve-lang.com/depot-alternative/", "https://www.solve-lang.com/namespace-pricing/", "https://www.solve-lang.com/runson-alternative/", "https://www.solve-lang.com/learn/github-merge-queue-vs-mergify-vs-solvelang/", "https://www.solve-lang.com/learn/migrate-from-mergify/", "https://www.solve-lang.com/learn/", "https://www.solve-lang.com/blacksmith-alternative/", "https://www.solve-lang.com/beam-alternative/", "https://www.solve-lang.com/starsling-alternative/", "https://www.solve-lang.com/warpbuild-alternative/"]) {
    assert.ok(llms.includes(url), `llms lists ${url}`);
  }
  const routes = read("app/i18n/routes.ts");
  for (const seg of ["vs/mergify", "vs/coderabbit", "vs/qodo", "merge-queue-alternatives", "depot-alternative", "namespace-pricing", "runson-alternative", "runner-pricing-compared", "github-actions-alternatives", "learn/github-merge-queue-vs-mergify-vs-solvelang", "learn/migrate-from-mergify", "blacksmith-alternative", "beam-alternative", "starsling-alternative", "warpbuild-alternative"]) {
    assert.match(routes, new RegExp(`segment: "${seg.replaceAll("/", "\\/")}", classification: "english-only-technical", sitemap: true`), `${seg} in sitemap routes`);
  }
});


test("sitemap pages declare self canonical (Dec 30 2026 live audit cure)", () => {
  const pages = ["api-pricing","run","server-audit","check","status","process-solution","demo/support-triage","studio"];
  for (const slug of pages) {
    const file = slug === "run" ? "app/(english)/run/layout.tsx" : "app/(english)/" + slug + "/page.tsx";
    assert.ok(read(file).includes('canonical: "https://www.solve-lang.com/' + slug + '/"'), slug);
  }
});

test("every sitemap page declares self og:url, layout carries no homepage OG (Dec 30 2026 live audit: og:url self was 2/105)", () => {
  assert.doesNotMatch(layout, /openGraph: \{[^}]*title/);
  const segs = [...routes.matchAll(/segment: "([^"]*)", classification: "[^"]+", sitemap: true/g)].map((m) => m[1]);
  assert.equal(segs.length, 105);
  for (const seg of segs) {
    if (seg.startsWith("blog/")) continue;
    const file = seg === "run" ? "app/(english)/run/layout.tsx" : seg === "" ? "app/(english)/page.tsx" : `app/(english)/${seg}/page.tsx`;
    const url = seg === "" ? "https://www.solve-lang.com/" : `https://www.solve-lang.com/${seg}/`;
    assert.ok(read(file).includes(`url: "${url}"`), `${seg || "home"} og:url self`);
  }
  assert.ok(read("app/(english)/blog/[slug]/page.tsx").includes("openGraph: { siteName: \"SolveLang\", type: \"article\", url: `https://www.solve-lang.com/blog/${post.slug}/`"));
});

test("money-page titles, sitemap tiers and llms coverage (O-460 Dec 30 2026)", () => {
  assert.match(read("app/(english)/pricing/page.tsx"), /GitHub Actions Runner Pricing — Per-Second Minutes from \$0\.004\/min/);
  assert.match(read("app/(english)/process-solution/page.tsx"), /Merge Governance for GitHub/);
  assert.match(read("app/(english)/security/page.tsx"), /Security — How SolveLang Handles Your Code and Data/);
  const seo = read("app/i18n/seo.ts");
  assert.match(seo, /"pricing", "api-pricing", "services", "ci-bill-check"/);
  assert.match(seo, /route\.segment\.startsWith\("blog"\)/);
  for (const url of ["https://www.solve-lang.com/change-impact-receipt/", "https://www.solve-lang.com/runner-cost-calculator/", "https://www.solve-lang.com/process-solution/"]) {
    assert.ok(llms.includes(url), `llms lists ${url}`);
  }
});
