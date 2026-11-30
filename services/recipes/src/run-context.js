// Per-run GitHub identity context — B2 (Repo Fix Audit).
//
// One recipes service serves many tenants' repos, and each run must
// read its repo under THAT repo's governing GitHub App installation
// token — never under a service-wide personal token. The runner
// resolves the run's identity (binding -> installation -> freshly
// minted token) and establishes it here for the duration of the
// GitHub-touching calls; the GitHub client (src/github.js) prefers
// the context token over its constructed fallback on every request.
//
// AsyncLocalStorage keeps concurrent runs' identities separate: each
// run's awaited call tree carries its own store, so two runs on two
// tenants' repos can never read under each other's token. Tokens are
// never logged and never appear on run records — only the
// installation id is recorded (the receipt already carries the
// field; before B2 it was always null in production).

import { AsyncLocalStorage } from "node:async_hooks";

const storage = new AsyncLocalStorage();

// Runs fn() with { token, installationId } as the active GitHub
// identity. A missing/empty identity runs fn() unchanged (the
// pre-B2 single-token wiring keeps working byte for byte).
export function withRunGitHubIdentity(identity, fn) {
  if (!identity || typeof identity.token !== "string" || !identity.token) {
    return fn();
  }
  return storage.run(
    { token: identity.token, installationId: identity.installationId ?? null },
    fn
  );
}

export function currentRunGitHubIdentity() {
  return storage.getStore() ?? null;
}
