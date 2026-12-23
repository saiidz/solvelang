import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
const require = createRequire(import.meta.url);
const { primaryLinks, toolLinks, normalizePath, isCurrentLink } = require("../.studio-test-dist/public-site/components/site-navigation.js");
const { statusPage } = require("../.studio-test-dist/public-site/(english)/status/status-data.js");
const { observedState, overallState, isCurrentIncident, MAX_HEALTH_AGE_MS } = require("../.studio-test-dist/public-site/(english)/status/status-health.js");
const { parseStatusObservations, fetchStatusObservations } = require("../.studio-test-dist/public-site/(english)/status/status-live.js");
const { capabilityGroups, billingAvailability } = require("../.studio-test-dist/public-site/product-capabilities.js");
const { LIVE_RUNS, RECEIPT_AUDITS, liveTotals, receiptTotals, combinedTotals } = require("../.studio-test-dist/public-site/verification/demo-data.js");
const { PILOT_TERMS, PILOT_POST_PILOT_PLANS, PILOT_CHECKOUT_PATH, normalizePilotRepo, buildPilotCheckoutRequest, isPilotCheckoutSuccess } = require("../.studio-test-dist/public-site/verification/pilot/pilot.js");
const { AUDIT_TERMS, AUDIT_FIX_CLASSES, AUDIT_FINDINGS_ONLY, AUDIT_CHECKOUT_PATH, normalizeAuditRepo, buildAuditCheckoutRequest, isAuditCheckoutSuccess } = require("../.studio-test-dist/public-site/repo-fix-audit/audit.js");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const now = Date.parse("2026-09-13T21:00:00Z");
const healthy = { name: "Test", description: "Test fixture, not live evidence", state: "operational", checkedAt: new Date(now - 1000).toISOString(), validForMs: 60_000 };

test("navigation uses the shared account menu and unique internal destinations", () => {
  assert.equal(primaryLinks.some((link) => link.label === "Account"), false);
  const header = read("app/components/SiteHeader.tsx");
  assert.doesNotMatch(header, /SiteAccountMenu/);
  assert.equal(existsSync(new URL("../app/components/SiteAccountMenu.tsx", import.meta.url)), false);
  assert.match(header, /\/customer\/account/);
  assert.match(header, /\/customer\/auth\/logout/);
  assert.match(header, /csrfToken: account\.csrfToken/);
  assert.match(header, /Signed in as/);
  assert.match(header, /Sign out/);
  assert.match(header, /\/account\/live-center\//);
  assert.match(header, />Live Center</);
  // The header's primary call to action follows the session: signed-in visitors
  // get a Dashboard button to the account home, signed-out visitors get Start Free.
  assert.match(header, /signedIn \? \(\s*<Link href="\/account\/"/);
  assert.match(header, />Dashboard<\/Link>/);
  assert.match(header, /<Link href="\/services\/"/);
  assert.match(header, />Start Free<\/Link>/);
  assert.match(read("app/(english)/account/api-keys/page.tsx"), /\/account\/live-center\//);
  for (const path of ["app/account/home/AccountHome.tsx", "app/(english)/account/api-keys/page.tsx"]) {
    const source = read(path);
    assert.match(source, /Indie \$19, Regular \$20 \(\$240\/yr\), Plus \$50 \(\$600\/yr\) per developer\/mo/);
    assert.match(source, /queue engine is live governing production repositories/);
    assert.match(source, /self-serve Enable in the Live Center/);
    assert.doesNotMatch(source, /merge-queue engine is in validation/);
  }
  const links = [...primaryLinks, ...toolLinks];
  assert.equal(new Set(links.map((link) => link.href)).size, links.length);
  for (const link of links) {
    assert.ok(link.href.startsWith("/") && link.href.endsWith("/"));
    assert.ok(read(`app/(english)${link.href}page.tsx`));
  }
});
test("account, checkout, and services surfaces present the per-pull-request pool choice with the exact labels", () => {
  const home = read("app/account/home/AccountHome.tsx");
  assert.match(home, /Choose the pool per pull request/);
  assert.ok(home.includes("solvelang-runners-high-power"), "account home names the High-Power PR label");
  assert.ok(home.includes("solvelang-runners-standard"), "account home names the Standard PR label");
  assert.match(home, /Jobs already running are not moved/);
  assert.match(home, /the balance its minutes are\s*billed to/);
  const checkout = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  assert.match(checkout, /choose per pull request/);
  assert.ok(checkout.includes("solvelang-runners-high-power"), "checkout names the High-Power PR label");
  assert.ok(checkout.includes("solvelang-runners-standard"), "checkout names the Standard PR label");
  const services = read("app/(english)/services/page.tsx");
  assert.match(services, /Pool choice per pull request/);
  assert.match(services, /also work as pull request labels/);
});

test("live center tab counts read the totals their views show", () => {
  const boardSource = read("app/account/live-center/LiveCenterBoard.tsx");
  const counterStart = boardSource.indexOf("const tabCounter");
  assert.ok(counterStart >= 0, "the board defines its tab counter");
  const counter = boardSource.slice(counterStart, boardSource.indexOf("};", counterStart));
  assert.match(counter, /case "prs":\s*\n\s*return String\(board\.pullRequests\.length\)/);
  assert.match(counter, /case "runs":\s*\n\s*return String\(board\.runs\.length\)/);
  assert.match(counter, /case "runners":\s*\n\s*return String\(board\.runners\.busyCount\)/);
  assert.match(counter, /case "inbox":\s*\n\s*return String\(board\.inboxItems\)/);
  assert.equal(counter.includes('case "overview"'), false, "Queue dashboard carries no count");
  assert.equal(counter.includes('case "stats"'), false, "Statistics carries no count");
  assert.equal(counter.includes('case "minutes"'), false, "Minutes carries no count");
  assert.match(read("app/account/core/live-center.ts"), /const inboxItems = inboxGroups\.reduce/);
  assert.match(read("app/account/live-center/LiveCenterInbox.tsx"), /const totalItems = board\.inboxItems/);
});
test("header has exactly one menu, labelled Menu at every breakpoint, carrying the account links", () => {
  const header = read("app/components/SiteHeader.tsx");
  // Exactly one header dropdown exists, and the old account dropdown is gone.
  assert.equal((header.match(/data-site-menu="true"/g) || []).length, 1);
  assert.doesNotMatch(header, /SiteAccountMenu/);
  assert.equal(existsSync(new URL("../app/components/SiteAccountMenu.tsx", import.meta.url)), false);
  // The one menu is labelled "Menu" at every width: no xl "More" variant.
  // (The menu's primary-links block is breakpoint-scoped per the owner
  // decision recorded below; nothing else in the menu is.)
  assert.match(header, />\s*Menu<span/);
  assert.doesNotMatch(header, />More</);
  assert.doesNotMatch(header, /hidden xl:inline/);
  // Owner decision 2026-12-04: on desktop the bar already shows the six
  // primary links, so the menu must not repeat them there (the "double");
  // below xl the menu is the only nav and keeps them. Exactly one
  // xl:hidden is allowed in the header: the menu's primary-links wrapper.
  assert.equal((header.match(/xl:hidden/g) || []).length, 1);
  assert.match(header, /<div className="xl:hidden">\s*\{primaryLinks\.map/);
  // Signed-in items appear in order: the signed-in header line, the four
  // account destinations, the site/tool links, and Sign out last.
  const signedInAt = header.indexOf("Signed in as");
  // The account destinations are looked up inside the menu (after the
  // signed-in line): the header's Dashboard call to action also links to
  // /account/ and sits earlier in the file, outside the menu.
  const accountHomeAt = header.indexOf('href="/account/"', signedInAt);
  const apiAccountAt = header.indexOf('href="/account/api-keys/"', signedInAt);
  const liveCenterAt = header.indexOf('href="/account/live-center/"', signedInAt);
  const buyMinutesAt = header.indexOf('href="/account/runner-minutes-checkout/"', signedInAt);
  const toolLinksAt = header.indexOf("toolLinks.map");
  const signOutAt = header.indexOf(': "Sign out"}');
  for (const at of [signedInAt, accountHomeAt, apiAccountAt, liveCenterAt, buyMinutesAt, toolLinksAt, signOutAt]) assert.notEqual(at, -1);
  assert.ok(signedInAt < accountHomeAt && accountHomeAt < apiAccountAt && apiAccountAt < liveCenterAt && liveCenterAt < buyMinutesAt, "account items keep their order");
  assert.ok(buyMinutesAt < toolLinksAt && toolLinksAt < signOutAt, "site/tool links follow the account items and Sign out is pinned at the bottom");
  assert.match(header, />Account home</);
  assert.match(header, />API account</);
  assert.match(header, />Live Center</);
  assert.match(header, />Buy minutes</);
  // The header keeps the site's original logo exactly as on main: the
  // approved SVG wordmark at its standing size, never the name as text.
  assert.match(header, /src="\/solvelang-logo\.svg"/);
  assert.match(header, /width=\{194\} height=\{41\}/);
  assert.match(header, /className="h-auto w-32 sm:w-40"/);
  assert.match(header, /aria-label="SolveLang home"/);
  assert.doesNotMatch(header, />SolveLang</);
  // Signed-out access is not lost with the old chip: Sign in leads the menu.
  const signInAt = header.indexOf(">Sign in<");
  assert.notEqual(signInAt, -1);
  assert.ok(signInAt < header.indexOf("primaryLinks.map", signInAt), "Sign in sits above the site links inside the menu for signed-out visitors");
  assert.match(header, /\/customer\/auth\/logout/);
});
test("active route matching handles direct loads, trailing slashes, query, and account children", () => {
  assert.equal(normalizePath("/run/?x=1#source"), "/run");
  assert.equal(normalizePath(null), "/");
  assert.ok(isCurrentLink("/run", "/run/"));
  assert.ok(isCurrentLink("/run/", "/run/"));
  assert.ok(isCurrentLink("/account/api-subscription/", "/account/api-keys/"));
  assert.equal(isCurrentLink("/runner", "/run/"), false);
  assert.equal(isCurrentLink("/audit/", "/"), false);
});
test("one global header has no route exclusions and a real skip target", () => {
  const layout = read("app/(english)/layout.tsx");
  const header = read("app/components/SiteHeader.tsx");
  assert.equal((layout.match(/<SiteHeader\s*\/>/g) || []).length, 1);
  assert.match(layout, /id="site-content"/);
  assert.doesNotMatch(header, /selfNavigatedRoutes|return null/);
  assert.match(header, /aria-current/);
  assert.match(header, /#site-content/);
  assert.match(header, /Escape/);
  assert.match(header, /pointerdown/);
  assert.match(header, /key=\{route\}/);
  for (const route of ["about", "api-pricing", "check", "repository-audit", "run"]) {
    const page = read(`app/(english)/${route}/page.tsx`);
    assert.doesNotMatch(page, /<SiteHeader|aria-label="SolveLang home"/);
  }
});
test("deployed configuration is not manufactured health evidence", () => {
  assert.equal(observedState(undefined, now), "not_monitored");
  assert.equal(overallState(statusPage.components.map(() => undefined), now), "not_monitored");
  assert.ok(statusPage.components.some((component) => component.monitored));
  assert.ok(statusPage.components.every((component) => component.monitored), "every registered component is wired to a live signal");
});
test("a single healthy component cannot hide unknown components", () => {
  assert.equal(overallState([healthy, { ...healthy, state: "not_monitored" }], now), "not_monitored");
  assert.equal(overallState([], now), "not_monitored");
  assert.equal(overallState([healthy], now), "operational");
});
test("recent outages take precedence without inventing healthy unmeasured components", () => {
  assert.equal(overallState([healthy, { ...healthy, state: "degraded" }], now), "degraded");
  assert.equal(overallState([healthy, { ...healthy, state: "partial_outage" }], now), "partial_outage");
  assert.equal(overallState([{ ...healthy, state: "not_monitored" }, { ...healthy, state: "major_outage" }], now), "major_outage");
});
test("expired, missing, invalid and future evidence fail closed", () => {
  for (const patch of [{ checkedAt: undefined }, { checkedAt: "bad" }, { checkedAt: new Date(now + 1).toISOString() }, { validForMs: 0 }, { validForMs: undefined }, { validForMs: Infinity }]) {
    assert.equal(observedState({ ...healthy, ...patch }, now), "not_monitored");
  }
  assert.equal(observedState(healthy, now + 60_000), "not_monitored");
  assert.equal(observedState({ ...healthy, validForMs: 86_400_000 }, now + MAX_HEALTH_AGE_MS), "not_monitored");
});
test("live payload parser requires every monitored observation and discards malformed values", () => {
  const observations = Object.fromEntries(statusPage.components.filter((component) => component.monitored).map((component) => [component.id, healthy]));
  const valid = parseStatusObservations({ observations });
  assert.equal(Object.keys(valid).length, Object.keys(observations).length);
  assert.equal(overallState(statusPage.components.map((component) => valid[component.id]), now), "operational", "only a complete set of healthy observations supports an all-green claim");
  assert.deepEqual(parseStatusObservations({ observations: { ...observations, website: { ...healthy, state: "invented" } } }), {});
  assert.deepEqual(parseStatusObservations({ observations: { website: healthy } }), {});
  assert.deepEqual(parseStatusObservations({ observations: null }), {});
  assert.deepEqual(parseStatusObservations({ observations: { ...observations, website: { ...healthy, checkedAt: "future?" } } }), {});
});
test("failed and malformed public status fetches become unverified without credentials", async () => {
  const base = "https://api.example.test";
  const failed = async () => { throw new Error("private backend detail"); };
  assert.deepEqual(await fetchStatusObservations(base, failed), {});
  assert.deepEqual(await fetchStatusObservations(base, async () => new Response("not json", { status: 200, headers: { "content-type": "application/json" } })), {});
  assert.deepEqual(await fetchStatusObservations(base, async () => new Response("x".repeat(17_000), { headers: { "content-type": "application/json" } })), {});
  assert.deepEqual(await fetchStatusObservations(undefined, failed), {});
  const calls = [];
  await fetchStatusObservations(base, async (url, options) => { calls.push([String(url), options]); return new Response("{}", { headers: { "content-type": "application/json" } }); });
  assert.equal(calls[0][0], `${base}/public/status/health`);
  assert.equal(calls[0][1].credentials, "omit");
  assert.equal(calls[0][1].cache, "no-store");
});
test("homepage and status use the one public status source without turning capability copy into health", () => {
  const view = read("app/(english)/status/StatusHealth.tsx");
  assert.match(view, /fetchStatusObservations\(API_BASE\)/);
  assert.match(view, /export function StatusDashboard\(\)/);
  assert.match(view, /export function StatusSummary\(\)/);
  assert.match(read("app/(english)/status/page.tsx"), /<StatusDashboard\s*\/>/);
  assert.match(read("app/components/homepage/LandingPage.tsx"), /<StatusSummary\s*\/>/);
  assert.doesNotMatch(view, /billingAvailability|accountAvailability|previewAvailability/);
  for (const id of ["account-persistence", "billing", "support", "ci-deployment", "provider-execution", "posthog", "runner-minutes"]) assert.equal(statusPage.components.find((component) => component.id === id).monitored, true, `${id} is live-probed`);
});
test("incident history survives refresh without a fabricated resolution", () => {
  const history = statusPage.incidents.find((incident) => incident.id === "2026-08-06-github-actions");
  assert.ok(history);
  assert.equal(history.state, "archived");
  assert.equal(history.resolvedAt, undefined);
  assert.equal(history.updates.length, 3);
  assert.equal(isCurrentIncident(history), false);
  assert.equal(isCurrentIncident({ ...history, state: "monitoring" }), true);
  assert.doesNotMatch(read("app/(english)/status/page.tsx"), /No recorded incidents\./);
});
test("homepage, About, pricing, and status preserve controlled-rollout billing boundaries", () => {
  const landing = read("app/components/homepage/LandingPage.tsx");
  assert.match(landing, /import \{ billingAvailability \} from "\.\.\/\.\.\/product-capabilities"/);
  assert.match(landing, /account saving are deployed\. \{billingAvailability\} Paid priority/);
  assert.doesNotMatch(landing, /Billing is enabled for controlled rollout; the first real-payment canary remains pending/);
  assert.match(landing, /Paid priority and general managed execution remain separate gates/);
  assert.match(read("app/(english)/about/page.tsx"), /<ProductCapabilities\s*\/>/);
  for (const page of ["api-pricing/page.tsx", "billing/page.tsx", "pricing/page.tsx"]) assert.match(read(`app/(english)/${page}`), /billingAvailability/);
  assert.match(read("app/(english)/status/status-data.ts"), /Live probe:/);
  assert.match(billingAvailability, /Production API subscription billing/);
  assert.match(billingAvailability, /API plans are purchasable today/);
  assert.doesNotMatch(billingAvailability, /canary is still pending/);
  assert.match(read("app/brandFacts.ts"), /status: "production"/);
  assert.match(read("public/llms.txt"), /Production API subscription billing and checkout are live/);
  assert.equal(capabilityGroups.find((group) => group.id === "billing").description, billingAvailability);
  for (const page of ["about", "api-pricing"]) assert.doesNotMatch(read(`app/(english)/${page}/page.tsx`), /Test-mode API access, account|only in the protected SolveLang test environment/);
});

test("homepage renders its sections from the shared component and landing is not a route", () => {
  const homepage = read("app/(english)/page.tsx");
  const landing = read("app/components/homepage/LandingPage.tsx");
  assert.match(homepage, /import LandingPage from "\.\.\/components\/homepage\/LandingPage";/);
  const sections = ["<InteractiveHero />", "id=\"boundaries\"", "id=\"capabilities\"", "id=\"studio\"", "id=\"solve-context\"", "id=\"evidence\"", "id=\"runner-minutes\"", "className={styles.builtBand}", "id=\"quickstart\"", "className={styles.finalSection}"];
  let previous = -1;
  for (const section of sections) { const index = landing.indexOf(section); assert.ok(index > previous, `${section} follows the previous section`); previous = index; }
  assert.equal(existsSync(new URL("../app/(english)/landing", import.meta.url)), false);
  assert.equal(existsSync(new URL("../app/(english)/landing/page.tsx", import.meta.url)), false);
});

test("homepage carries the Runner Minutes section and the fifth chooser card", () => {
  const landing = read("app/components/homepage/LandingPage.tsx");
  /* the dedicated section sits between WHAT WE VERIFY and the Built band,
     numbered in sequence; the chooser section is renumbered to match */
  const sectionStart = landing.indexOf('id="runner-minutes"');
  assert.ok(sectionStart > landing.indexOf('id="evidence"'), "runner minutes section follows evidence");
  assert.ok(sectionStart < landing.indexOf("styles.builtBand"), "runner minutes section precedes the built band");
  assert.ok(sectionStart < landing.indexOf('id="quickstart"'), "runner minutes section precedes the chooser");
  const section = landing.slice(sectionStart, landing.indexOf("styles.builtBand"));
  assert.ok(section.includes("06 / RUNNER MINUTES"), "section eyebrow");
  assert.ok(section.includes("How much do GitHub Actions minutes cost \u2014 and what does SolveLang charge?"), "section heading");
  assert.ok(section.includes("Runner Minutes are prepaid GitHub Actions runner minutes. Buy a pack once \u2014 minutes never auto-renew \u2014 connect GitHub a single time, and point your workflows at the SolveLang labels. Every job runs on a fresh machine created for that job alone and destroyed when the job ends. Minutes meter per second with a 10-second minimum, and your balance and its expiry are always visible in your account."), "section body");
  assert.ok(section.includes("Start with 300 free Standard minutes: they are added when you connect GitHub and claim them in your account \u2014 no card required \u2014 and stay valid for 30 days."), "trial line");
  assert.ok(section.includes("Standard minutes: 5,000 for $20 \u00b7 25,000 for $100 \u00b7 100,000 for $400. High-Power minutes for heavy jobs are a separate pool at their own prices. Faster is never free: guaranteed on-demand starts draw at 2\u00d7, always shown as their own line."), "price line");
  assert.ok(section.includes("Every minute carries Job Protection \u2014 billed only for jobs a SolveLang machine actually ran, exactly once."), "proof line");
  assert.ok(section.includes('href="/services/"'), "section links to services");
  assert.ok(section.includes('href="/solutions/job-protection/"'), "section links to job protection");
  assert.ok(section.includes("How it works"), "services link label");
  assert.ok(section.includes("The guarantees"), "job protection link label");
  /* the chooser: renumbered eyebrow and nine cards, the fifth is Runner Minutes */
  assert.ok(landing.includes("07 / START WITH SOLVE"), "chooser eyebrow renumbered");
  assert.ok(!landing.includes("06 / START WITH SOLVE"), "old chooser eyebrow is gone");
  const chooser = landing.slice(landing.indexOf('id="quickstart"'), landing.indexOf("styles.finalSection"));
  const cards = chooser.match(/<article data-reveal/g) ?? [];
  assert.equal(cards.length, 9, "chooser has nine cards");
  assert.ok(chooser.includes("<span>05 / PREPAID RUNNER MINUTES</span>"), "fifth card title line");
  assert.ok(chooser.includes("<h3>Runner Minutes</h3>"), "fifth card heading");
  assert.ok(chooser.includes("Run your GitHub Actions on SolveLang machines. Prepaid minutes, metered per second, on fresh machines created per job."), "fifth card body");
  assert.ok(chooser.includes('href="/services/"'), "fifth card links to services");
  assert.ok(chooser.includes("See Runner Minutes"), "fifth card link label");
  assert.ok(chooser.includes("<span>08 / REPO FIX AUDIT \u2014 LIVE</span>"), "eighth card title line");
  assert.ok(chooser.includes("<h3>SolveLang fixes code</h3>"), "eighth card heading");
  assert.ok(chooser.includes("$399 once."), "eighth card states the audit price");
  assert.ok(chooser.includes('href="/repo-fix-audit/"'), "eighth card links to the audit page");
});

const {
  QUEUE_CARDS,
  BREAKER_ID,
  BATCH_LABEL,
  BREAK_BANNER,
  ISOLATE_BANNER,
  MERGE_BANNER,
  BEAT_BANNERS,
  DESKTOP_TIMELINE,
  MOBILE_TIMELINE,
  phaseAt,
  SEQUENCE_DESCRIPTION,
} = require("../.studio-test-dist/public-site/(english)/process-solution/queue-animation.js");
const queueComponent = read("app/(english)/process-solution/QueueAnimation.tsx");
const queueCss = read("app/(english)/process-solution/QueueAnimation.module.css");
const queueEngine = read("app/(english)/process-solution/queue-animation.ts");

test("queue animation tells only the brief's story, with generic PR titles", () => {
  assert.deepEqual(
    QUEUE_CARDS.map((card) => card.title),
    ["feat/auth-retry", "fix/cache-ttl", "chore/deps-bump", "feat/export-csv"],
  );
  const breaker = QUEUE_CARDS.find((card) => card.id === BREAKER_ID);
  assert.equal(breaker?.title, "fix/cache-ttl");
  assert.equal(breaker?.breaker, true);
  assert.equal(QUEUE_CARDS.filter((card) => card.breaker).length, 1);
  assert.equal(BATCH_LABEL, "Combined tree — testing together");
  assert.equal(BREAK_BANNER, "Combined check failed.");
  assert.equal(ISOLATE_BANNER, "Breaker isolated — returned to its author.");
  assert.equal(MERGE_BANNER, "Main stayed green.");
  assert.equal(BEAT_BANNERS.hold, MERGE_BANNER);
  assert.ok(SEQUENCE_DESCRIPTION.length > 40);
});

test("queue timelines stay inside the shared loop budget", () => {
  for (const timeline of [DESKTOP_TIMELINE, MOBILE_TIMELINE]) {
    assert.ok(timeline.totalMs >= 9_000 && timeline.totalMs <= 14_000, `${timeline.variant} total ${timeline.totalMs}`);
    assert.ok(timeline.holdMs >= 1_500, `${timeline.variant} hold ${timeline.holdMs}`);
    assert.equal(timeline.beats[0].startMs, 0);
    assert.equal(timeline.beats[timeline.beats.length - 1].endMs, timeline.totalMs);
    for (let i = 1; i < timeline.beats.length; i += 1) {
      assert.equal(timeline.beats[i].startMs, timeline.beats[i - 1].endMs, `${timeline.variant} beat ${i} is contiguous`);
    }
    assert.deepEqual(
      timeline.beats.map((beat) => beat.id),
      ["queue", "batch", "break", "bisect", "isolate", "merge", "hold"],
    );
  }
  assert.ok(MOBILE_TIMELINE.totalMs < DESKTOP_TIMELINE.totalMs, "mobile loop is the calm, shortened one");
  assert.equal(MOBILE_TIMELINE.secondSplitAt, null, "mobile performs a single bisect split");
  assert.ok(DESKTOP_TIMELINE.secondSplitAt !== null && DESKTOP_TIMELINE.secondSplitAt > 0 && DESKTOP_TIMELINE.secondSplitAt < 1);
});

test("phaseAt walks every beat in order, reports the beat banner, and wraps", () => {
  for (const [variant, timeline] of [["desktop", DESKTOP_TIMELINE], ["mobile", MOBILE_TIMELINE]]) {
    const seen = [];
    for (let t = 0; t < timeline.totalMs; t += 50) {
      const phase = phaseAt(t, variant);
      assert.equal(phase.banner, BEAT_BANNERS[phase.beat]);
      assert.ok(phase.progress >= 0 && phase.progress <= 1);
      assert.ok(phase.cycleMs >= 0 && phase.cycleMs < timeline.totalMs);
      if (seen[seen.length - 1] !== phase.beat) seen.push(phase.beat);
    }
    assert.deepEqual(seen, ["queue", "batch", "break", "bisect", "isolate", "merge", "hold"]);
    assert.equal(phaseAt(timeline.totalMs + 100, variant).beat, phaseAt(100, variant).beat);
    assert.equal(phaseAt(-100, variant).cycleMs, phaseAt(timeline.totalMs - 100, variant).cycleMs);
  }
  const desktopBisectMid = DESKTOP_TIMELINE.beats.find((beat) => beat.id === "bisect");
  const beforeSecondSplit = phaseAt(desktopBisectMid.startMs + 10, "desktop");
  const afterSecondSplit = phaseAt(desktopBisectMid.endMs - 10, "desktop");
  assert.equal(beforeSecondSplit.secondSplit, false);
  assert.equal(afterSecondSplit.secondSplit, true);
});

test("queue component honours the motion, pause, and accessibility contracts", () => {
  assert.match(queueComponent, /IntersectionObserver/);
  assert.match(queueComponent, /visibilitychange/);
  assert.match(queueComponent, /prefers-reduced-motion: reduce/);
  assert.match(queueComponent, /role="img"/);
  assert.match(queueComponent, /aria-hidden="true"/);
  assert.match(queueComponent, /sr-only/);
  assert.match(queueComponent, /h-\[448px\]/);
  assert.match(queueComponent, /sm:h-\[468px\]/);
  assert.match(queueCss, /transition-property: transform, opacity/);
  const keyframeBodies = [...queueCss.matchAll(/@keyframes[^{]+\{([\s\S]*?)\n\}/g)].map((match) => match[1]);
  assert.ok(keyframeBodies.length >= 1, "the shimmer keyframes exist");
  for (const body of keyframeBodies) {
    const properties = [...body.matchAll(/([a-z-]+)\s*:/g)].map((match) => match[1]);
    assert.ok(properties.length >= 1, "keyframes declare at least one property");
    for (const property of properties) {
      assert.ok(property === "transform" || property === "opacity", `keyframe animates ${property}`);
    }
  }
  assert.match(queueCss, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(queueEngine, /document\.|window\.|requestAnimationFrame/);
  for (const source of [queueComponent, queueEngine]) {
    assert.doesNotMatch(source, /upcomingsounds/i);
    assert.doesNotMatch(source, /saiidz/);
  }
});

test("process solution hero pairs the headline with the queue animation", () => {
  const page = read("app/(english)/process-solution/page.tsx");
  assert.match(page, /import QueueAnimation from "\.\/QueueAnimation";/);
  assert.match(page, /<QueueAnimation \/>/);
  assert.match(page, /lg:grid-cols-\[minmax\(0,1fr\)_minmax\(0,430px\)\]/);
  assert.match(page, /Become a design partner/);
  assert.match(page, /hello@solve-lang\.com/);
});
test("services page publishes the full service list with live labels", () => {
  const page = read("app/(english)/services/page.tsx");
  assert.match(page, /Runner Minutes/);
  assert.match(page, /How onboarding works/);
  assert.match(page, /Label routing/);
  for (const price of ["$20", "$100", "$400", "$80", "$140", "$192", "$236", "$275", "$306", "$336", "$360", "$382.50"]) {
    assert.ok(page.includes(price), `services page lists the ${price} shelf price`);
  }
  for (const minutes of ["5,000", "25,000", "100,000", "1,000", "10,000"]) {
    assert.ok(page.includes(minutes), `services page lists the ${minutes}-minute pack`);
  }
  assert.match(page, /solvelang-runners-standard/);
  assert.match(page, /solvelang-runners-high-power/);
  assert.match(page, /\/account\/runner-minutes-checkout\//);
  assert.match(page, /Fix it yourself/, "services page offers the fix-it-yourself help line");
  assert.match(page, /href="\/solutions\/"/, "services page links the solutions library");
  assert.doesNotMatch(page, /buy\.stripe\.com/);
  assert.match(page, /API access plans/);
  assert.ok(page.includes("$49") && page.includes("$199") && page.includes("$699"));
  assert.match(page, /\/api-pricing\//);
  assert.match(page, /Merge governance/);
  assert.match(page, /Live status:/);
  assert.match(page, /Public pricing is live/);
  assert.match(page, /\/process-solution\//);
});

test("services page onboarding section states the four real steps and the full promise", () => {
  const page = read("app/(english)/services/page.tsx");
  assert.match(page, /How onboarding works/);
  assert.match(page, /Four steps, once:/);
  assert.match(page, /Sign in<\/strong> and open Runner Minutes in your account\./);
  assert.match(page, /Install the SolveLang GitHub App<\/strong> on your account or organization, pick the repositories it may serve, and accept the permissions\./);
  assert.match(page, /Buy a minutes pack<\/strong> on SolveLang&apos;s own checkout page — jobs draw against that balance, metered per second\./);
  assert.match(page, /Point your workflows at SolveLang<\/strong> — set/);
  assert.ok(page.includes("runs-on: [self-hosted, solvelang-runners-standard]"), "onboarding states the Standard runs-on label step");
  assert.match(page, /\(or the High-Power label\) in the workflows you want served\./);
  assert.match(page, /From then on, queued jobs in the connected repositories are detected, run, metered, and settled against your balance with nothing left for you to start by hand\./);
  assert.match(page, /Repositories you add to the installation later are picked up automatically\./);
  const order = ["Sign in</strong>", "Install the SolveLang GitHub App</strong>", "Buy a minutes pack</strong>", "Point your workflows at SolveLang</strong>", "Repositories you add to the installation later"];
  const indices = order.map((s) => page.indexOf(s));
  assert.ok(indices.every((i) => i >= 0), "all four steps and the closing promise are present");
  assert.ok(indices.every((v, i) => i === 0 || v > indices[i - 1]), "the four steps appear in order before the closing promise");
  assert.doesNotMatch(page, /Zero-step onboarding/);
  assert.doesNotMatch(page, /That is the whole setup/);
  assert.doesNotMatch(page, /Sign in, install the SolveLang GitHub App, pick your repositories/);
});

test("services page publishes runner-minutes Product and FAQ schema built from its own shelf", () => {
  const page = read("app/(english)/services/page.tsx");
  assert.match(page, /"@type": "Product"/);
  assert.match(page, /SolveLang Runner Minutes/);
  assert.match(page, /standardPacks\.map/, "schema offers are generated from the visible Standard table");
  assert.match(page, /highPowerPacks\.map/, "schema offers are generated from the visible High-Power table");
  assert.match(page, /id="services-runner-minutes-json-ld"/);
  assert.match(page, /"@type": "FAQPage"/);
  assert.match(page, /id="services-faq-json-ld"/);
  assert.match(page, /How are runner minutes metered\?/);
  assert.match(page, /Is faster processing free\?/);
  assert.match(page, /Where do I buy runner minutes\?/);
});

test("services route is registered for the sitemap and linked in primary navigation", () => {
  assert.match(read("app/i18n/routes.ts"), /segment: "services"[^\n]+sitemap: true/);
  assert.ok(primaryLinks.some((link) => link.href === "/services/"), "primary navigation links to /services/");
});

test("process solution page is labeled live with public per-developer pricing", () => {
  const page = read("app/(english)/process-solution/page.tsx");
  assert.match(page, />Live</);
  assert.match(page, /Live status:/);
  assert.match(page, /\$20 per developer\/mo/);
});

test("process solution and services carry the approved Live status line verbatim", () => {
  const approved = "Live status:</strong> Process Solution is live. The merge-governance service is deployed and running \u2014 binding rules, kill switches, and every decision written to the audit log \u2014 and the queue engine governs production repositories today, with self-serve Enable in the Live Center. Public pricing is live \u2014 Indie $19 per developer/mo, Regular $20 per developer/mo ($240/yr), Plus $50 per developer/mo ($600/yr). Assisted onboarding is available if you want a human alongside: write to hello@solve-lang.com.";
  const ps = read("app/(english)/process-solution/page.tsx");
  const sv = read("app/(english)/services/page.tsx");
  assert.ok(ps.includes(approved), "process solution page carries the approved Live line");
  assert.ok(sv.includes(approved), "services page carries the approved Live line");
  assert.doesNotMatch(ps, /Pilot status:|is in pilot/);
  assert.doesNotMatch(sv, /Pilot status:|is in pilot/);
  assert.ok(sv.includes("Process Solution (merge governance)</td><td className=\"py-3 pr-4\">Live</td>"), "matrix row is Live");
  assert.ok(sv.includes("Yes</td><td className=\"py-3\">December 22, 2026</td>"), "matrix row verified December 22, 2026");
  assert.ok(sv.includes("Published \u2014 v0.5.0"), "matrix MCP row is v0.5.0");
  assert.ok(sv.includes("npx --yes @solvelang/mcp-server@0.5.0"), "matrix MCP row carries the bare 0.5.0 command");
  const data = read("app/(english)/process-solution/process-solution-data.ts");
  assert.ok(data.includes("Proven on the live queue"), "CI chips label the live queue");
});

test("api pricing page carries the runner minutes shelf summary", () => {
  const page = read("app/(english)/api-pricing/page.tsx");
  assert.match(page, /Runner minutes · Live/);
  assert.match(page, /5,000 minutes \$20/);
  assert.match(page, /\/services\//);
  assert.match(page, /\/account\/runner-minutes-checkout\//);
});

test("api pricing page publishes API plan and runner-minutes schema", () => {
  const page = read("app/(english)/api-pricing/page.tsx");
  assert.match(page, /"@type": "Product"/);
  assert.match(page, /SolveLang API Access Plans/);
  assert.match(page, /plans\.map/, "API plan offers are generated from the visible plans table");
  assert.match(page, /id="api-plans-json-ld"/);
  assert.match(page, /"@type": "AggregateOffer"/);
  assert.match(page, /lowPrice: "80"/);
  assert.match(page, /highPrice: "400"/);
  assert.match(page, /id="api-pricing-runner-minutes-json-ld"/);
  assert.match(page, /"@type": "FAQPage"/);
  assert.match(page, /id="api-pricing-faq-json-ld"/);
  assert.match(page, /What does one API credit cover\?/);
});

test("runner minutes checkout points at the live service by default", () => {
  const component = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  assert.match(component, /NEXT_PUBLIC_RUNNER_MINUTES_BASE_URL \|\| "https:\/\/runners\.solve-lang\.com"/);
});

test("runner minutes checkout shows the customer balance in its account panel", () => {
  const component = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  // Owner decision (Nov 29, 2026): customer balances are shown. The
  // checkout reads the same account view as the account home; the
  // balances slice of that payload is typed, stored from the read,
  // and rendered - the page may not silently discard it again.
  assert.match(component, /balances\?: RunnerMinutesAccountBalances/);
  assert.match(component, /setMinutesBalances\(minutesAccount\.balances \?\? null\)/);
  assert.match(component, /minutesBalances\.standard\.minutes/);
  assert.match(component, /minutesBalances\.highPower\.minutes/);
  assert.match(component, /minutes left/);
  // The balance block lives inside the account panel: after the
  // panel's status row and before the paused line that follows it.
  const panelAt = component.indexOf('Runner minutes: {minutesStatus === "paused" ? "Paused" : "Active"}');
  const balanceAt = component.indexOf("{minutesBalances ? (");
  const pausedLineAt = component.indexOf("{RUNNER_MINUTES_PAUSED_LINE}", panelAt);
  assert.ok(panelAt !== -1 && balanceAt > panelAt, "balance block sits inside the account panel, after the status row");
  assert.ok(pausedLineAt !== -1 && balanceAt < pausedLineAt, "balance block precedes the paused line in the panel");
});

test("runner minutes checkout terms state the GitHub fee is absorbed, never passed through", () => {
  const checkout = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  // Standing product decision (Nov 13, 2026): if GitHub's announced
  // $0.002/min self-hosted runner fee ever takes effect, SolveLang absorbs
  // it. The terms line must say so, and must never again claim the fee is
  // passed through to the customer.
  assert.match(checkout, /\$0\.002 per minute fee for self-hosted runners/);
  assert.match(checkout, /SolveLang absorbs it — it is never passed through to you/);
  assert.doesNotMatch(checkout, /passed through at cost/);
});

test("terms of use carry the three trial sentences verbatim in the entitlements section", () => {
  const legal = JSON.parse(read("app/legal-content.json"));
  const section = legal.terms.find(([heading]) => heading === "Tokens, credits, entitlements, and requests");
  assert.ok(section, "the terms keep the tokens, credits, entitlements, and requests section");
  const paragraphs = section[1];
  // Decision D7 (Saiid, Nov 21, 2026) approved the three trial sentences
  // from the trial-abuse procedure spec (section 5.4) word-for-word: one
  // trial per person/legal entity, non-transferable with the repository
  // carrying its trial history, and the revoke/suspend right where trials
  // are farmed. They ship as one paragraph in this section and may not be
  // paraphrased, softened, or dropped.
  const trialParagraph = paragraphs.find((paragraph) => paragraph.includes("One trial per person/legal entity"));
  assert.ok(trialParagraph, "the entitlements section carries the trial paragraph");
  assert.ok(trialParagraph.includes("One trial per person/legal entity, regardless of accounts, installations, or repositories used."));
  assert.ok(trialParagraph.includes("Trials are non-transferable and a transferred repository carries its trial history with it."));
  assert.ok(trialParagraph.includes("We may revoke unused trial minutes and suspend eligibility where trials are farmed."));
  // The build-local copy must stay byte-identical to the canonical
  // entitlement contract copy (also pinned by the check-core legal test).
});

test("runner minutes checkout carries an optional verification code in the payment action area", () => {
  const checkout = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  // The field exists, in plain language, wired to its own state.
  assert.match(checkout, /Have a verification code\?/);
  assert.match(checkout, /id="runner-minutes-verification-code"/);
  assert.match(checkout, /const \[verificationCode, setVerificationCode\] = useState\(""\);/);
  // It lives with the payment action: it follows the not-configured
  // notice in the source (so it renders only in the configured branch,
  // never where the notice sits) and precedes the payment button.
  const noticeAt = checkout.indexOf("Runner Minutes checkout is being switched on.");
  const fieldAt = checkout.indexOf('id="runner-minutes-verification-code"');
  const buttonAt = checkout.indexOf("Continue to payment");
  assert.ok(noticeAt !== -1 && fieldAt > noticeAt, "code field sits in the configured payment branch, after the notice");
  assert.ok(fieldAt !== -1 && buttonAt !== -1 && fieldAt < buttonAt, "code field precedes the payment button");
});

test("runner minutes verification code is sent only when entered and never reaches Stripe", () => {
  const checkout = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  const start = checkout.slice(checkout.indexOf("async function startPayment()"), checkout.indexOf("async function confirmPayment()"));
  // With no code entered, the request body is exactly the old shape.
  assert.match(start, /: \{ pack: pack\.key, requestId \}/);
  // An entered code rides along under its own field name.
  assert.match(start, /verificationCode: trimmedCode/);
  // The verification branch is answered before Stripe is ever loaded,
  // and lands on the verified success phase.
  const branchAt = start.indexOf("isVerificationCheckoutResponse(result)");
  const stripeAt = start.indexOf("loadStripe(");
  assert.ok(branchAt !== -1 && stripeAt !== -1 && branchAt < stripeAt, "verification is answered before loadStripe");
  assert.match(start, /setPhase\("verified-done"\)/);
  // The guard is strict: a true verification marker at amountCents 0.
  assert.match(checkout, /result\.verification === true && result\.amountCents === 0/);
});

test("runner minutes verified success shows $0.00 and the credited minutes, and the paid path copy is untouched", () => {
  const checkout = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  assert.match(checkout, /Verification code accepted/);
  assert.match(checkout, /dollars\(verified\.amountCents\)/);
  assert.match(checkout, /minutes are credited to your account balance/);
  // No-code behaviour is unchanged: the Elements session is still
  // required, and the not-configured notice still reads as before.
  assert.match(checkout, /if \(!result\.clientSecret \|\| !result\.publishableKey\) throw new Error\("Stripe checkout did not return a secure payment session\."\);/);
  assert.match(checkout, /Runner Minutes checkout is being switched on\. The packs and prices above are final/);
});

test("runner minutes buy page shows the selection and the honest not-yet-on state at the point of selection", () => {
  const checkout = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  // The header copy branches on the configuration state: only the
  // configured copy may promise the Stripe payment form.
  assert.match(checkout, /\{CHECKOUT_CONFIGURED \? \(/);
  assert.match(checkout, /Payment is not switched on yet: when sales open, it switches on right here on this page/);
  // In the unconfigured block, the selection echo sits directly above the
  // switched-on notice, and the block renders no button at all — the
  // honest message is the state, never a fake disabled Continue.
  const start = checkout.indexOf("{!CHECKOUT_CONFIGURED ? (");
  assert.ok(start >= 0, "the unconfigured selection block exists");
  const block = checkout.slice(start, checkout.indexOf(") : (", start));
  const echoAt = block.indexOf("Selected:");
  const noticeAt = block.indexOf("Runner Minutes checkout is being switched on");
  assert.ok(echoAt >= 0 && noticeAt > echoAt, "the selection echo sits directly above the switched-on notice");
  assert.match(block, /\{pack\.label\} — \$\{pack\.totalDollars\}/);
  assert.doesNotMatch(block, /<button/);
  // Continue to payment exists exactly once — inside the configured
  // branch — and starting payment stays impossible while unconfigured.
  assert.equal(checkout.split("Continue to payment").length - 1, 1);
  assert.match(checkout, /if \(!account \|\| phase === "creating" \|\| !CHECKOUT_CONFIGURED\) return;/);
});

test("runner minutes checkout carries the pause and start control with the paused message", () => {
  const checkout = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  // The minutes account is read from the runners service with the same
  // session-authenticated customer pattern as the purchase call.
  assert.match(checkout, /"\/customer\/runner-minutes\/account"/);
  // The status semantics, the pause/resume endpoints, the toggle
  // label, and the paused line live in the shared core module — the
  // account home's Runner minutes card folds the same control in
  // through those helpers, so the two surfaces cannot drift.
  const account = read("app/account/core/runner-minutes-account.ts");
  assert.match(checkout, /from "@\/app\/account\/core\/runner-minutes-account"/);
  assert.match(account, /export type RunnerMinutesStatus = "active" \| "paused";/);
  assert.match(account, /return account\.status === "paused" \? "paused" : "active";/);
  assert.match(account, /"\/customer\/runner-minutes\/pause" \| "\/customer\/runner-minutes\/resume"/);
  assert.match(account, /status === "paused" \? "\/customer\/runner-minutes\/resume" : "\/customer\/runner-minutes\/pause";/);
  assert.match(account, /status === "paused" \? "Start minutes" : "Pause minutes";/);
  assert.match(account, /Your minutes are paused — jobs will not run and no minutes will be used\./);
  // The control offers Pause while active and Start while paused, and
  // the paused state carries the plain-language line verbatim.
  assert.match(checkout, /\{runnerMinutesToggleLabel\(minutesStatus\)\}/);
  assert.match(checkout, /\{RUNNER_MINUTES_PAUSED_LINE\}/);
  // Toggling posts to the matching endpoint with the account CSRF
  // token, then re-reads the account and renders the reported state.
  const toggle = checkout.slice(checkout.indexOf("async function toggleMinutes()"), checkout.indexOf("useEffect(() => {"));
  assert.match(toggle, /runnerMinutesTogglePath\(minutesStatus\)/);
  assert.match(toggle, /method: "POST", csrfToken: account\.csrfToken/);
  assert.match(toggle, /setMinutesStatus\(await loadRunnerMinutesStatus\(\)\)/);
  assert.match(toggle, /setMinutesError\(caught instanceof Error \? caught\.message/);
  // Pausing never disables buying: the purchase controls carry no
  // minutes-status disable and Continue to payment still exists once.
  assert.doesNotMatch(checkout, /disabled=\{minutesStatus/);
  assert.equal(checkout.split("Continue to payment").length - 1, 1);
});

test("account home runner minutes card carries the same pause and start control", () => {
  const home = read("app/account/home/AccountHome.tsx");
  // The card consumes the same shared core helpers as the checkout
  // control — one implementation, two surfaces.
  assert.match(home, /from "@\/app\/account\/core\/runner-minutes-account"/);
  // The account read resolves the reported status through the shared
  // resolver, and the status display mirrors the checkout control's.
  assert.match(home, /setMinutesStatus\(runnerMinutesStatus\(view\)\)/);
  assert.match(home, /Runner minutes: \{minutesStatus === "paused" \? "Paused" : "Active"\}/);
  // The control offers Pause while active and Start while paused, and
  // the paused state carries the shared plain-language line verbatim.
  assert.match(home, /\{runnerMinutesToggleLabel\(minutesStatus\)\}/);
  assert.match(home, /\{RUNNER_MINUTES_PAUSED_LINE\}/);
  // Toggling posts through the shared endpoint helper with the
  // account CSRF token, then re-reads the account and renders the
  // reported state — the same discipline as the checkout control.
  // The re-read applies the reported view through applyMinutesView,
  // which resolves the status through the shared resolver (the
  // whole-file assertion above).
  const toggle = home.slice(home.indexOf("async function toggleMinutes()"), home.indexOf('if (screen === "loading")'));
  assert.match(toggle, /runnerMinutesTogglePath\(minutesStatus\)/);
  assert.match(toggle, /method: "POST", csrfToken: dashboard\.csrfToken/);
  assert.match(toggle, /await rereadMinutes\(\)/);
  assert.match(toggle, /setMinutesError\(caught instanceof Error \? caught\.message/);
  // The control renders only once the balance read has reported, so
  // the card never offers a toggle on a guessed state.
  assert.match(home, /\{balanceState === "ready" && minutes \? \(/);
});

test("live center queue dashboard carries the queue panel with per-PR progress rows", () => {
  const board = read("app/account/live-center/LiveCenterBoard.tsx");
  const queue = read("app/account/live-center/LiveCenterQueue.tsx");
  assert.match(board, /Queue dashboard/);
  assert.match(queue, /Queued/);
  assert.match(queue, /Dequeued — with reasons/);
  assert.match(queue, /paginateList\(board\.pullRequests, page\)/);
  assert.match(queue, /showPosition badge=\{queueBadgeFor\(pr, batch\)\}/);
});

test("the runners view renders every runner in one table when the payload carries the fleet", () => {
  const runs = read("app/account/live-center/LiveCenterRuns.tsx");
  // Owner-ruled Dec 5, 2026: one table for all runners (working,
  // free, offline), 60 rows per page, and the waiting section shows
  // at most 30 shards.
  assert.match(runs, /All runners/);
  assert.match(runs, /board\.fleet\.available/);
  assert.match(runs, /board\.fleet\.runners/);
  assert.match(runs, /allRows\.slice\(tablePager\.start/);
  assert.match(runs, /RUNNERS_PER_PAGE = 60/);
  assert.match(runs, /WAITING_SHARDS_SHOWN = 30/);
  assert.match(runs, /Repository Administration, read-only/);
});

test("account home page exists and carries the three account cards", () => {
  const page = read("app/(english)/account/page.tsx");
  // The bare /account/ address is a real page now, noindexed like its
  // sibling account pages, rendering the account home component.
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /<AccountHome \/>/);
  const home = read("app/account/home/AccountHome.tsx");
  // All three cards are there, with their exact destinations.
  assert.match(home, />API account</);
  assert.match(home, /href="\/account\/api-keys\/"/);
  assert.match(home, />Live Center</);
  assert.match(home, /href="\/account\/live-center\/"/);
  assert.match(home, />Runner minutes</);
  assert.match(home, /href="\/account\/runner-minutes-checkout\/"/);
  assert.match(home, /Buy a minutes pack/);
  // The session gate is the same account read every account page makes.
  assert.match(home, /"\/customer\/account"/);
  // The balance is the same Runner Minutes account read the checkout
  // page makes — same endpoint, same default service address and
  // override — and it is never guessed when the read fails.
  assert.match(home, /"\/customer\/runner-minutes\/account"/);
  assert.match(home, /NEXT_PUBLIC_RUNNER_MINUTES_BASE_URL \|\| "https:\/\/runners\.solve-lang\.com"/);
  assert.match(home, /could not load your balance/i);
});

test("a dead sign-in link explains itself instead of failing silently", () => {
  const page = read("app/(english)/account/api-keys/page.tsx");
  assert.match(page, /That sign-in link is invalid or expired — request a fresh one below\./);
  // The message is set on the verify-failure path of the magic-token
  // branch, and the hash is cleared there too — the plain no-token load
  // never reaches this branch and keeps swallowing 401s in silence.
  const start = page.indexOf("const token = magicTokenFromHash");
  assert.ok(start >= 0, "the magic-token branch exists");
  const tokenBranch = page.slice(start, page.indexOf('"/customer/account"', start));
  assert.match(tokenBranch, /\/customer\/auth\/verify/);
  assert.match(tokenBranch, /setError\("That sign-in link is invalid or expired/);
  assert.match(tokenBranch, /window\.history\.replaceState/);
  assert.match(page, /apiError\.status !== 401/);
});

test("sign-in shows one quick-check step and no dead buttons while it runs", () => {
  const page = read("app/(english)/account/api-keys/page.tsx");
  const botCheck = read("app/account/core/signin-bot-check.tsx");
  assert.match(botCheck, /export const signInTurnstileConfigured = turnstileSiteKey\.length > 0;/);
  // The pending flag still derives from the same place: configured
  // and no token yet.
  assert.match(page, /const botCheckPending = signInTurnstileConfigured && !turnstileToken;/);
  // Clarity fix (Dec 20, 2026): while the check runs, neither form
  // renders a disabled, clickable-looking submit button \u2014 the old
  // gated-disabled buttons drew 13 dead-click sessions. Each form
  // shows the plain waiting line instead, exactly once per form.
  assert.equal((page.match(/disabled=\{busy \|\| botCheckPending\}/g) || []).length, 0);
  assert.equal((page.match(/Waiting for the quick check above/g) || []).length, 2);
  // The widget itself renders exactly once, inside the labelled
  // Step 1 block above the forms \u2014 never at the page bottom, where
  // the old "complete the quick check above" hint pointed nowhere.
  assert.equal((page.match(/<SignInTurnstile/g) || []).length, 1);
  assert.match(page, /Step 1 \u2014 quick check/);
  assert.ok(page.indexOf("Step 1") < page.indexOf("<SignInTurnstile"), "the Step 1 label precedes the widget");
  assert.ok(page.indexOf("<SignInTurnstile") < page.indexOf("Use your email address or username and password"), "the widget renders above the sign-in forms");
});

test("a dead sign-in link never decides the screen by itself", () => {
  const page = read("app/(english)/account/api-keys/page.tsx");
  // The verify-failure branch sets the explanation and nothing
  // else: the session read after it decides between the dashboard
  // and the sign-in form, so a signed-in visitor who opens a used
  // link keeps their session (and sees the banner on it).
  const start = page.indexOf("if (verifyFailed || !result)");
  assert.ok(start >= 0, "the verify-failure branch exists");
  const failureBranch = page.slice(start, page.indexOf("else if (result.mfaRequired", start));
  assert.match(failureBranch, /setError\("That sign-in link is invalid or expired/);
  assert.doesNotMatch(failureBranch, /setScreen\(/);
  assert.doesNotMatch(failureBranch, /return;/);
  // The session read still follows the token branch.
  assert.ok(page.indexOf('"/customer/account"', start) > start);
});

test("each sign-in button shows busy only for its own form", () => {
  const page = read("app/(english)/account/api-keys/page.tsx");
  assert.match(page, /const \[busyForm, setBusyForm\] = useState<"password" \| "link" \| null>\(null\);/);
  assert.match(page, /\{busyForm === "password" \? "Signing in\u2026" : "Sign in"\}/);
  assert.match(page, /\{busyForm === "link" \? "Sending\u2026" : "Email me a sign-in link"\}/);
  assert.doesNotMatch(page, /\{busy \? "Signing in\u2026"/);
  assert.doesNotMatch(page, /\{busy \? "Sending\u2026"/);
  // Each submit handler marks its own form and clears the mark in
  // its finally block.
  const passwordLogin = page.slice(page.indexOf("async function passwordLogin"), page.indexOf("async function verifyMfa"));
  assert.match(passwordLogin, /setBusyForm\("password"\)/);
  assert.match(passwordLogin, /setBusyForm\(null\)/);
  const requestLink = page.slice(page.indexOf("async function requestLink"), page.indexOf("async function saveCredentials"));
  assert.match(requestLink, /setBusyForm\("link"\)/);
  assert.match(requestLink, /setBusyForm\(null\)/);
});

test("signed-out account home sends visitors to the real sign-in page", () => {
  const home = read("app/account/home/AccountHome.tsx");
  // A 401 from the session read is proof of signed-out: the visitor
  // is sent to the full sign-in page instead of the bare two-link
  // gate. Any other failure keeps the gate, with its error showing.
  const gate = home.slice(home.indexOf("async function prepare()"), home.indexOf("async function toggleMinutes()"));
  assert.match(gate, /apiError\?\.status === 401/);
  assert.match(gate, /window\.location\.replace\("\/account\/api-keys\/"\)/);
  assert.match(gate, /setScreen\("signed-out"\)/);
});

const {
  STUDIO_DWELL_MS,
  STUDIO_START_MS,
  REVEAL_SWEEP_LINE,
  clamp01,
  pinProgress,
  traversalProgress,
  warmth,
  revealDue,
  heroParallax,
  flowPaint,
} = require("../.studio-test-dist/public-site/components/homepage/animation.js");
const landingAnimation = read("app/components/homepage/LandingAnimation.tsx");
const landingAnimCss = read("app/components/homepage/animation.module.css");
const landingAnimEngine = read("app/components/homepage/animation.ts");
const landingPage = read("app/components/homepage/LandingPage.tsx");
const landingCss = read("app/components/homepage/landing.module.css");

test("homepage animation math: pin and traversal progress clamp to the frame", () => {
  assert.equal(pinProgress(10, 1900, 1000), 0);
  assert.equal(pinProgress(0, 1900, 1000), 0);
  assert.equal(pinProgress(-450, 1900, 1000), 0.5);
  assert.equal(pinProgress(-900, 1900, 1000), 1);
  assert.equal(pinProgress(-5000, 1900, 1000), 1);
  assert.equal(traversalProgress(1000, 800, 1000), 0);
  assert.equal(traversalProgress(100, 800, 1000), 0.5);
  assert.equal(traversalProgress(-800, 800, 1000), 1);
  assert.equal(clamp01(Number.NaN), 0);
  assert.equal(clamp01(-2), 0);
  assert.equal(clamp01(2), 1);
});

test("homepage animation math: context stages warm continuously in quarters", () => {
  assert.deepEqual(warmth(0, 0), { opacity: 0.75, arrived: false });
  assert.equal(warmth(0.25, 0).arrived, true);
  assert.equal(warmth(0.25, 1).opacity, 0.75);
  assert.ok(Math.abs(warmth(0.5, 1).opacity - 1) < 1e-9);
  assert.equal(warmth(0.5, 2).opacity, 0.75);
  assert.equal(warmth(1, 3).arrived, true);
  for (let i = 0; i < 4; i += 1) assert.equal(warmth(1, i).opacity, 1);
});

test("homepage animation math: sweep line, parallax cap, studio pacing, flow beats", () => {
  assert.equal(REVEAL_SWEEP_LINE, 0.85);
  assert.equal(revealDue(849, 1000), true);
  assert.equal(revealDue(850, 1000), false);
  assert.equal(heroParallax(0), 0);
  assert.equal(heroParallax(100), 5);
  assert.equal(heroParallax(100000), 18);
  assert.equal(STUDIO_DWELL_MS, 1600);
  assert.equal(STUDIO_START_MS, 900);
  assert.deepEqual(flowPaint(0), { activeNode: 0, doneNodes: [], activeConnector: -1, doneConnectors: [], activePathStep: 0 });
  assert.deepEqual(flowPaint(1), { activeNode: 0, doneNodes: [], activeConnector: 0, doneConnectors: [], activePathStep: 0 });
  assert.deepEqual(flowPaint(2), { activeNode: 1, doneNodes: [0], activeConnector: -1, doneConnectors: [0], activePathStep: 1 });
  assert.deepEqual(flowPaint(3), { activeNode: 1, doneNodes: [0], activeConnector: 1, doneConnectors: [0], activePathStep: 1 });
  assert.deepEqual(flowPaint(4), { activeNode: 2, doneNodes: [0, 1], activeConnector: -1, doneConnectors: [0, 1], activePathStep: 2 });
});

test("homepage animation: hidden states exist only behind the JS-armed gate", () => {
  const hiddenRules = landingAnimCss
    .split("}")
    .filter((rule) => /opacity:\s*0/.test(rule) && /\[data-(reveal|scale|hero-line)\]/.test(rule));
  assert.ok(hiddenRules.length >= 3, "reveal, scale and hero-line pre-states exist");
  for (const rule of hiddenRules) assert.match(rule, /\[data-landing-anim="armed"\]/);
  assert.match(landingAnimation, /dataset\.landingAnim = "armed"/);
  assert.match(landingAnimation, /useLayoutEffect/);
  /* the page is wrapped by the orchestrator, so arming covers every section */
  assert.match(landingPage, /<LandingAnimation className="bg-\[#f5f6f4\] text-\[#102036\]">/);
  assert.match(landingPage, /<\/LandingAnimation>/);
});

test("homepage animation: observers, sweep fallback, and reduced-motion finish", () => {
  assert.match(landingAnimation, /new IntersectionObserver/);
  assert.match(landingAnimation, /window\.setTimeout\(sweep, 1500\)/);
  assert.match(landingAnimation, /revealDue\(el\.getBoundingClientRect\(\)\.top, vh\)/);
  assert.match(landingAnimation, /prefers-reduced-motion: reduce/);
  assert.match(landingAnimation, /visibilitychange/);
  const reduced = landingAnimCss.slice(landingAnimCss.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reduced, /\[data-reveal\][^}]*opacity: 1 !important/);
  assert.match(reduced, /\[data-hero-line\]/);
  assert.match(reduced, /\.scProgress i \{ transform: scaleX\(1\) !important; \}/);
  assert.match(reduced, /\.ctaGlow \{ display: none !important; \}/);
  assert.match(landingCss, /prefers-reduced-motion: reduce/);
});

test("homepage animation: only transform and opacity animate (plus studio emphasis)", () => {
  const keyframeBodies = [...landingAnimCss.matchAll(/@keyframes[^{]+\{([\s\S]*?)\n\}/g)].map((match) => match[1]);
  assert.ok(keyframeBodies.length >= 2, "the hero rise and CTA glow keyframes exist");
  for (const body of keyframeBodies) {
    const properties = [...body.matchAll(/([a-z-]+)\s*:/g)].map((match) => match[1]);
    assert.ok(properties.length >= 1, "keyframes declare at least one property");
    for (const property of properties) {
      assert.ok(property === "transform" || property === "opacity", `keyframe animates ${property}`);
    }
  }
  const transitions = [...landingAnimCss.matchAll(/transition:[^;]+/g)].map((match) => match[0]);
  assert.ok(transitions.length >= 5, "the reveal and walkthrough transitions exist");
  for (const declaration of transitions) {
    assert.doesNotMatch(declaration, /\b(width|height|top|left|right|bottom|margin|padding|gap|font-size)\b/);
  }
  const drift = landingCss.slice(landingCss.indexOf("@keyframes heroGlowDrift"), landingCss.indexOf("@keyframes heroGlowDrift") + 220);
  assert.match(drift, /transform: translate3d/);
  assert.doesNotMatch(drift, /\b(width|height|top|left)\s*:/);
  assert.doesNotMatch(landingAnimEngine, /document\.|window\.|requestAnimationFrame/);
});

test("homepage animation: solve context pin structure and continuous progress", () => {
  assert.match(landingAnimCss, /\.scPinWrap \{ background: #eaf0f3; \}/);
  assert.match(landingAnimCss, /\.scPinWrap \{ height: 190vh; position: relative; \}/);
  assert.match(landingAnimCss, /\.scPin \{ position: sticky; top: 0; min-height: 100vh;/);
  assert.match(landingAnimation, /pinProgress\(rect\.top, rect\.height, window\.innerHeight\)/);
  assert.match(landingAnimation, /warmth\(progress, Number\(el\.dataset\.scStep/);
  assert.match(landingAnimation, /matchMedia\("\(min-width: 960px\) and \(min-height: 720px\)"\)/);
  assert.match(landingPage, /data-sc-wrap=""/);
  assert.match(landingPage, /data-sc-bar=""/);
  assert.equal((landingPage.match(/data-sc-chip="/g) || []).length, 4);
  assert.match(landingPage, /data-sc-step=\{index\}/);
});

test("homepage animation: studio hooks and light-section heading contrast", () => {
  assert.equal((landingPage.match(/data-flow-node/g) || []).length, 3);
  assert.equal((landingPage.match(/data-flow-conn/g) || []).length, 2);
  assert.equal((landingPage.match(/data-tp=""/g) || []).length, 3);
  assert.equal((landingPage.match(/data-action=""/g) || []).length, 1);
  assert.match(landingPage, /data-studio-panel=""/);
  assert.match(landingPage, /data-studio-actions=""/);
  assert.match(landingAnimation, /STUDIO_DWELL_MS/);
  /* light sections inherit the root's dark ink; none of their h2s re-lightens */
  const context = landingPage.slice(landingPage.indexOf('id="solve-context"'), landingPage.indexOf('id="evidence"'));
  assert.doesNotMatch(context.match(/<h2[^>]*>/)?.[0] ?? "", /text-white/);
  assert.match(context, /bg-\[#eaf0f3\]/);
  const capabilities = landingPage.slice(landingPage.indexOf('id="capabilities"'), landingPage.indexOf('id="studio"'));
  assert.doesNotMatch(capabilities.match(/<h2[^>]*>/)?.[0] ?? "", /text-white/);
  const quickstart = landingPage.slice(landingPage.indexOf('id="quickstart"'));
  assert.doesNotMatch(quickstart.match(/<h2[^>]*>/)?.[0] ?? "", /text-white/);
});

test("account layout exists, detects the session like the account menu, and renders the sidebar only when signed in", () => {
  const layout = read("app/(english)/account/layout.tsx");
  // Same client-side session detection as SiteAccountMenu: no server
  // session exists, so the layout asks the customer API directly.
  assert.match(layout, /customerApi<CustomerDashboard>\(API_BASE, "\/customer\/account", \{ method: "GET" \}\)/);
  assert.match(layout, /customerSessionChangedEvent/);
  assert.match(layout, /caught\.status === 401 \? "signed-out" : "unavailable"/);
  // Signed out (and loading/unavailable) renders children exactly as
  // before: no shell, no sidebar, no visual change.
  assert.match(layout, /if \(sessionState !== "signed-in"\) \{\n    return <>\{children\}<\/>;\n  \}/);
  // Signed in renders the shared sidebar component inside the shell.
  assert.match(layout, /data-account-shell="signed-in"/);
  assert.match(layout, /<AccountSidebar className="order-1" \/>/);
  assert.match(read("app/components/AccountSidebar.tsx"), /data-account-sidebar="true"/);
});

test("account sidebar carries both approved groups in order with exact plain-line targets", () => {
  const sidebar = read("app/components/AccountSidebar.tsx");
  assert.match(sidebar, /\{group\.head\}/);
  assert.match(sidebar, /head: "Your account", entries: ACCOUNT_ENTRIES/);
  assert.match(sidebar, /head: "Work", entries: WORK_ENTRIES/);
  const hrefs = [...sidebar.matchAll(/href: "([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(hrefs, [
    "/account/",
    "/account/api-keys/",
    "/account/live-center/",
    "/account/live-center/#minutes",
    "/account/api-keys/#sign-in-security",
    "/studio/",
    "/check/",
    "/repository-audit/",
    "/server-audit/",
    "/audit/",
    "/run/",
    "/process-solution/",
  ]);
  const labels = [...sidebar.matchAll(/label: "([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(labels, [
    "Account home",
    "API account",
    "Live Center",
    "Runner minutes",
    "Sign-in & security",
    "Studio",
    "Workflow check",
    "Repository audit",
    "Server audit",
    "Audit",
    "Run in browser",
    "Process Solution",
  ]);
  // Plain single lines only: no sub-caption field, no sub rendering,
  // and no Buy minutes entry in the sidebar at all.
  assert.doesNotMatch(sidebar, /sub: "|entry\.sub|buy-minutes|label: "Buy minutes"/);
  // Runner minutes deep-links to the board's Minutes view by hash;
  // the board resolves its active tab from the URL hash.
  assert.match(sidebar, /deep-links to the Live Center's Minutes view/);
  const board = read("app/account/live-center/LiveCenterBoard.tsx");
  assert.match(board, /const \[tab, setTab\] = useState<TabId>\("overview"\)/);
  assert.doesNotMatch(board, /searchParams|URLSearchParams/);
});

test("sidebar active state follows the current page across both groups", () => {
  const sidebar = read("app/components/AccountSidebar.tsx");
  // Every Work entry matches its own route prefix; account entries
  // match only /account routes, so a tool page can never falsely
  // highlight an account entry (and vice versa).
  for (const target of ["/studio", "/check", "/repository-audit", "/server-audit", "/audit", "/run", "/process-solution"]) {
    assert.ok(sidebar.includes("onPath(" + JSON.stringify(target) + ")"), target);
  }
  assert.match(sidebar, /aria-current=\{active \? "page" : undefined\}/);
  // /audit/ carries its own Work entry (owner order Nov 14, 2026):
  // it appears as a target with its own active mapping.
  assert.match(sidebar, /href: "\/audit\/"/);
  assert.match(sidebar, /onPath\("\/audit"\)/);
});

test("account sidebar is a full-height left column attached to the edge, and a wrapping strip on phones", () => {
  const layout = read("app/(english)/account/layout.tsx");
  const sidebar = read("app/components/AccountSidebar.tsx");
  // Edge-attached shell: the sidebar is first (left), the content
  // second; the row stretches so the column runs the full height of
  // the account area, with no gap and no outer padding around it.
  assert.match(layout, /flex w-full flex-col sm:flex-row sm:items-stretch/);
  assert.match(layout, /<AccountSidebar className="order-1" \/>/);
  assert.match(layout, /<div className="order-2 min-w-0 flex-1">\{children\}<\/div>/);
  // The column itself mirrors the approved preview: square corners,
  // the darker #0f1626 panel, a #26314d right border only, and the
  // preview widths (184px up to 900px, then 232px). Not a card: no
  // rounding, no shadow, no sticky floating.
  assert.match(sidebar, /bg-\[#0f1626\]/);
  assert.match(sidebar, /border-\[#26314d\]/);
  assert.match(sidebar, /sm:border-r/);
  assert.match(sidebar, /sm:w-\[184px\][^"]*min-\[901px\]:w-\[232px\]/);
  assert.doesNotMatch(sidebar, /rounded-3xl|shadow-2xl|sticky/);
  // Always fully visible: both group headings render above their
  // entries and every entry renders at every width — no hiding, no
  // details/dropdown collapse, no toggle button.
  assert.match(sidebar, /head: "Your account"/);
  assert.match(sidebar, /head: "Work"/);
  assert.doesNotMatch(sidebar, /\bhidden\b|<details|<button/);
  // Phones: the entry lists become horizontal wrapping strips; the
  // sidebar stays first in the shell, above the content.
  assert.match(sidebar, /<ul className="flex flex-row flex-wrap gap-\[2px\] sm:flex-col sm:flex-nowrap">/);
});

test("tool pages shell wraps only the signed-in work routes with the shared sidebar", () => {
  const layout = read("app/(english)/layout.tsx");
  assert.match(layout, /<ToolPagesShell>\{children\}<\/ToolPagesShell>/);
  const shell = read("app/components/ToolPagesShell.tsx");
  // Route gate: exactly the work/tool pages plus the Studio
  // workspace (and /audit/, which carries its own sidebar entry).
  for (const route of ["/studio", "/check", "/repository-audit", "/server-audit", "/audit", "/run", "/process-solution"]) {
    assert.ok(shell.includes("\"" + route + "\""), route);
  }
  assert.match(shell, /const WORK_ROUTES = \[/);
  // Session gate: the same client-side detection as the account
  // menu and the account layout.
  assert.match(shell, /customerApi<CustomerDashboard>\(API_BASE, "\/customer\/account", \{ method: "GET" \}\)/);
  assert.match(shell, /customerSessionChangedEvent/);
  // Signed out or off-route renders children exactly as before.
  assert.match(shell, /if \(!isWorkPage \|\| sessionState !== "signed-in"\) \{\n    return <>\{children\}<\/>;\n  \}/);
  // Signed in on a work page: the same edge-attached left column
  // shell as the account area.
  assert.match(shell, /data-tool-shell="signed-in"/);
  assert.match(shell, /flex w-full flex-col sm:flex-row sm:items-stretch/);
  assert.match(shell, /<AccountSidebar className="order-1" \/>/);
  assert.match(shell, /<div className="order-2 min-w-0 flex-1">\{children\}<\/div>/);
});

test("tool pages stack carries the same sidebar with both plain-line groups and the Audit entry", () => {
  const sidebar = read("app/components/AccountSidebar.tsx");
  assert.match(sidebar, /head: "Your account", entries: ACCOUNT_ENTRIES/);
  assert.match(sidebar, /head: "Work", entries: WORK_ENTRIES/);
  const hrefs = [...sidebar.matchAll(/href: "([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(hrefs, [
    "/account/",
    "/account/api-keys/",
    "/account/live-center/",
    "/account/live-center/#minutes",
    "/account/api-keys/#sign-in-security",
    "/studio/",
    "/check/",
    "/repository-audit/",
    "/server-audit/",
    "/audit/",
    "/run/",
    "/process-solution/",
  ]);
  const labels = [...sidebar.matchAll(/label: "([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(labels, [
    "Account home",
    "API account",
    "Live Center",
    "Runner minutes",
    "Sign-in & security",
    "Studio",
    "Workflow check",
    "Repository audit",
    "Server audit",
    "Audit",
    "Run in browser",
    "Process Solution",
  ]);
  assert.doesNotMatch(sidebar, /sub: "|entry\.sub|buy-minutes|label: "Buy minutes"/);
  assert.match(sidebar, /href: "\/audit\/"/);
});

test("homepage hero: dark island keeps light mode from hiding the headline", () => {
  const hero = read("app/components/homepage/InteractiveHero.tsx");
  const globals = read("app/globals.css");
  /* the hero artwork stays dark in both themes; the section re-pins dark tokens */
  assert.match(hero, /styles\.hero} dark-island relative isolate overflow-hidden/);
  assert.match(globals, /\.dark-island \{/);
  const island = globals.slice(globals.indexOf(".dark-island {"));
  assert.match(island, /--ink: #e6edf3;/);
  assert.match(island, /--body-text: #c9d1d9;/);
  assert.match(island, /--accent: #58a6ff;/);
  /* the headline stays on the token; the island is what makes it resolve dark */
  assert.match(hero, /id="homepage-title"[^>]*text-ink/);
});

test("homepage light bands: light island keeps dark mode from hiding band text", () => {
  const landing = read("app/components/homepage/LandingPage.tsx");
  const globals = read("app/globals.css");
  /* the bands' artwork stays light in both themes; the band re-pins light tokens */
  assert.match(globals, /\.light-island \{/);
  const island = globals.slice(globals.indexOf(".light-island {"));
  assert.match(island, /--ink: #0f172a;/);
  assert.match(island, /--body-text: #1e293b;/);
  assert.match(island, /--accent: #0969da;/);
  /* every literal-light band carries the island: capabilities (bg #f5f6f4),
     the Solve Context pin wrap (#eaf0f3), and quickstart (bg #f5f6f4) */
  assert.match(landing, /id="capabilities" className="light-island /);
  assert.match(landing, /id="quickstart" className="light-island /);
  assert.match(landing, /scPinWrap\} light-island/);
  /* the capability headline stays on the token; the island is what makes it resolve light */
  const landingCss = read("app/components/homepage/landing.module.css");
  assert.match(landingCss, /\.capabilityRow h3 \{[^}]*color: var\(--ink\)/);
});

test("homepage boundary section: text rides theme tokens, not literal light hexes", () => {
  const landing = read("app/components/homepage/LandingPage.tsx");
  const boundary = landing.slice(landing.indexOf('id="boundaries"'), landing.indexOf('id="capabilities"'));
  assert.match(boundary, /id="boundary-title"/);
  /* the section background follows the theme (var(--canvas) below); its text must
     follow too \u2014 the literal light hexes were written for the dark canvas and
     wash out on the light one (measured 1.9:1 / 1.5:1 / 2.1:1 settled) */
  assert.doesNotMatch(boundary, /text-\[#8ab7ff\]/);
  assert.doesNotMatch(boundary, /text-\[#c2cfdf\]/);
  assert.doesNotMatch(boundary, /text-\[#9fb0c6\]/);
  /* the heading accent span rides the accent token, like the section eyebrow
     and the ledger numbers in the same section */
  assert.match(boundary, /<span className="text-accent">Explicit boundaries\.<\/span>/);
  /* both intro paragraphs ride the body-text token, like the body copy of the
     sibling theme-following sections (evidenceLedger p, benchmarkBand p) */
  assert.match(boundary, /text-xl leading-8 text-body/);
  assert.match(boundary, /mt-6 max-w-2xl leading-8 text-body/);
  /* and the section itself stays theme-following \u2014 no island conversion */
  const landingCss = read("app/components/homepage/landing.module.css");
  assert.match(landingCss, /\.boundarySection \{ background: var\(--canvas\); \}/);
});

test("homepage sweep sections: text rides theme tokens, not literal light hexes", () => {
  const landing = read("app/components/homepage/LandingPage.tsx");
  /* the four remaining theme-following spots flagged after the boundary fix:
     the Studio, Evidence, Built, and Final sections sit on var(--canvas) /
     var(--panel), so their text must follow the theme too — the literal pale
     hexes were written for the dark canvas and wash out on the light one
     (measured 1.55:1 / 1.59:1 / 1.58:1 / 2.27:1 / 1.65:1 / 1.87:1 settled) */
  for (const literal of ["#a7cbff", "#b9c8dc", "#b8c9d9", "#93a9bd", "#bacbdf", "#8cb9ff"]) {
    assert.ok(!landing.includes(`text-[${literal}]`), `literal ${literal} is gone from the homepage`);
  }
  /* general guard: no literal text hex survives anywhere on the homepage's
     theme-following sections. The only literal text hexes allowed in the file
     are the theme-independent page root (dark text on its own literal light
     background) and the Solve Context light island (dark literals on its
     fixed light background) — strip exactly those two contexts, then the
     rest of the file must be clean. */
  const withoutRoot = landing.replace('<LandingAnimation className="bg-[#f5f6f4] text-[#102036]">', "");
  assert.ok(withoutRoot.length < landing.length, "the page-root literal context was found and stripped");
  const contextStart = withoutRoot.indexOf('id="solve-context"');
  const contextEnd = withoutRoot.indexOf('id="evidence"');
  assert.ok(contextStart >= 0 && contextEnd > contextStart, "the Solve Context island slice is located");
  const themeFollowing = withoutRoot.slice(0, contextStart) + withoutRoot.slice(contextEnd);
  assert.doesNotMatch(themeFollowing, /text-\[#[0-9a-fA-F]{3,8}\]/);
  /* Studio: the statement line is blue emphasis, so it rides the accent token
     like the boundary heading span; the paragraph under it rides body-text,
     like the .studioActions paragraphs in the same section */
  const studio = landing.slice(landing.indexOf('id="studio"'), landing.indexOf('id="solve-context"'));
  assert.match(studio, /tracking-\[-0\.03em\] text-accent sm:text-3xl/);
  assert.match(studio, /mt-5 max-w-xl leading-8 text-body/);
  /* Evidence: both the lead and the body paragraph ride the body-text token,
     like the evidenceLedger and benchmarkBand paragraphs in the same section */
  const evidence = landing.slice(landing.indexOf('id="evidence"'), landing.indexOf("styles.builtBand"));
  assert.match(evidence, /text-xl leading-8 text-body/);
  assert.match(evidence, /max-w-lg leading-8 text-body/);
  /* Built band: its paragraph rides the body-text token, like the
     benchmarkBand paragraph on the sibling band */
  const built = landing.slice(landing.indexOf("styles.builtBand"), landing.indexOf('id="quickstart"'));
  assert.match(built, /mt-2 text-body/);
  /* Final: the heading accent span rides the accent token — the same device
     as the boundary heading span fixed before it */
  const final = landing.slice(landing.indexOf("styles.finalSection"));
  assert.match(final, /<span className="text-accent">Automate second\.<\/span>/);
  /* and the sections themselves stay theme-following — no island conversion */
  const landingCss = read("app/components/homepage/landing.module.css");
  assert.match(landingCss, /\.studioSection \{ background: var\(--canvas\);/);
  assert.match(landingCss, /\.evidenceSection \{ background: var\(--canvas\); \}/);
  assert.match(landingCss, /\.builtBand \{[^}]*background: var\(--panel\);/);
  assert.match(landingCss, /\.finalSection \{ background: var\(--canvas\);/);
});

test("sidebar Work group carries the Audit entry after Server audit, active on /audit/", () => {
  const sidebar = read("app/components/AccountSidebar.tsx");
  // One plain single-line entry: the Audit label, the /audit/ target,
  // and the same onPath active-state rule as its Work-group neighbours.
  assert.match(
    sidebar,
    /id: "audit",\s+label: "Audit",\s+href: "\/audit\/",\s+isActive: \(path\) => onPath\("\/audit"\)\(path\)/,
  );
  // Position inside the Work group: after "Server audit", before
  // "Run in browser" (owner order Nov 14, 2026).
  const serverAt = sidebar.indexOf('label: "Server audit"');
  const auditAt = sidebar.indexOf('label: "Audit"');
  const runAt = sidebar.indexOf('label: "Run in browser"');
  assert.ok(serverAt >= 0 && auditAt > serverAt && runAt > auditAt, "Audit sits between Server audit and Run in browser");
  // Exactly one /audit/ target in the whole sidebar.
  assert.equal(sidebar.split('href: "/audit/"').length - 1, 1);
});

test("account back links point to the account home, one target everywhere", () => {
  const touched = [
    ["app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx", 1],
    ["app/account/api-checkout/EmbeddedApiCheckout.tsx", 2],
    ["app/account/merge-governance-checkout/EmbeddedMgovCheckout.tsx", 1],
    ["app/account/api-subscription/SubscriptionManager.tsx", 1],
    ["app/(english)/account/priority/page.tsx", 2],
    ["app/(english)/account/support-automation/page.tsx", 2],
  ];
  for (const [path, expected] of touched) {
    const source = read(path);
    assert.doesNotMatch(source, /href="\/account\/api-keys\/"/, `${path} must not carry a back-link href to /account/api-keys/`);
    assert.equal((source.match(/href="\/account\/"/g) || []).length, expected, `${path} back links must target /account/`);
  }
  // Labels are unchanged; only the hrefs moved.
  assert.match(read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx"), /href="\/account\/"[\s\S]*?Back to your account/);
  assert.match(read("app/account/api-checkout/EmbeddedApiCheckout.tsx"), /href="\/account\/"[\s\S]*?Back to API account/);
  assert.match(read("app/account/api-checkout/EmbeddedApiCheckout.tsx"), /href="\/account\/"[\s\S]*?Go to your API account/);
  assert.match(read("app/account/merge-governance-checkout/EmbeddedMgovCheckout.tsx"), /href="\/account\/"[\s\S]*?Back to your account/);
  assert.match(read("app/account/api-subscription/SubscriptionManager.tsx"), /href="\/account\/"[^>]*>← Back to API account/);
  assert.match(read("app/(english)/account/priority/page.tsx"), /href="\/account\/">Return to API account/);
  assert.match(read("app/(english)/account/support-automation/page.tsx"), /href="\/account\/">Return to API account/);
  // The Live Center already pointed at the account home; it stays that way.
  const board = read("app/account/live-center/LiveCenterBoard.tsx");
  // 2 since Merge Governance moved in (Dec 21, 2026): signed-out + back link;
  // the old not-configured screen (the third) is now a panel in the board.
  assert.equal((board.match(/href="\/account\/"/g) || []).length, 2);
  assert.doesNotMatch(board, /href="\/account\/api-keys\/"/);
});

// --- S5c: connected repositories + auto-run state (account GitHub page) ---
const {
  normalizeGitHubBindings,
  normalizeRunnerMinutesAccount,
} = require("../.studio-test-dist/public-site/account/core/github-auto-run.js");
const connectedRepositories = read("app/(english)/account/github/ConnectedRepositories.tsx");
const githubAccountPage = read("app/(english)/account/github/page.tsx");

test("S5c section carries the heading and the plain-language intro verbatim", () => {
  assert.match(connectedRepositories, /Your repositories run themselves/);
  assert.match(connectedRepositories, /When a repository is connected, its checks run on SolveLang runners and use your prepaid minutes\. You do not need to do anything else\./);
  assert.match(githubAccountPage, /<ConnectedRepositories apiBase=\{API_BASE\} runnersApiBase=\{RUNNERS_API_BASE\} \/>/);
});

test("S5c customer copy keeps the banned words out of the new component", () => {
  assert.doesNotMatch(connectedRepositories, /tenant/i);
  assert.doesNotMatch(connectedRepositories, /installation/i);
  assert.doesNotMatch(connectedRepositories, /webhook/i);
  assert.doesNotMatch(connectedRepositories, /provision/i);
  assert.doesNotMatch(connectedRepositories, /\bJIT\b/);
  assert.doesNotMatch(connectedRepositories, /ledger/i);
});

test("S5c not-connected state connects through the connect-link route with a page fallback", () => {
  assert.match(connectedRepositories, /Connect GitHub/);
  assert.match(connectedRepositories, /customerApi<ConnectLinkResponse>\(apiBase, "\/customer\/github\/connect-link", \{ method: "GET" \}\)/);
  assert.match(connectedRepositories, /window\.location\.assign\(result\.installUrl\)/);
  assert.match(connectedRepositories, /githubInstallStartUrl\(apiBase\)/);
  assert.match(connectedRepositories, /Install the SolveLang app/);
});

test("S5c reads both contracts with the checkout fetch pattern", () => {
  assert.match(connectedRepositories, /customerApi<unknown>\(apiBase, "\/customer\/github\/bindings", \{ method: "GET" \}\)/);
  assert.match(connectedRepositories, /customerApi<unknown>\(runnersApiBase, "\/customer\/runner-minutes\/account", \{ method: "GET" \}\)/);
  assert.match(githubAccountPage, /NEXT_PUBLIC_RUNNER_MINUTES_BASE_URL \|\| "https:\/\/runners\.solve-lang\.com"/);
});

test("S5c connected state lists repositories and the account login in plain words", () => {
  assert.match(connectedRepositories, /Connected GitHub account:/);
  assert.match(connectedRepositories, /Connected — checks run on your minutes/);
  assert.match(connectedRepositories, /repository\.fullName/);
});

test("S5c auto-run state lines are verbatim", () => {
  assert.match(connectedRepositories, /Paused — your checks will not run and no minutes will be used\./);
  assert.match(connectedRepositories, /On — checks run automatically\./);
  assert.match(connectedRepositories, /minutesAccount\.status === "paused"/);
});

test("S5c totals render from the autoRun shape and stay absent without it", () => {
  const view = normalizeRunnerMinutesAccount({
    status: "paused",
    autoRun: {
      jobsServed: 7,
      minutesUsed: 42.5,
      secondsUsed: 2550,
      recentServes: [
        { repository: "octo/older", jobId: 11, minutes: 2, lane: "spot", outcome: "success", ranOnSolveLangRunner: true, at: "2026-11-10T10:00:00Z" },
        { repository: "octo/newer", jobId: 12, minutes: 3.5, lane: "spot", outcome: "success", ranOnSolveLangRunner: true, at: "2026-11-12T10:00:00Z" },
      ],
    },
  });
  assert.equal(view.status, "paused");
  assert.equal(view.autoRun.jobsServed, 7);
  assert.equal(view.autoRun.minutesUsed, 42.5);
  assert.equal(view.autoRun.secondsUsed, 2550);
  assert.deepEqual(view.autoRun.recentServes.map((serve) => serve.repository), ["octo/newer", "octo/older"]);
  const older = normalizeRunnerMinutesAccount({ balances: [] });
  assert.equal(older.status, "active");
  assert.equal(older.autoRun, null);
  assert.match(connectedRepositories, /Jobs run so far:/);
  assert.match(connectedRepositories, /Minutes used:/);
  assert.match(connectedRepositories, /autoRun\.recentServes\.slice\(0, 5\)/);
  assert.match(connectedRepositories, /\{autoRun \? \(/);
});

test("S5c bindings shape maps to the connected view and failures map to not connected", () => {
  const view = normalizeGitHubBindings({
    connected: true,
    installations: [{ accountLogin: "octo", state: "active" }],
    repositories: [{ fullName: "octo/repo", installationId: 42, governanceEnabled: true, paused: false }],
  });
  assert.equal(view.connected, true);
  assert.deepEqual(view.accounts, [{ login: "octo", state: "active" }]);
  assert.deepEqual(view.repositories, [
    { fullName: "octo/repo", installationId: 42, governanceEnabled: true, paused: false },
  ]);
  assert.equal(normalizeGitHubBindings(null).connected, false);
  assert.equal(normalizeGitHubBindings({}).connected, false);
  assert.equal(normalizeGitHubBindings({ connected: false }).connected, false);
  assert.match(connectedRepositories, /setBindings\(normalizeGitHubBindings\(null\)\)/);
  assert.match(connectedRepositories, /No GitHub account is connected yet\./);
});

test("legal footer stays compact on phones: wrapped link flow, never the tall column", () => {
  const footer = read("app/components/LegalFooter.tsx");
  assert.match(footer, /<nav aria-label="Policies and business contact" className="mx-auto flex max-w-6xl flex-wrap gap-x-4 gap-y-1 sm:gap-x-5 sm:gap-y-2">/);
  assert.doesNotMatch(footer, /<nav[^>]*flex-col/);
  assert.match(footer, /<footer className="border-t border-white\/10 bg-\[#0a0e1a\] px-6 py-4 text-sm leading-6 text-slate-300 sm:py-6 sm:leading-7">/);
  assert.doesNotMatch(footer, /<footer[^>]*bg-white/);
});

test("legal footer and 404 footer carry the official social profiles: GitHub and X", () => {
  const footer = read("app/components/LegalFooter.tsx");
  assert.match(footer, /<nav aria-label="Social profiles"/);
  assert.match(footer, /href="https:\/\/github\.com\/saiidz\/solvelang" target="_blank" rel="noreferrer">GitHub<\/a>/);
  assert.match(footer, /href="https:\/\/x\.com\/solve_lang" target="_blank" rel="noreferrer">X \(@solve_lang\)<\/a>/);
  const notFound = read("app/not-found.tsx");
  assert.match(notFound, /<nav aria-label="Social profiles"/);
  assert.match(notFound, /href="https:\/\/x\.com\/solve_lang" target="_blank" rel="noreferrer">X \(@solve_lang\)<\/a>/);
});


test("runner minutes admin page exists, is noindexed, and carries the owner controls", () => {
  const page = read("app/(english)/account/runner-minutes-admin/page.tsx");
  // The owner panel is a real page, noindexed like its sibling
  // account pages, rendering the admin component.
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /<RunnerMinutesAdmin \/>/);
  const panel = read("app/account/runner-minutes-admin/RunnerMinutesAdmin.tsx");
  // It reads the owner proxy's account list and shows balances and
  // status in plain words, with the account id labeled, never raw.
  assert.match(panel, /ADMIN_ACCOUNTS_PATH/);
  assert.match(panel, /Account ID:/);
  // Every tenant is NAMED on the dash: the card heading is the
  // account label and the raw tenant id sits beneath it, never the
  // generic heading with the id as the only identifier.
  const core = read("app/account/core/runner-minutes-admin.ts");
  assert.match(core, /label: string;/);
  assert.match(core, /label: asText\(account\.label\) \|\| tenantId/);
  assert.match(panel, /<h2 className="text-2xl font-bold">\{account\.label\}<\/h2>/);
  assert.doesNotMatch(panel, />Minutes account</);
  assert.ok(
    panel.indexOf("{account.label}") < panel.indexOf("Account ID:"),
    "the label heading renders above the tenant id line",
  );
  assert.match(panel, /Standard minutes/);
  assert.match(panel, /High-power minutes/);
  assert.match(panel, /Paused/);
  assert.match(panel, /Active/);
  // The four owner controls are all there.
  assert.match(panel, /Add minutes/);
  assert.match(panel, /Take minutes/);
  assert.match(panel, /Pause account/);
  assert.match(panel, /Resume account/);
  // Destructive actions pass an explicit confirm step before firing.
  assert.match(panel, /Yes, take them/);
  assert.match(panel, /Yes, pause it/);
  assert.match(panel, /This cannot be undone/);
  // Anyone who is not the owner gets the plain not-available state.
  assert.match(panel, /This page is not available for your account\./);
  // The admin token is a server-side secret: nothing in the page may
  // ever name it or the upstream admin surface.
  assert.doesNotMatch(panel, /ADMIN_TOKEN|x-admin-token|\/admin\/accounts/);
});


test("manage page dashboard is regrouped under the five approved headings in order", () => {
  const page = read("app/(english)/account/api-keys/page.tsx");
  const dashboard = page.slice(page.indexOf('id="sign-in-security"'));
  const headings = [
    ">Sign-in & security</h2>",
    ">API keys</h2>",
    ">Plan & billing</h2>",
    ">Runner minutes</h2>",
    ">Connected accounts</h2>",
  ];
  let last = -1;
  for (const heading of headings) {
    const at = dashboard.indexOf(heading);
    assert.ok(at > last, `heading ${heading} is present and in order`);
    last = at;
  }
  // The security group container carries the exact sidebar anchor.
  assert.match(page, /<section id="sign-in-security" className="mt-10">/);
  // Existing dashboard sections live inside their groups.
  const securityAt = dashboard.indexOf('id="sign-in-security"');
  const accountSecurityAt = dashboard.indexOf("Account security");
  const apiKeysGroupAt = dashboard.indexOf(">API keys</h2>");
  assert.ok(accountSecurityAt > securityAt && accountSecurityAt < apiKeysGroupAt, "account security card sits in the sign-in & security group");
  const revealAt = dashboard.indexOf("Copy this key now");
  const createAt = dashboard.indexOf("Create API key");
  const planGroupAt = dashboard.indexOf(">Plan & billing</h2>");
  assert.ok(revealAt > apiKeysGroupAt && revealAt < planGroupAt, "key reveal sits in the API keys group");
  assert.ok(createAt > apiKeysGroupAt && createAt < planGroupAt, "create key form sits in the API keys group");
  const chooseAt = dashboard.indexOf("Choose an API plan");
  const minutesGroupAt = dashboard.indexOf(">Runner minutes</h2>");
  assert.ok(chooseAt > planGroupAt && chooseAt < minutesGroupAt, "choose-a-plan cards sit in the plan & billing group");
  // The runner minutes group is navigation only: it links to the Live
  // Center minutes view and the buy-minutes checkout.
  const minutesBlock = dashboard.slice(minutesGroupAt, dashboard.indexOf(">Connected accounts</h2>"));
  assert.match(minutesBlock, /\/account\/live-center\//);
  assert.match(minutesBlock, /\/account\/runner-minutes-checkout\//);
  assert.match(minutesBlock, />Buy minutes</);
  // The connected accounts group links to the GitHub page.
  const connectedBlock = dashboard.slice(dashboard.indexOf(">Connected accounts</h2>"));
  assert.match(connectedBlock, /\/account\/github\//);
});

test("manage page sign-in views keep their endpoints and logic markers", () => {
  const page = read("app/(english)/account/api-keys/page.tsx");
  // Password sign-in card and its endpoint.
  assert.match(page, /onSubmit=\{passwordLogin\}/);
  assert.match(page, /"\/customer\/auth\/password"/);
  // Email-link card and its endpoint.
  assert.match(page, /onSubmit=\{requestLink\}/);
  assert.match(page, /"\/customer\/auth\/magic-link"/);
  // GitHub sign-in button, Turnstile widget, and magic-token redemption.
  assert.match(page, /githubAuthorizeUrl\(API_BASE\)/);
  assert.match(page, /Continue with GitHub/);
  assert.match(page, /<SignInTurnstile onToken=\{setTurnstileToken\} resetSignal=\{botResetSignal\} \/>/);
  assert.match(page, /magicTokenFromHash\(window\.location\.hash\)/);
  assert.match(page, /"\/customer\/auth\/verify"/);
  // MFA view handler and endpoint.
  assert.match(page, /onSubmit=\{verifyMfa\}/);
  assert.match(page, /"\/customer\/auth\/totp\/verify"/);
  // The three screens are still the top-level views, in source order.
  const loadingAt = page.indexOf('if (screen === "loading")');
  const mfaAt = page.indexOf('if (screen === "signed-out" && mfaChallenge)');
  const signedOutAt = page.indexOf('if (screen === "signed-out") {');
  assert.ok(loadingAt !== -1 && mfaAt > loadingAt && signedOutAt > mfaAt, "loading, MFA, and signed-out views keep their order");
});

test("solutions library documents each problem in the four-part shape", () => {
  const { solutions } = require("../.studio-test-dist/public-site/(english)/solutions/solutions-data.js");
  assert.equal(solutions.length, 9, "the library documents exactly the nine known problems");
  assert.equal(new Set(solutions.map((entry) => entry.slug)).size, solutions.length, "solution slugs are unique");
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "solutions"[^\\n]+classification: "english-only-technical"[^\\n]+sitemap: true/);
  const article = read("app/(english)/solutions/SolutionArticle.tsx");
  for (const heading of ["Symptom", "Cause", "Fix", "Example"]) assert.match(article, new RegExp(`>${heading}<`), `article renders the ${heading} part`);
  const index = read("app/(english)/solutions/page.tsx");
  assert.match(index, /from "\.\/solutions-data"/);
  assert.match(index, /\/solutions\/\$\{entry\.slug\}\//, "index links every entry from the shared data");
  for (const entry of solutions) {
    assert.ok(entry.title.length > 0 && entry.summary.length > 0, `${entry.slug} carries a title and summary`);
    assert.ok(entry.symptom.length > 0 && entry.cause.length > 0 && entry.fix.length > 0, `${entry.slug} states a symptom, a cause, and fix steps`);
    assert.ok(entry.exampleText || entry.exampleCode, `${entry.slug} carries an example`);
    assert.match(routes, new RegExp(`segment: "solutions/${entry.slug}"[^\\\\n]+classification: "english-only-technical"`), `${entry.slug} is registered as an english-only technical route`);
    const page = read(`app/(english)/solutions/${entry.slug}/page.tsx`);
    assert.match(page, new RegExp(`alternatesForRoute\\("solutions/${entry.slug}"\\)`), `${entry.slug} page carries its own canonical alternates`);
    assert.match(page, /SolutionArticle/, `${entry.slug} page renders through the shared article`);
    assert.match(page, new RegExp(`solutionBySlug\\("${entry.slug}"\\)`), `${entry.slug} page renders its own entry`);
  }
  // The labels-and-pools entry documents marker routing on top of the
  // three exact label sets: extra labels may ride alongside a SolveLang
  // label, and a label set with no SolveLang label at all is not picked up.
  const labelsAndPools = solutions.find((entry) => entry.slug === "labels-and-pools");
  assert.ok(labelsAndPools, "labels-and-pools entry exists");
  const labelsFix = labelsAndPools.fix.join("\n");
  assert.match(labelsFix, /can ride alongside a SolveLang label/, "labels-and-pools states extra labels may ride alongside the SolveLang label");
  assert.match(labelsFix, /no SolveLang label at all is not picked up/, "labels-and-pools states a label set with no SolveLang label is not picked up");
  // Customer-facing copy states only what a customer can see or do: no
  // internal storage, infrastructure, or implementation vocabulary.
  assert.doesNotMatch(JSON.stringify(solutions), /ledger|dynamodb|lambda|\bec2\b|instance id/i);
});

test("job protection page states only the proven guarantees", () => {
  const { solutions } = require("../.studio-test-dist/public-site/(english)/solutions/solutions-data.js");
  const entry = solutions.find((candidate) => candidate.slug === "job-protection");
  assert.ok(entry, "job-protection entry exists");
  const fix = entry.fix.join("\n");
  // The membership list: every guarantee below traces to a live, proven
  // cure in the fixes-to-product study or the reliability pack that
  // landed after it. If a guarantee is ever removed from the service,
  // it must leave this page in the same change.
  assert.match(fix, /never billed for it/, "job protection states engine-runner-only billing");
  assert.match(fix, /can never be charged twice/, "job protection states exactly-once billing");
  assert.match(fix, /10-second minimum/, "job protection states the metering floor");
  assert.match(fix, /Pools never mix/, "job protection states pool separation");
  assert.match(fix, /reconciliation pass re-reads completed jobs/, "job protection states the safety net");
  assert.match(fix, /never shut down from under a running job/, "job protection states the termination guard");
  assert.match(fix, /re-served, never stranded/, "job protection states re-provisioning");
  assert.match(fix, /availability zones and machine families/, "job protection states diversification");
  assert.match(fix, /reads the full queue and the full runner list/, "job protection states full enumeration");
  assert.match(fix, /fails closed rather than showing another customer's numbers/, "job protection states per-account isolation");
  // The example cites the audit record with its exact numbers.
  assert.match(entry.exampleText, /54 of 54/, "job protection example cites the billing audit sample");
  assert.match(entry.exampleText, /63 charges/, "job protection example cites the duplicate scan");
  assert.match(entry.exampleText, /1,033 minutes/, "job protection example cites the safety net's first pass");
  // Proof discipline: the 30 GB workspace cure is merged but its
  // instance-level proof is still outstanding, so it is NOT claimed
  // until that proof lands (the study's membership rule).
  assert.doesNotMatch(JSON.stringify(entry), /30 GB|30GB/, "job protection does not claim the unproven workspace size");
  // The services page names the bundle and points at the page.
  const services = read("app/(english)/services/page.tsx");
  assert.match(services, /SolveLang Job Protection/, "services page names Job Protection");
  assert.match(services, /href="\/solutions\/job-protection\/"/, "services page links the Job Protection page");
});

test("speed is never free: the minutes surfaces state both speed prices", () => {
  const { solutions } = require("../.studio-test-dist/public-site/(english)/solutions/solutions-data.js");
  // How minutes work states the rule in its cause: faster processing
  // costs either 2x minutes on On-demand capacity or High-Power minutes
  // bought at the High-Power prices; Spot work on Standard machines
  // bills at the plain 1x rate.
  const howMinutes = solutions.find((entry) => entry.slug === "how-minutes-work");
  assert.ok(howMinutes, "how-minutes-work entry exists");
  const howCause = howMinutes.cause.join("\n");
  assert.match(howCause, /Faster processing is never free/, "how-minutes-work states speed is never free");
  assert.match(howCause, /On-demand capacity starts a job right away, and consumes your minutes at 2×/, "how-minutes-work names the 2x quota price");
  assert.match(howCause, /High-Power pool runs a job on larger, faster premium machines/, "how-minutes-work names the premium-machine price");
  assert.match(howCause, /bought at the higher High-Power prices/, "how-minutes-work names the High-Power prices");
  assert.match(howCause, /bills at the plain 1× rate/, "how-minutes-work keeps the plain Spot rate as the baseline");
  // Labels and pools states the same rule where the pools are explained.
  const labelsAndPools = solutions.find((entry) => entry.slug === "labels-and-pools");
  assert.ok(labelsAndPools, "labels-and-pools entry exists");
  const labelsFix = labelsAndPools.fix.join("\n");
  assert.match(labelsFix, /Speed is never free/, "labels-and-pools states speed is never free");
  assert.match(labelsFix, /High-Power minutes put a job on larger, faster premium machines at the High-Power prices/, "labels-and-pools names the premium-machine price");
  assert.match(labelsFix, /On-demand capacity starts a job right away while consuming minutes at 2×/, "labels-and-pools names the 2x quota price");
  // The services page states the rule in its Runner Minutes section.
  const services = read("app/(english)/services/page.tsx");
  assert.match(services, /Faster processing is never free/, "services page states speed is never free");
  assert.match(services, /work that starts on guaranteed On-demand capacity consumes minutes at 2×/, "services page names the 2x quota price");
  assert.match(services, /draws from the separate High-Power balance, bought at the High-Power prices below/, "services page names the premium-machine price");
});

test("status summary label and link use the theme accent token, never the low-contrast hexes", () => {
  const source = read("app/(english)/status/StatusHealth.tsx");
  // On the light theme the homepage evidence card sits on bg-panel (white);
  // the previous hard-coded hexes measured 2.1:1 (#93b6df) and 1.63:1
  // (#a9cdff) against the 4.5:1 WCAG AA requirement in Lighthouse/axe.
  assert.doesNotMatch(source, /#93b6df/i);
  assert.doesNotMatch(source, /#a9cdff/i);
  assert.match(source, /tracking-widest text-accent">Current public status/);
  assert.match(source, /ml-auto text-sm font-semibold text-accent underline/);
});

test("run page counts anonymous runs and says so plainly", () => {
  const page = read("app/(english)/run/page.tsx");
  assert.match(page, /Your code never leaves your browser \u2014 the only thing we record is an anonymous count that a run happened, never your code or its content\./);
  assert.doesNotMatch(page, /Nothing is sent to a server/);
  assert.match(page, /sendRunBeacon\("start"\)/);
  assert.match(page, /sendRunBeacon\("complete"\)/);
  const beacon = read("app/run/runBeacon.ts");
  assert.match(beacon, /\/telemetry\/run/);
  assert.match(beacon, /JSON\.stringify\(\{ event \}\)/);
});

test("documentation hub documents each guide with problem-first titles and pinned facts", () => {
  const { guides } = require("../.studio-test-dist/public-site/(english)/docs/docs-data.js");
  assert.deepEqual(
    guides.map((entry) => entry.slug),
    ["mcp-server-local-setup", "remote-mcp-endpoint", "context-packs", "audit-a-repository", "runner-minutes"],
    "the hub ships exactly the guides built so far, in order",
  );
  assert.equal(new Set(guides.map((entry) => entry.slug)).size, guides.length, "guide slugs are unique");
  const routes = read("app/i18n/routes.ts");
  const routeLine = (segment) => routes.split("\n").find((line) => line.includes(`segment: "${segment}"`));
  assert.match(routeLine("docs"), /classification: "english-only-technical"/, "hub index is an english-only technical route");
  assert.match(routeLine("docs"), /sitemap: true/, "hub index is in the sitemap");
  const article = read("app/(english)/docs/DocsArticle.tsx");
  assert.match(article, /Honest limits/, "every guide renders its honest limits");
  const index = read("app/(english)/docs/page.tsx");
  assert.match(index, /from ".\/docs-data"/, "hub index renders from the shared data");
  assert.match(index, /\/docs\/\$\{entry\.slug\}\//, "index links every entry from the shared data");
  for (const entry of guides) {
    assert.ok(entry.question.length > 0, `${entry.slug} carries its problem line for the index`);
    assert.ok(entry.title.endsWith("?"), `${entry.slug} title is the problem a developer would type`);
    assert.ok(entry.sections.length >= 3, `${entry.slug} carries at least three sections`);
    assert.ok(entry.limits.length >= 3, `${entry.slug} states its honest limits`);
    assert.match(routeLine(`docs/${entry.slug}`), /classification: "english-only-technical"/, `${entry.slug} is registered as an english-only technical route`);
    assert.match(routeLine(`docs/${entry.slug}`), /sitemap: true/, `${entry.slug} is in the sitemap`);
    const page = read(`app/(english)/docs/${entry.slug}/page.tsx`);
    assert.ok(page.includes(`alternatesForRoute("docs/${entry.slug}")`), `${entry.slug} page carries its own canonical alternates`);
    assert.ok(page.includes(`guideBySlug("${entry.slug}")`), `${entry.slug} page renders its own entry`);
  }
  assert.ok(
    primaryLinks.some((link) => link.label === "Docs" && link.href === "/docs/"),
    "primary navigation Docs slot points at the hub",
  );
  const local = guides.find((entry) => entry.slug === "mcp-server-local-setup");
  const localText = JSON.stringify(local);
  assert.ok(localText.includes("npx --yes @solvelang/mcp-server@0.5.0"), "local setup guide states the published npx command");
  assert.ok(localText.includes("SOLVELANG_WORKSPACE_ROOT"), "local setup guide states the workspace root variable");
  assert.ok(localText.includes("32 read-only tools"), "local setup guide states the published tool count");
  assert.ok(localText.includes("Node.js 20 or newer"), "local setup guide states the Node requirement");
  const llms = read("public/llms.txt");
  assert.ok(llms.includes("https://www.solve-lang.com/docs/"), "llms.txt links the documentation hub");
  assert.ok(llms.includes("https://www.solve-lang.com/docs/mcp-server-local-setup/"), "llms.txt links the local setup guide");
  const remote = guides.find((entry) => entry.slug === "remote-mcp-endpoint");
  const remoteText = JSON.stringify(remote);
  assert.ok(remoteText.includes("https://mcp.solve-lang.com/mcp"), "remote guide states the endpoint URL");
  for (const tool of [
    "solvelang_analyze_n8n",
    "solvelang_generate_n8n_report",
    "solvelang_graph_find_nodes",
    "solvelang_graph_search_nodes",
    "solvelang_graph_dependencies",
    "solvelang_graph_dependents",
    "solvelang_graph_shortest_path",
    "solvelang_graph_impact",
    "solvelang_graph_explain_impact",
    "solvelang_capabilities",
  ]) {
    assert.ok(remoteText.includes(tool), `remote guide names the remote tool ${tool}`);
  }
  assert.ok(remoteText.includes("60 requests per 60 seconds"), "remote guide states the rate limit");
  assert.ok(remoteText.includes("4 MiB"), "remote guide states the request ceiling");
  assert.ok(remoteText.includes("no server-side workspace"), "remote guide states the no-workspace limit");
  assert.ok(llms.includes("https://www.solve-lang.com/docs/remote-mcp-endpoint/"), "llms.txt links the remote endpoint guide");
  const packs = guides.find((entry) => entry.slug === "context-packs");
  const packsText = JSON.stringify(packs);
  for (const tool of ["solvelang_context_plan", "solvelang_context_pack", "solvelang_context_retrieve"]) {
    assert.ok(packsText.includes(tool), `context pack guide names the tool ${tool}`);
  }
  assert.ok(packsText.includes("2 MB per-file safety cap"), "context pack guide states the per-file cap");
  assert.ok(packsText.includes("rejects stale context"), "context pack guide states the stale-retrieval refusal");
  assert.ok(llms.includes("https://www.solve-lang.com/docs/context-packs/"), "llms.txt links the context pack guide");
  assert.doesNotMatch(JSON.stringify(guides), /benchmark results|\d+% fewer tokens|\d+% token savings/i, "guides carry no benchmark claims");
  const audit = guides.find((entry) => entry.slug === "audit-a-repository");
  const auditText = JSON.stringify(audit);
  assert.ok(auditText.includes("ZIP or TAR"), "audit guide states the archive formats");
  assert.ok(auditText.includes("never executes repository code"), "audit guide states the no-execution limit");
  assert.ok(auditText.includes("stays in your browser"), "audit guide states the browser-local scan");
  assert.ok(llms.includes("https://www.solve-lang.com/docs/audit-a-repository/"), "llms.txt links the audit guide");
  const minutes = guides.find((entry) => entry.slug === "runner-minutes");
  const minutesText = JSON.stringify(minutes);
  const standardLine = "Runner minutes, Standard pool (2-vCPU-class Linux machines): 5,000 minutes for $20 · 25,000 minutes for $100 · 100,000 minutes for $400.";
  const highPowerLine = "Runner minutes, High-Power pool (16-vCPU-class Linux machines): 1,000 minutes for $80 · 2,000 minutes for $140 · 3,000 minutes for $192 · 4,000 minutes for $236 · 5,000 minutes for $275 · 6,000 minutes for $306 · 7,000 minutes for $336 · 8,000 minutes for $360 · 9,000 minutes for $382.50 · 10,000 minutes for $400.";
  assert.ok(llms.includes(standardLine), "llms.txt states the Standard shelf");
  assert.ok(minutesText.includes(standardLine), "runner minutes guide quotes the Standard shelf exactly as llms.txt states it");
  assert.ok(llms.includes(highPowerLine), "llms.txt states the High-Power shelf");
  assert.ok(minutesText.includes(highPowerLine), "runner minutes guide quotes the High-Power shelf exactly as llms.txt states it");
  assert.ok(minutesText.includes("Speed Lane Cache: a 10 GB colocated cache beside the High-Power machines, $2 per month."), "runner minutes guide quotes the cache price exactly");
  assert.ok(minutesText.includes("solvelang-runners-high-power"), "runner minutes guide names the High-Power PR label");
  assert.ok(minutesText.includes("solvelang-runners-standard"), "runner minutes guide names the Standard PR label");
  assert.ok(minutesText.includes("never on an external checkout"), "runner minutes guide states the embedded-checkout fact");
  assert.ok(minutesText.includes("expire 12 months after purchase"), "runner minutes guide states the expiry");
  assert.ok(llms.includes("https://www.solve-lang.com/docs/runner-minutes/"), "llms.txt links the runner minutes guide");
});

test("romanian legal segment has its own root layout and unchanged page content", () => {
  // The /ro/ segment lives outside the (english) route group, whose layout
  // is the English root layout, so /ro/ needs a root layout of its own;
  // Next 16.4.5 refuses to build the four statutory pages without one.
  const layoutUrl = new URL("../app/ro/layout.tsx", import.meta.url);
  assert.equal(existsSync(layoutUrl), true, "/ro/ segment must carry its own root layout");
  const layout = read("app/ro/layout.tsx");
  assert.match(layout, /<html lang="ro" dir="ltr">/);
  assert.match(layout, /<body>\{children\}<\/body>/);
  assert.match(layout, /import "\.\.\/globals\.css";/);
  assert.doesNotMatch(layout, /SiteHeader|LegalFooter|ThemeDeviceListener/, "the /ro/ root layout must not gain the English site's chrome");
  // The four statutory pages keep rendering their romanianLegal components.
  const pages = {
    "app/ro/terms/page.tsx": "RomanianTerms",
    "app/ro/refund-policy/page.tsx": "RomanianRefundPolicy",
    "app/ro/withdraw/page.tsx": "RomanianWithdraw",
    "app/ro/preflight-privacy/page.tsx": "RomanianPreflightPrivacy",
  };
  for (const [pagePath, component] of Object.entries(pages)) {
    const page = read(pagePath);
    assert.ok(page.includes(`import { ${component} } from "../../i18n/romanianLegal";`), `${pagePath} imports ${component}`);
    assert.ok(page.includes(`return <${component} />;`), `${pagePath} renders ${component}`);
  }
  // Content markers: the legal shell and the four page headings are unchanged.
  const legal = read("app/i18n/romanianLegal.tsx");
  assert.match(legal, /<main lang="ro" dir="ltr" className="min-h-screen bg-canvas px-6 py-14 text-ink sm:py-20">/);
  for (const heading of ["Termeni de utilizare SolveLang", "Politica de rambursare", "Retragerea din contract", "Confidențialitate Workflow Preflight"]) {
    assert.ok(legal.includes(heading), `romanianLegal keeps the heading: ${heading}`);
  }
});

test("premium pool is presented exactly: services shelf, FAQ, labels, checkout, account card, llms facts", () => {
  const services = read("app/(english)/services/page.tsx");
  assert.match(services, /Three pools, chosen by label/, "services pools section covers three pools");
  assert.match(services, /Premium runs on 96-vCPU-class machines/, "services names the premium machine class");
  assert.match(services, /<h4 className="text-lg font-bold">Premium minutes<\/h4>/, "services shelf has the Premium card");
  assert.match(services, /\$0\.50 per minute, 96-vCPU-class machines\./, "services shelf states the premium price and class");
  assert.match(services, /premiumPacks\.map/, "schema offers are generated from the visible Premium table");
  assert.ok(services.includes('{ minutes: "5,000", price: "$2,500" }'), "services shelf lists the 5,000-minute premium pack at $2,500");
  assert.ok(services.includes('{ minutes: "10,000", price: "$5,000" }'), "services shelf lists the 10,000-minute premium pack at $5,000");
  assert.ok(services.includes('{ minutes: "25,000", price: "$12,500" }'), "services shelf lists the 25,000-minute premium pack at $12,500");
  assert.ok(services.includes('{ minutes: "30,000", price: "$15,000" }'), "services shelf lists the 30,000-minute premium pack at $15,000");
  assert.ok(services.includes('{ minutes: "40,000", price: "$20,000" }'), "services shelf lists the 40,000-minute premium pack at $20,000");
  assert.ok(services.includes('{ minutes: "50,000", price: "$25,000" }'), "services shelf lists the 50,000-minute premium pack at $25,000");
  assert.ok(services.includes('{ minutes: "60,000", price: "$30,000" }'), "services shelf lists the 60,000-minute premium pack at $30,000");
  assert.ok(services.includes('{ minutes: "70,000", price: "$35,000" }'), "services shelf lists the 70,000-minute premium pack at $35,000");
  assert.ok(services.includes('{ minutes: "80,000", price: "$40,000" }'), "services shelf lists the 80,000-minute premium pack at $40,000");
  assert.ok(services.includes('{ minutes: "90,000", price: "$45,000" }'), "services shelf lists the 90,000-minute premium pack at $45,000");
  assert.ok(services.includes('{ minutes: "100,000", price: "$50,000" }'), "services shelf lists the 100,000-minute premium pack at $50,000");
  assert.ok(services.includes("Premium packs (96-vCPU-class machines, $0.50 per minute at every pack size): 5,000 minutes for $2,500, 10,000 minutes for $5,000, 25,000 minutes for $12,500, 30,000 minutes for $15,000, 40,000 minutes for $20,000, 50,000 minutes for $25,000, 60,000 minutes for $30,000, 70,000 minutes for $35,000, 80,000 minutes for $40,000, 90,000 minutes for $45,000, and 100,000 minutes for $50,000."), "services FAQ prices the premium packs exactly");
  assert.ok(services.includes("runs-on: [self-hosted, solvelang-runners-premium]"), "services shows the premium runs-on label");
  const checkout = read("app/account/runner-minutes-checkout/EmbeddedRunnerMinutesCheckout.tsx");
  assert.match(checkout, /Premium minutes — 96-core machines for the heaviest suites/, "checkout has the Premium pack group");
  assert.match(checkout, /RUNNER_MINUTES_PREMIUM_PACKS\.map/, "checkout renders the premium packs from the catalog");
  assert.ok(checkout.includes("solvelang-runners-premium"), "checkout names the Premium PR label");
  const home = read("app/account/home/AccountHome.tsx");
  assert.ok(home.includes("solvelang-runners-premium"), "account home names the Premium PR label");
  assert.match(home, /Premium: \{minutes\.premium\.minutes\.toLocaleString/, "account card renders the premium balance row when held");
  const llms = read("public/llms.txt");
  assert.ok(llms.includes("- Runner minutes, Premium pool (96-vCPU-class Linux machines, $0.50 per minute at every pack size): 5,000 minutes for $2,500 · 10,000 minutes for $5,000 · 25,000 minutes for $12,500 · 30,000 minutes for $15,000 · 40,000 minutes for $20,000 · 50,000 minutes for $25,000 · 60,000 minutes for $30,000 · 70,000 minutes for $35,000 · 80,000 minutes for $40,000 · 90,000 minutes for $45,000 · 100,000 minutes for $50,000."), "llms pricing facts carry the premium line exactly");
  assert.ok(llms.includes("solvelang-runners-premium runs the pull request's jobs on the Premium pool, drawing from the Premium balance"), "llms names the premium PR label");
});

test("Step 1: MCP install surfaces state the working bare npx command verbatim", () => {
  const working = "npx --yes @solvelang/mcp-server@0.5.0";
  const landing = read("app/components/homepage/LandingPage.tsx");
  assert.ok(landing.includes(`<pre><code>${working}</code></pre>`), "homepage card states the working command");
  assert.doesNotMatch(landing, /@solvelang\/mcp-server@0\.3\.0/);
  const { guides } = require("../.studio-test-dist/public-site/(english)/docs/docs-data.js");
  const local = guides.find((entry) => entry.slug === "mcp-server-local-setup");
  const localText = JSON.stringify(local);
  assert.ok(localText.includes(working), "local setup guide states the working command");
  assert.ok(localText.includes("args = [\\\"--yes\\\", \\\"@solvelang/mcp-server@0.5.0\\\"]"), "local setup guide Codex form uses the bare npx args");
  assert.ok(
    localText.includes("the pinned package command above is the supported route today"),
    "local setup guide states the supported-route sentence",
  );
  assert.doesNotMatch(localText, /npx --yes @solvelang\/mcp-server@0\.3\.0/);
  assert.doesNotMatch(localText, /the npx path above is the supported route today/);
  const setup = read("app/(english)/mcp-setup/page.tsx");
  assert.ok(
    setup.includes('args = ["--yes", "@solvelang/mcp-server@0.5.0"]'),
    "mcp setup states the working Codex args",
  );
  assert.ok(setup.includes(`solvelang -- ${working}`), "mcp setup states the working Claude registration");
  assert.ok(setup.includes("required-evidence denominator.</p>"), "mcp setup summarizer sentence is cleaned");
  assert.doesNotMatch(setup, /after #920/);
  assert.doesNotMatch(setup, /npx --yes @solvelang\/mcp-server@0\.3\.0/);
});

test("Step 1: homepage and solve-context copy carries no internal issue references", () => {
  const landing = read("app/components/homepage/LandingPage.tsx");
  assert.ok(
    landing.includes("Real provider token and performance comparisons will be published only when the independent evaluation supports them."),
    "homepage Solve Context sentence is cleaned",
  );
  assert.ok(
    landing.includes("Solve Context provider-token, latency, and quality comparisons will be published only when the independent evaluation supports them."),
    "homepage benchmark-band sentence is cleaned",
  );
  assert.ok(
    landing.includes("Studio passed six authenticated acceptance checks and a bounded production save/reload, isolation, and local-first smoke."),
    "homepage Studio sentence is kept",
  );
  assert.doesNotMatch(landing, /#898/);
  assert.doesNotMatch(landing, /acceptance-origin cleanup/);
  const statusHealth = read("app/(english)/status/StatusHealth.tsx");
  assert.ok(
    statusHealth.includes("Public status probes and component boundaries are listed on the status page"),
    "homepage status summary states the neutral line",
  );
  assert.ok(
    statusHealth.includes('not_monitored: "Current health not fully verified"'),
    "the /status/ not-monitored label is unchanged (S9)",
  );
  const solveContext = read("app/(english)/solve-context/page.tsx");
  assert.ok(solveContext.includes("<p>Independent evaluation: in progress</p>"), "solve-context status block is cleaned");
  assert.ok(
    solveContext.includes("<p>Repository status reconciled on 2026-09-15.</p>"),
    "solve-context keeps the reconciliation date without the issue reference",
  );
  assert.ok(solveContext.includes("<li>Pair-integrity rules requiring"), "solve-context pair-integrity sentence is cleaned");
  assert.doesNotMatch(solveContext, /Tracking epic/);
  assert.doesNotMatch(solveContext, /#920/);
});

test("Step 1: /services/ carries the Live/Main/Pilot status matrix verbatim", () => {
  const services = read("app/(english)/services/page.tsx");
  const start = services.indexOf('aria-labelledby="status-matrix-heading"');
  assert.ok(start > 0, "matrix section exists on /services/");
  const matrix = services.slice(start, services.indexOf("</section>", start));
  assert.ok(matrix.includes("What is live, what is published, what is pilot"), "matrix heading");
  assert.ok(matrix.includes("This table is the single reference for what each one is today"), "matrix intro");
  assert.ok(matrix.includes("Pre-1.0 — active development"), "CLI row status");
  assert.ok(matrix.includes("(build <code>565fbc1c</code>)"), "/run/ row names the pinned WASM build");
  assert.ok(matrix.includes("32 tools in the published package"), "local MCP row tool count");
  assert.ok(
    matrix.includes("npx --yes @solvelang/mcp-server@0.5.0"),
    "local MCP row carries the working install command",
  );
  assert.ok(matrix.includes("10 tools, no server-side workspace"), "hosted MCP row boundary");
  assert.ok(matrix.includes("Start with 300 free Standard minutes when you connect GitHub"), "runner minutes row trial line");
  assert.ok(matrix.includes("faster is never free"), "runner minutes row speed line");
  assert.ok(matrix.includes("Developer $49/month (1,000 credits)"), "API plans row");
  assert.ok(matrix.includes("Public pricing: Indie $19 per developer/mo"), "process solution row boundary");
  assert.ok(matrix.includes("November 22, 2026"), "matrix verification date");
  assert.doesNotMatch(matrix, /Premium/);
  assert.doesNotMatch(matrix, /44%|24\.8%|token comparison/i);
});

test("Step 1 S8: the header loading state is a neutral Account label", () => {
  const header = read("app/components/SiteHeader.tsx");
  assert.doesNotMatch(header, /Checking account status/);
  assert.ok(
    header.includes('sessionState === "loading" ? (\n                <p className="px-4 py-3 text-sm font-semibold text-chrome-muted">Account</p>'),
    "the loading branch renders the neutral Account label",
  );
});

test("Sweep batch 2: MCP pages state the published v0.5.0 facts and no stale current version", () => {
  const setupPage = read("app/(english)/mcp-setup/page.tsx");
  const contextPage = read("app/(english)/solve-context/page.tsx");
  const docsData = read("app/(english)/docs/docs-data.ts");
  assert.ok(setupPage.includes("Current verification \u2014 2026-11-30"), "setup page verification date is current");
  assert.ok(setupPage.includes("Published v0.5.0 plugin path"), "setup page plugin path is v0.5.0");
  assert.ok(setupPage.includes("the published package distributes the tagged release source, and later main changes require separate distribution."), "setup page states the distribution truth");
  assert.ok(contextPage.includes("distributed in the tagged MCP v0.5.0 package"), "solve-context states the v0.5.0 package");
  assert.ok(docsData.includes("The published 0.5.0 package distributes the tagged release source."), "docs guide states the 0.5.0 distribution");
  assert.doesNotMatch(setupPage, /v0\.3\.0 is published|Published v0\.3\.0|pinned v0\.3\.0/);
  assert.doesNotMatch(contextPage, /MCP v0\.3\.0/);
});

test("Status page: runner-minutes note carries no stale pre-deployment clause", () => {
  const statusData = read("app/(english)/status/status-data.ts");
  assert.ok(statusData.includes("Live probe: the runner-minutes service answers its public health check. The probe does not run a job or verify balances."), "runner-minutes note states the live probe truth");
  assert.doesNotMatch(statusData, /until that service is deployed/);
});


test("MCP page: Serverdex badge present with the exact href, src, and alt", () => {
  const mcpPage = read("app/(english)/mcp/page.tsx");
  assert.ok(mcpPage.includes('href="https://serverdex.io/server/io-github-saiidz-solvelang?utm_source=badge"'), "mcp page links to the Serverdex listing with the badge source parameter");
  assert.ok(mcpPage.includes('src="https://serverdex.io/brand/badge.svg"'), "mcp page carries the Serverdex badge image");
  assert.ok(mcpPage.includes('alt="SolveLang — listed on Serverdex"'), "mcp page badge carries the Serverdex alt text");
  assert.ok(mcpPage.includes('width="123"'), "mcp page badge carries the specified width");
  assert.ok(mcpPage.includes('height="40"'), "mcp page badge carries the specified height");
});

test("the 404 page is the branded route receipt with verified exits", () => {
  const notFound = read("app/not-found.tsx");
  assert.match(notFound, /Route check/);
  assert.match(notFound, /This page doesn&rsquo;t exist\./);
  assert.match(notFound, /Route receipt/);
  assert.match(notFound, /HTTP 404/);
  // The receipt grades the dead route honestly: two failed rows, one verified.
  assert.equal((notFound.match(/status: "failed"/g) || []).length, 2);
  assert.equal((notFound.match(/status: "verified"/g) || []).length, 1);
  // The frozen brand assets, never the logo as text.
  assert.match(notFound, /\/solvelang-mark\.svg/);
  assert.match(notFound, /\/solvelang-logo\.svg/);
  // Every exit is a real route on the site.
  for (const href of ["/security-scan/", "/ci-bill-check/", "/status/", "/docs/"]) {
    assert.ok(notFound.includes(`href: "${href}"`) || notFound.includes(`href="${href}"`), `404 page links ${href}`);
  }
  assert.match(notFound, /href="\/"/);
  // Claims discipline: no percentages, no benchmark figures on an error page.
  assert.doesNotMatch(notFound, /\d+%/);
  // Operator identity comes from the legal record, never retyped.
  assert.match(notFound, /legal-content\.json/);
  assert.match(notFound, /legalContent\.operator/);
});

test("homepage chooser carries the free tools and verification cards", () => {
  const landing = read("app/components/homepage/LandingPage.tsx");
  const chooser = landing.slice(landing.indexOf('id="quickstart"'), landing.indexOf("styles.finalSection"));
  /* sixth card: the free tools, one line each with its page link */
  assert.ok(chooser.includes("<span>06 / FREE TOOLS — NO SIGNUP</span>"), "sixth card title line");
  assert.ok(chooser.includes("<h3>Free tools for any public repo</h3>"), "sixth card heading");
  assert.ok(chooser.includes("Three checks that run on any public repository today — no account, no install:"), "sixth card lead");
  assert.ok(chooser.includes('href="/security-scan/"'), "sixth card links the security scan");
  assert.ok(chooser.includes("Repo Security Scan"), "sixth card names the security scan");
  assert.ok(chooser.includes('href="/ci-bill-check/"'), "sixth card links the CI bill check");
  assert.ok(chooser.includes("CI Bill Check"), "sixth card names the CI bill check");
  assert.ok(chooser.includes("Change Impact Receipts"), "sixth card names the receipts");
  /* seventh card: Verification with the honest status wording only */
  assert.ok(chooser.includes("<span>07 / VERIFICATION — LIVE, FREE FOR PUBLIC REPOS</span>"), "seventh card title line");
  assert.ok(chooser.includes("<h3>SolveLang Verification</h3>"), "seventh card heading");
  assert.ok(chooser.includes("Proven end-to-end on our own repositories: a deliberately defective pull request was caught in enforce mode, and clean pull requests passed. Now live for any repository — free for public repositories, no card, report-only by default."), "seventh card honest status wording");
  assert.ok(chooser.includes("every run written to an audit log"), "seventh card audit line");
  assert.ok(chooser.includes('href="/verification/proof/"'), "seventh card links the public proof");
  assert.ok(!chooser.includes('href="/install"'), "no card links a site-relative install path");
});

test("services page publishes the free tools, verification, team context and digest entries", () => {
  const page = read("app/(english)/services/page.tsx");
  /* free tools section */
  assert.ok(page.includes('id="free-tools-heading"'), "free tools section exists");
  assert.ok(page.includes("Three checks that run on any public repository today — no signup, no install."), "free tools lead line");
  assert.ok(page.includes('href="/security-scan/"'), "free tools link the security scan");
  assert.ok(page.includes('href="/ci-bill-check/"'), "free tools link the CI bill check");
  assert.ok(page.includes('href="/change-impact-receipt/"'), "free tools link the receipts page");
  /* verification section: live wording, published private-repo prices, install + proof + backtest links */
  assert.ok(page.includes('id="verification-heading"'), "verification section exists");
  assert.ok(page.includes("Live — free for public repositories"), "verification status chip");
  assert.ok(page.includes("live. Install the app on any repository today — free for public repositories, no card required, report-only by default."), "verification honest status wording");
  assert.ok(page.includes("13 real pull requests graded with the unverified share published"), "verification status names the public proof");
  assert.ok(page.includes("Private repositories: Pilot $900 (up to 200 PR checks)"), "verification status publishes the private-repo prices");
  const vsection = page.slice(page.indexOf('id="verification-heading"'), page.indexOf('id="status-matrix-heading"'));
  assert.ok(vsection.includes("Pilot $900 (up to 200 PR checks), then Starter $100/mo"), "verification section carries the published prices");
  assert.ok(vsection.includes('href="https://verify.solve-lang.com/install"'), "verification section links the install URL");
  assert.ok(vsection.includes('href="/verification/proof/"'), "verification section links the proof page");
  assert.ok(vsection.includes('href="/verification/backtest/"'), "verification section links the backtest page");
  assert.ok(vsection.includes('href="/change-impact-receipt/"'), "verification section links the receipts explainer");
  /* status table rows, all verified November 26, 2026 */
  assert.ok(page.includes("Free tools (Repo Security Scan, CI Bill Check, Change Impact Receipts)"), "table lists the free tools");
  assert.ok(page.includes("Team Context Index"), "table lists Team Context Index");
  assert.ok(page.includes("$8 per seat per month — billing counts active members only, and the owner counts as a seat."), "team context price rule");
  assert.ok(page.includes("Weekly CI Health Digest"), "table lists the CI digest");
  assert.ok(page.includes("published Mondays 06:00 EST"), "digest schedule");
  assert.ok(page.includes("SolveLang Verification</td>"), "table lists Verification");
  assert.ok(page.includes("November 26, 2026"), "new rows carry the November 26, 2026 verified date");
  assert.ok(page.includes("November 28, 2026"), "the verification row carries the November 28, 2026 verified date");
});

test("verification pilot page: fixed terms, Payment Element embedded contract, and success gate", () => {
  // The fixed owner-approved pilot terms (Nov 29, 2026).
  assert.equal(PILOT_TERMS.totalDollars, 900);
  assert.equal(PILOT_TERMS.depositDollars, 450);
  assert.equal(PILOT_TERMS.balanceDollars, 450);
  assert.equal(PILOT_TERMS.depositDollars + PILOT_TERMS.balanceDollars, PILOT_TERMS.totalDollars);
  assert.equal(PILOT_TERMS.durationDays, 14);
  assert.equal(PILOT_TERMS.maxPrChecks, 200);
  assert.equal(PILOT_TERMS.creditWindowDaysAfterPilotEnd, 14);
  assert.deepEqual(PILOT_POST_PILOT_PLANS.map((plan) => [plan.name, plan.monthlyDollars]), [["Starter", 100], ["Team", 200], ["Scale", 400]]);
  assert.equal(PILOT_CHECKOUT_PATH, "/customer/verification-pilot/checkout");

  // Request building: no email anywhere (identity comes from the
  // session), repo optional and normalized, turnstile passed only
  // when present, requestId always carried.
  assert.deepEqual(buildPilotCheckoutRequest({ repo: "", requestId: "checkout_x" }), { requestId: "checkout_x" });
  assert.deepEqual(buildPilotCheckoutRequest({ repo: "https://github.com/acme/widgets/", turnstileToken: "tok", requestId: "checkout_x" }), { repo: "acme/widgets", turnstileToken: "tok", requestId: "checkout_x" });
  assert.equal(buildPilotCheckoutRequest({ repo: "no-slash", requestId: "checkout_x" }), null);
  assert.equal(normalizePilotRepo("acme/widgets.git"), "acme/widgets");
  assert.equal(normalizePilotRepo("  "), undefined);

  // The success claim exists only on the payment return URL with a
  // payment_intent id (the legacy Checkout Session shape used
  // session_id and is still accepted).
  assert.equal(isPilotCheckoutSuccess("?checkout=success&payment_intent=pi_123"), true);
  assert.equal(isPilotCheckoutSuccess("?checkout=success&session_id=cs_test_123"), true);
  assert.equal(isPilotCheckoutSuccess("?checkout=success"), false);
  assert.equal(isPilotCheckoutSuccess("?session_id=cs_test_123"), false);
  assert.equal(isPilotCheckoutSuccess(""), false);

  // Route + sitemap registration, proof-page link, and page copy.
  const routes = read("app/i18n/routes.ts");
  assert.ok(routes.includes('segment: "verification/pilot"'), "pilot route registered for the sitemap");
  const proof = read("app/verification/proof/ProofApp.tsx");
  assert.ok(proof.includes('href="/verification/pilot/"'), "proof page links the pilot page");
  const page = read("app/(english)/verification/pilot/page.tsx");
  assert.ok(page.includes("https://www.solve-lang.com/verification/pilot/"), "pilot canonical URL");
  assert.ok(page.includes("credited against subscription fees"), "pilot page states the subscription credit");
  assert.ok(page.includes("Written summaries on day 7 and day 14"), "pilot page states the summaries");
  assert.ok(page.includes("verified report-only, up to"), "pilot page states report-only scope");
  assert.ok(page.includes("combinedTotals()") && page.includes("liveTotals()"), "proof numbers come from the recorded demo-data, not new copy");

  // The checkout component follows the fixed backend contract: the
  // Payment Element pattern behind the customer session gate.
  const checkout = read("app/verification/pilot/PilotCheckout.tsx");
  assert.ok(checkout.includes("stripe.elements("), "Payment Element created from the returned clientSecret");
  assert.ok(checkout.includes('elements.create("payment"'), "payment element mount");
  assert.ok(checkout.includes("confirmPayment"), "payment confirmed in place");
  assert.ok(checkout.includes("clientSecret: result.clientSecret"), "elements use the returned clientSecret");
  assert.ok(checkout.includes('"/customer/account"'), "session gate loads the signed-in account");
  assert.ok(checkout.includes('"/account/"'), "signed-out panel links the account sign-in");
  assert.ok(checkout.includes("Sign in to start the pilot"), "signed-out panel sign-in label");
  assert.ok(checkout.includes("persistApiCheckoutRequestId"), "checkout request id persisted for idempotent retries");
  assert.ok(checkout.includes("csrfToken: account.csrfToken"), "checkout POST carries the session CSRF token");
  assert.ok(checkout.includes("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"), "publishable key from the public env");
  assert.ok(checkout.includes("normalizeApiBase(process.env.NEXT_PUBLIC_API_ACCESS_BASE_URL)"), "API base via normalizeApiBase");
  assert.ok(checkout.includes("turnstileToken"), "turnstile token is obtained and passed");
  assert.ok(checkout.includes("Continue to payment — pay $450 deposit"), "deposit presentation preserved");
  assert.ok(checkout.includes("Start the pilot — $450 deposit today"), "deposit header preserved");
  assert.ok(checkout.includes("https://verify.solve-lang.com/install"), "success panel links the existing install path");
  assert.ok(checkout.includes("within one business day"), "success panel states the kickoff email timing");
  assert.ok(checkout.includes("isPilotCheckoutSuccess(window.location.search)"), "no success claim without the return parameters");
  assert.doesNotMatch(checkout, /createEmbeddedCheckoutPage/, "no embedded Checkout Session mount remains");
  assert.doesNotMatch(checkout, /checkout\.stripe\.com/, "no hosted Checkout redirect remains");

  // Standing claims rule: no benchmark percentage figures anywhere on the pilot surface.
  for (const source of [page, checkout]) {
    assert.ok(!source.includes("44%"), "no 44% benchmark figure");
    assert.ok(!source.includes("25%"), "no 25% benchmark figure");
  }
});


test("repo fix audit page: fixed terms, scope-honest copy, Payment Element embedded contract, and success gate", () => {
  // The fixed owner-approved audit terms (Nov 30, 2026).
  assert.equal(AUDIT_TERMS.priceDollars, 399);
  assert.equal(AUDIT_TERMS.name, "SolveLang Repo Fix Audit");
  assert.deepEqual([...AUDIT_FIX_CLASSES], ["License headers", "Import organization", "Lint formatting", "Error-message wording"]);
  assert.deepEqual([...AUDIT_FINDINGS_ONLY], ["Security review", "Dependency and secret scanning", "Code review"]);
  assert.equal(AUDIT_CHECKOUT_PATH, "/customer/repo-fix-audit/checkout");

  // Request building: the repository is the deliverable, so it is
  // required and normalized; no email anywhere (identity comes
  // from the session); turnstile passed only when present;
  // requestId always carried.
  assert.deepEqual(buildAuditCheckoutRequest({ repo: "https://github.com/acme/widgets/", turnstileToken: "tok", requestId: "checkout_x" }), { repo: "acme/widgets", turnstileToken: "tok", requestId: "checkout_x" });
  assert.deepEqual(buildAuditCheckoutRequest({ repo: "acme/widgets", requestId: "checkout_x" }), { repo: "acme/widgets", requestId: "checkout_x" });
  assert.equal(buildAuditCheckoutRequest({ repo: "", requestId: "checkout_x" }), null);
  assert.equal(buildAuditCheckoutRequest({ repo: "no-slash", requestId: "checkout_x" }), null);
  assert.equal(normalizeAuditRepo("acme/widgets.git"), "acme/widgets");
  assert.equal(normalizeAuditRepo("  "), undefined);

  // The success claim exists only on the payment return URL with a
  // payment_intent id; this product never had a Checkout Session
  // shape, so a session_id parameter proves nothing here.
  assert.equal(isAuditCheckoutSuccess("?checkout=success&payment_intent=pi_123"), true);
  assert.equal(isAuditCheckoutSuccess("?checkout=success"), false);
  assert.equal(isAuditCheckoutSuccess("?checkout=success&session_id=cs_test_123"), false);
  assert.equal(isAuditCheckoutSuccess(""), false);

  // Route + sitemap registration and page copy.
  const routes = read("app/i18n/routes.ts");
  assert.ok(routes.includes('segment: "repo-fix-audit"'), "audit route registered for the sitemap");
  const page = read("app/(english)/repo-fix-audit/page.tsx");
  assert.ok(page.includes("https://www.solve-lang.com/repo-fix-audit/"), "audit canonical URL");
  assert.ok(page.includes("What the audit does — and does not do"), "page states the scope section");
  assert.ok(page.includes("never auto-fixed"), "page states findings-only honesty");
  assert.ok(page.includes("AUDIT_FIX_CLASSES") && page.includes("AUDIT_FINDINGS_ONLY"), "scope lists render from the constants");

  // The checkout component follows the fixed backend contract: the
  // Payment Element pattern behind the customer session gate.
  const checkout = read("app/repo-fix-audit/AuditCheckout.tsx");
  assert.ok(checkout.includes("stripe.elements("), "Payment Element created from the returned clientSecret");
  assert.ok(checkout.includes('elements.create("payment"'), "payment element mount");
  assert.ok(checkout.includes("confirmPayment"), "payment confirmed in place");
  assert.ok(checkout.includes("clientSecret: result.clientSecret"), "elements use the returned clientSecret");
  assert.ok(checkout.includes('"/customer/account"'), "session gate loads the signed-in account");
  assert.ok(checkout.includes('"/account/"'), "signed-out panel links the account sign-in");
  assert.ok(checkout.includes("Sign in to buy the audit"), "signed-out panel sign-in label");
  assert.ok(checkout.includes("persistApiCheckoutRequestId"), "checkout request id persisted for idempotent retries");
  assert.ok(checkout.includes("csrfToken: account.csrfToken"), "checkout POST carries the session CSRF token");
  assert.ok(checkout.includes("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"), "publishable key from the public env");
  assert.ok(checkout.includes("normalizeApiBase(process.env.NEXT_PUBLIC_API_ACCESS_BASE_URL)"), "API base via normalizeApiBase");
  assert.ok(checkout.includes("turnstileToken"), "turnstile token is obtained and passed");
  assert.ok(checkout.includes("Continue to payment — pay $399"), "full-price presentation preserved");
  assert.ok(checkout.includes("Buy the audit — $399 today"), "full-price header preserved");
  assert.ok(checkout.includes("within one business day"), "success panel states the kickoff email timing");
  assert.ok(checkout.includes("isAuditCheckoutSuccess(window.location.search)"), "no success claim without the return parameters");
  assert.ok(checkout.includes("reported, never auto-fixed"), "checkout restates the findings-only scope");
  assert.doesNotMatch(checkout, /createEmbeddedCheckoutPage/, "no embedded Checkout Session mount");
  assert.doesNotMatch(checkout, /checkout\.stripe\.com/, "no hosted Checkout redirect");

  // Standing claims rule: no benchmark percentage figures anywhere
  // on the audit surface.
  for (const source of [page, checkout]) {
    assert.ok(!source.includes("44%"), "no 44% benchmark figure");
    assert.ok(!source.includes("25%"), "no 25% benchmark figure");
  }
});

test("verification proof dataset: the published numbers are the recorded numbers", () => {
  const live = liveTotals();
  assert.equal(LIVE_RUNS.length, 8);
  assert.equal(live.verified, 44);
  assert.equal(live.failed, 11);
  assert.equal(live.unverified, 9);
  assert.equal(live.gradedItems, 64);
  assert.equal(live.defectiveCaught, 3);
  assert.equal(live.defectiveTotal, 3);
  assert.equal(live.cleanFalseBlocks, 0);
  assert.equal(live.cleanTotal, 5);
  assert.equal(live.falseVerifiedLabels, 0);
  assert.ok(LIVE_RUNS.every((run) => run.auditWritten), "every live run wrote its audit record");
  assert.ok(LIVE_RUNS.every((run) => Number.isSafeInteger(run.checkRunId) && run.checkRunId > 0), "every live run names its check run");
  const receipts = receiptTotals();
  assert.equal(RECEIPT_AUDITS.length, 5);
  assert.equal(receipts.catches, 28);
  assert.equal(receipts.toolFalsePositives, 5);
  assert.equal(receipts.unverified, 14);
  assert.equal(receipts.gradedItems, 53);
  assert.equal(receipts.falseVerifiedLabels, 0);
  const combined = combinedTotals();
  assert.equal(combined.prs, 13);
  assert.equal(combined.gradedItems, 117);
  assert.equal(combined.unverified, 23);
  assert.equal(combined.falseVerifiedLabels, 0);
  assert.ok(Math.abs(combined.unverifiedShare - 23 / 117) < 1e-12, "combined unverified share is 23 of 117");
  const routes = read("app/i18n/routes.ts");
  for (const segment of ["verification/proof", "verification/methodology", "verification/backtest"]) {
    assert.ok(routes.includes(`segment: "${segment}"`), `route registered: ${segment}`);
  }
  const proofPage = read("app/(english)/verification/proof/page.tsx");
  assert.ok(proofPage.includes("Graded in the open, unverified share and all."), "proof page headline");
  const methodology = read("app/verification/methodology/MethodologyApp.tsx");
  assert.ok(methodology.includes("Missing evidence is never guessed into a verdict."), "methodology states the unverified rule");
  assert.ok(methodology.includes("missing evidence is not evidence"), "methodology states the backtest evidence rule");
  assert.ok(methodology.includes("are excluded"), "methodology states the proof-set exclusions");
});

test("MCP server card is published under .well-known in both standard locations", () => {
  const cardPaths = ["public/.well-known/mcp.json", "public/.well-known/mcp/server-card.json"];
  const cards = cardPaths.map((path) => JSON.parse(read(path)));
  assert.deepEqual(cards[1], cards[0]);
  const card = cards[0];
  assert.equal(card.serverInfo.name, "solvelang");
  assert.equal(card.serverInfo.version, "0.5.0");
  assert.equal(card.protocolVersion, "2025-06-18");
  assert.equal(card.transport.type, "streamable-http");
  assert.equal(card.transport.endpoint, "https://mcp.solve-lang.com/mcp");
  assert.equal(card.capabilities.tools.listChanged, true);
  assert.equal(card.authentication.type, "none");
  assert.equal(card.authentication.required, false);
});

test("commercial batch: proof hero, homepage verification CTA (public-site)", () => {
  const proofPage = read("app/(english)/verification/proof/page.tsx");
  assert.ok(proofPage.includes("Don’t merge AI-generated code on trust."), "proof page H1 carries the trust headline");
  assert.ok(proofPage.includes("Graded in the open, unverified share and all."), "proof page standfirst keeps the graded-in-the-open line");
  assert.ok(proofPage.includes('href="https://verify.solve-lang.com/install"'), "proof page CTA links the install");
  assert.ok(proofPage.includes("Verify your repository free"), "proof page CTA label");
  assert.ok(proofPage.includes('href="/ai-code-verification/"'), "proof page links the AI code verification page");
  assert.ok(!proofPage.includes('href="/vs/'), "proof page links no competitor comparison page");
  const landing = read("app/components/homepage/LandingPage.tsx");
  assert.ok(landing.includes('href="https://verify.solve-lang.com/install"'), "homepage card 07 links the install with the absolute URL");
  assert.ok(landing.includes("Verify your repository free"), "homepage card 07 audit CTA label");
  assert.ok(!landing.includes('href="/install"'), "no site-relative install path anywhere on the homepage");
});

test("PR Clear preview: page, route, chooser card, catalog row — and no price, no checkout", () => {
  // Route + sitemap registration, the same registry pattern as the audit page.
  const routes = read("app/i18n/routes.ts");
  assert.ok(routes.includes('segment: "pr-clear"'), "pr-clear route registered for the sitemap");

  // The page exists, carries its canonical, and states the discipline.
  const page = read("app/(english)/pr-clear/page.tsx");
  assert.ok(page.includes("https://www.solve-lang.com/pr-clear/"), "pr-clear canonical URL");
  assert.ok(page.includes("SolveLang PR Clear — preview"), "pr-clear eyebrow");
  assert.ok(page.includes("Your PR queue, cleared — reviewed by Muse, merged only on proof."), "pr-clear headline");
  assert.ok(page.includes("Every pull request is read in full"), "pr-clear read discipline");
  assert.ok(page.includes("merges only on recorded proof"), "pr-clear merge rule");
  assert.ok(page.includes("never merges without the full battery, finished green"), "pr-clear fence rule");
  assert.ok(page.includes("PR Clear is not a zero-CI service"), "pr-clear is not sold as zero-CI");
  assert.ok(page.includes("PR Clear does not run on customer repositories today"), "pr-clear states the not-proven boundary");
  assert.ok(page.includes("Preview — spec'd offering. No public price."), "pr-clear status line");

  // Preview discipline: no price figure anywhere on the page, and no
  // checkout surface — no checkout path, component, or CTA. (The status
  // line's own words "No checkout." are the prepared copy, not a surface.)
  assert.doesNotMatch(page, /\$\s?\d/, "pr-clear page carries no price string");
  assert.doesNotMatch(page, /\/checkout|Checkout/, "pr-clear page carries no checkout reference");

  // Chooser card 09 links the preview.
  const landing = read("app/components/homepage/LandingPage.tsx");
  assert.ok(landing.includes("<span>09 / PR CLEAR — PREVIEW</span>"), "ninth chooser card is the PR Clear preview");
  assert.ok(landing.includes("<h3>Your PR queue, cleared</h3>"), "ninth card heading");
  assert.ok(landing.includes('href="/pr-clear/"'), "ninth card links to the pr-clear page");
  assert.ok(landing.includes("See the PR Clear preview"), "ninth card link label");

  // The services catalog row is present with its preview status.
  const services = read("app/(english)/services/page.tsx");
  assert.ok(services.includes("SolveLang PR Clear — Read, Fix, Merge"), "services catalog names PR Clear");
  assert.ok(services.includes("Preview — spec&apos;d offering"), "services catalog states the preview status");
  assert.ok(services.includes("There is no public price and no booking yet."), "services catalog states the boundary");

  // llms.txt lists the preview under canonical resources and Planned —
  // never under Working today.
  const llms = read("public/llms.txt");
  assert.ok(llms.includes("- [PR Clear — Read, Fix, Merge (preview)](https://www.solve-lang.com/pr-clear/)"), "llms canonical resources list the pr-clear preview");
  const planned = llms.split("## Planned")[1].split("## ")[0];
  assert.ok(planned.includes("PR Clear"), "llms Planned section names PR Clear");
  const workingToday = llms.split("## Working today")[1].split("## ")[0];
  assert.ok(!workingToday.includes("PR Clear"), "llms does not claim PR Clear under Working today");
});

test("blog: index, post template, RSS feed, and sitemap registration", () => {
  const routes = read("app/i18n/routes.ts");
  assert.match(routes, /segment: "blog"[^\n]+sitemap: true/, "blog route registered for the sitemap");

  const posts = read("app/blog/posts.ts");
  for (const slug of [
    "why-tests-pass-locally-but-fail-in-ci",
    "what-is-a-flaky-test",
    "github-actions-cost-per-minute",
    "hosted-vs-self-hosted-runners",
    "add-mcp-server-to-claude-code",
    "how-to-review-ai-generated-code",
  ]) {
    assert.ok(posts.includes(`slug: "${slug}"`), `post ${slug} is in the typed blog data`);
  }

  const index = read("app/(english)/blog/page.tsx");
  assert.ok(index.includes("blogPosts"), "blog index renders from the typed post data");
  assert.ok(index.includes("https://www.solve-lang.com/blog/"), "blog index carries its canonical URL");
  assert.ok(index.includes("/blog/feed.xml"), "blog index links the RSS feed");

  const template = read("app/(english)/blog/[slug]/page.tsx");
  assert.ok(template.includes("generateStaticParams"), "post pages are statically generated");
  assert.ok(template.includes("BlogPosting"), "post pages emit Article (BlogPosting) schema");
  assert.ok(template.includes("FAQPage"), "post pages emit FAQ schema");

  for (const slug of [
    "why-tests-pass-locally-but-fail-in-ci",
    "what-is-a-flaky-test",
    "github-actions-cost-per-minute",
    "hosted-vs-self-hosted-runners",
    "add-mcp-server-to-claude-code",
    "how-to-review-ai-generated-code",
  ]) {
    assert.match(routes, new RegExp(`segment: "blog/${slug}"[^\\n]+sitemap: true`), `post ${slug} is registered for the sitemap`);
  }

  const nav = read("app/components/site-navigation.ts");
  assert.ok(nav.includes("label: \"Blog\", href: \"/blog/\""), "primary navigation links the blog");

  const feed = read("app/(english)/blog/feed.xml/route.ts");
  assert.ok(feed.includes("application/rss+xml"), "RSS feed route serves the RSS content type");
});
