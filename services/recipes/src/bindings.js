// Tenant-binding resolver client — B2 (Repo Fix Audit).
//
// Before a run can mint the right installation token it must know
// WHICH installation governs the target repo for the run's tenant.
// That record already exists — MGOV's binding store, written by the
// product-app install callback and readable through MGOV's admin
// surface (GET /bindings/by-tenant?tenantId=), the same admin-token
// discipline as the recipes audit and fix-dispatch clients.
//
// Fail-closed: unconfigured (no base / no admin token), an MGOV
// error, or no binding entry for the repo all resolve to null, and
// the runner treats null as "no identity" — it never falls back to
// a service-wide token for a bound-identity run. Results are cached
// briefly per tenant so a multi-recipe audit does not re-read the
// binding for every recipe. Nothing here logs the admin token.

export function createBindingResolver({
  mgovBase,
  adminToken,
  fetchImpl = fetch,
  now = () => Date.now(),
  cacheTtlMs = 60_000,
  log = () => {},
} = {}) {
  const base = typeof mgovBase === "string" ? mgovBase.replace(/\/$/, "") : "";
  const cache = new Map();

  async function getTenantBindings(tenantId) {
    const cached = cache.get(tenantId);
    if (cached && now() - cached.at < cacheTtlMs) return cached.payload;
    let response;
    try {
      response = await fetchImpl(
        `${base}/bindings/by-tenant?tenantId=${encodeURIComponent(tenantId)}`,
        {
          method: "GET",
          headers: {
            accept: "application/json",
            "x-admin-token": adminToken,
            "user-agent": "solvelang-recipes",
          },
        }
      );
    } catch {
      log("recipes_binding_read_failed", `tenant=${tenantId} status=0`);
      return null;
    }
    if (!response.ok) {
      log("recipes_binding_read_failed", `tenant=${tenantId} status=${response.status}`);
      return null;
    }
    const payload = await response.json().catch(() => null);
    if (!payload || !Array.isArray(payload.repos)) return null;
    cache.set(tenantId, { at: now(), payload });
    return payload;
  }

  // The installation id governing `repo` for `tenantId`, or null.
  async function resolveInstallationId({ tenantId, repo } = {}) {
    if (!adminToken || !base) return null;
    if (typeof tenantId !== "string" || !tenantId) return null;
    if (typeof repo !== "string" || !repo) return null;
    const payload = await getTenantBindings(tenantId);
    if (!payload) return null;
    const entry = payload.repos.find((candidate) => candidate?.repo === repo);
    const installationId = entry?.installationId ?? null;
    return Number.isSafeInteger(installationId) && installationId > 0 ? installationId : null;
  }

  return { resolveInstallationId };
}
