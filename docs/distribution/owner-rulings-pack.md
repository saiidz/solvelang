# Owner Rulings Pack — December 27, 2026 (BUILD ALL)

> **STATUS: RULED AND EXECUTED 2026-12-27** (owner reply: "Approve submissions,
> keep Premium quiet, keep password (recommended)"). Outcomes are recorded in
> the section immediately below; the original decision text follows as the
> record of what was ruled on. The only item not completed is the npm publish
> in §4, which needs an authenticated npm session this PC does not hold.

## Outcomes (2026-12-27)

- **Batch A — APPROVED, executed.** Five upstream PRs opened with pack copy:
  `neysofu/awesome-github-actions-runners#73` (after Cirrus Runners + TOC line),
  `ligurio/awesome-ci#215` (alphabetical under S, after Sider),
  `sdras/awesome-actions#1181` (end of External Services — that section is not
  alphabetically ordered upstream, so the entry was appended rather than sorted),
  `punkpeye/awesome-mcp-servers#25170` (end of Developer Tools — likewise not
  alphabetical upstream; fork synced first),
  `punkpeye/awesome-remote-mcp-servers#10475` (alphabetical, after Software
  Sausage; fork synced first). Merge decisions rest with each list maintainer.
- **Batch B — SUPERSEDED, submission impossible.** Smithery ended self-serve
  submissions on 2026-10-31 (accounts, API keys, and CLI shut down; the directory
  continues curated under Arcade with no submission process). Verified 2026-12-27:
  `https://smithery.ai/new` returns HTTP 404. No submission was attempted.
  SolveLang remains listed via the Official MCP Registry route instead.
- **Batch C — NOT executed (no identity provisioned).** Still needs the token
  decision in §1 Batch C below; nothing was fabricated meanwhile.
- **Premium — RULED: keep quiet** (option a). No surfacing change made; Premium
  stays on pricing/llms/capabilities/checkout only.
- **Password — RULED: keep co-equal lane** (option a). No auth change made.
- **npm publish — PENDING owner auth** (§4): `npm whoami` returns 401 on this PC;
  registry still serves 0.1.0.

## 1. Sales proof batches — approval

### Batch A — Awesome-list PRs (5 packs ready)

- **Facts (verified 2026-12-27):** all five targets (`neysofu/awesome-github-actions-runners`,
  `ligurio/awesome-ci`, `sdras/awesome-actions`, `punkpeye/awesome-mcp-servers`,
  `punkpeye/awesome-remote-mcp-servers`) return 0 `solvelang` hits in GitHub code
  search. Copy, placement, and fork commands are pack-ready in
  [`awesome-lists-pack.md`](awesome-lists-pack.md); forks already exist for 3 of 5.
- **On approval:** sync forks, then open the five upstream PRs with the pack copy
  verbatim, in the pack's priority order (runners list first).
- **Risk:** maintainer rejection or copy edits — normal awesome-list etiquette;
  zero code risk. **Recommendation: approve.**

### Batch B — Smithery submission

- **Facts (verified 2026-12-27):** not listed (canonical slug URL returns HTTP 404;
  no directory hit). Listing fields are copy-ready in
  [`mcp-registries-pack.md`](mcp-registries-pack.md) §2.
- **On approval:** submit with **Transport A (hosted Streamable HTTP,
  `https://mcp.solve-lang.com/mcp`)** as the primary listing — instant try with no
  install, matching the Official Registry remote. Transport B (local npm stdio)
  becomes the secondary option.
- **Risk:** low; a directory listing under the `saiidz` account.
  **Recommendation: approve Transport A.**

### Batch C — Real proof runs (verification backtests / Repo Fix Audit assets)

- **Facts:** proof assets must come from real runs (standing rule; see the
  2026-12-08 blocker note for the AppSumo asset pack). The recipes engine fails
  closed without a GitHub identity: this PC holds no `RECIPES_GITHUB_TOKEN*`,
  `RECIPES_MGOV_ADMIN_TOKEN`, or GitHub App credentials, so no run has been
  started and nothing has been fabricated.
- **On approval:** provision **one** identity — recommended: a fine-grained PAT
  (read on `saiidz/solvelang` for the check leg; add `pull_requests:write` +
  `contents:write` only if fix PRs are wanted) at `RECIPES_GITHUB_TOKEN_FILE`.
  Then name the first target repositories (3–5) and a daily volume cap for
  backtest/proof runs. The same token unblocks the AppSumo asset pack
  (audit → one fix PR → captured → closed unmerged).
- **Risk:** token blast radius is the owner's to size; runs are read-only unless
  fix mode is explicitly enabled per batch. **Recommendation: approve the PAT
  option and name first targets.**

## 2. Premium pool ruling

- **Facts (verified in code, 2026-12-27):** Premium (96-vCPU class, $0.50/min flat)
  *is* self-serve purchasable in the embedded checkout today — packs from
  5,000 minutes / $2,500, all rungs anchored in
  `site/app/account/core/runner-minutes-checkout.ts`. It is listed on pricing,
  `llms.txt`, and `capabilities.json`, and deliberately absent from the homepage
  wedge flow (the Dec 27 homepage routes all first-touch traffic to the Standard
  $20 pack + 300 free minutes).
- **Options:**
  - **(a) Keep quiet — pricing/checkout/llms only. [Recommended]** until the
    first paid Standard packs land; keeps one sharp offer. Premium buyers
    self-select from the pricing page, as they do today.
  - **(b) Surface as the enterprise tier** on the pricing hero. Costs the wedge
    its single-price clarity for a $2,500 entry product.
  - **(c) Sales-assisted only** — remove self-serve Premium packs from checkout
    (catalog change + tests). Only if $2,500 self-serve checkouts are unwanted.

## 3. Password sign-in ruling

- **Facts (verified in code, 2026-12-27):** the signed-out account screen offers
  two co-equal lanes (`site/app/account/home/AccountHome.tsx`): email/username +
  password ("Normal password sign-ins do not send email") and a secure email-link
  lane for first sign-in/recovery (2FA recovery still requires the authenticator
  or a backup code). The admin console separately requires password + TOTP.
- **Options:**
  - **(a) Keep the co-equal password lane. [Recommended]** Lowest friction on
    the path to the first paid pack (checkout asks for sign-in first); the
    no-email posture is a deliberate anti-phishing stance, already published.
  - **(b) Email-link only** (deprecate standalone password). Simpler auth
    surface, but every sign-in then depends on inbox delivery.
  - **(c) GitHub-first prominence.** Leverages the runner-minute audience, but
    needs dev work and adds friction for buyers who do not sign in with GitHub.

## 4. npm publish (one command, already prepared)

- `solvelang-ci-check` 0.1.1 is prepared in PR #2030 (tests 10/10, pack dry-run
  clean). This PC has no npm auth (`npm whoami` → 401), so publishing was not
  attempted. After merge: `cd packages/ci-check && npm publish --access public`,
  then flip the site docs that say v0.1.0 live.
