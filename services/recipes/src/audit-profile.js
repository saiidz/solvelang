// Default audit profile — B3 (Repo Fix Audit, config-free runs).
//
// The engine's input contract reads .github/solvelang-recipes.json
// from the target repo at the base SHA, and a repo without that file
// gets safe defaults: every recipe off, every run skipped. That is
// the right default for a repo that never asked for recipes — and it
// makes a Repo Fix Audit on a stranger's repo return silence for
// money: the dry run on octocat/Hello-World (Nov 30, 2026) skipped
// all 8 recipes for exactly this reason.
//
// The audit profile is the operator-side answer. When a dispatch is
// explicitly marked profile:"audit" AND the repo has NO config file
// at the base SHA, the runner substitutes this built-in profile:
// every catalog recipe enabled, every recipe in CHECK mode, no
// repo-specific options. The run record and receipt carry
// AUDIT_PROFILE_NOTE so the substitution is never silent.
//
// Discipline:
//   - A repo WITH a config file is governed by that file, byte for
//     byte — the profile only fills an absence, it never overrides.
//   - An INVALID config file still yields safe defaults (all off):
//     the profile never rescues a broken file into enabling recipes
//     the repo's own file failed to express.
//   - Check mode only. A fix run under the audit profile still
//     requires the operator to pass explicit per-dispatch options
//     (mode:"fix" plus the recipe's own options) — the profile itself
//     can never open a PR.
//   - Config-driven recipes stay honest: with no repo options,
//     license-headers and error-message-refactors grade themselves
//     unverified ("nothing configured to check against") instead of
//     inventing a header or wording.

import { defaultRegistry } from "./registry.js";

export const AUDIT_PROFILE_NOTE =
  "Note: no `.github/solvelang-recipes.json` exists in this repo at the base SHA — the SolveLang default audit profile was applied (every recipe enabled, check mode, no repo-specific options). Add the config file to tune recipes to this repo; until then, config-driven recipes report themselves unverified rather than inventing settings.";

// The profile as a parsed-config-shaped object (the same shape
// parseRecipesConfig returns in .config), so the runner can use it
// through the exact code path a repo-supplied file takes.
export function buildAuditProfileConfig(registry = defaultRegistry) {
  const recipes = {};
  for (const definition of registry.catalog()) {
    recipes[definition.id] = { enabled: true, options: { mode: "check" } };
  }
  return { version: 1, recipes };
}
