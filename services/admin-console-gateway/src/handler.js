import { createAdminConsoleGateway } from "./gateway.js";

function required(name, minimum = 1) {
  const value = process.env[name];
  if (typeof value !== "string" || value.length < minimum) throw new Error(`${name} is required.`);
  return value;
}

function optional(name) {
  const value = process.env[name];
  return typeof value === "string" && value.length ? value : undefined;
}

// SSO stays dark unless every piece is configured; a partial
// configuration is no configuration.
const ssoIssuer = optional("SOLVELANG_ADMIN_SSO_ISSUER");
const ssoClientId = optional("SOLVELANG_ADMIN_SSO_CLIENT_ID");
const ssoClientSecret = optional("SOLVELANG_ADMIN_SSO_CLIENT_SECRET");
const ssoRedirectUri = optional("SOLVELANG_ADMIN_SSO_REDIRECT_URI");
const sso = ssoIssuer && ssoClientId && ssoClientSecret && ssoRedirectUri
  ? { issuer: ssoIssuer, clientId: ssoClientId, clientSecret: ssoClientSecret, redirectUri: ssoRedirectUri }
  : undefined;

// Merge Governance stays dark unless every piece is configured,
// the same all-or-nothing rule as SSO: the console's governance
// screens light up only when the MGOV API base, its admin token,
// and the tenant of record are all present.
const mgovBase = optional("SOLVELANG_ADMIN_MGOV_API_BASE");
const mgovAdminToken = optional("SOLVELANG_ADMIN_MGOV_ADMIN_TOKEN");
const mgovTenantId = optional("SOLVELANG_ADMIN_MGOV_TENANT_ID");
const mgov = mgovBase && mgovAdminToken && mgovTenantId
  ? { base: mgovBase, adminToken: mgovAdminToken, tenantId: mgovTenantId }
  : undefined;

const application = createAdminConsoleGateway({
  upstreamBase: required("SOLVELANG_ADMIN_UPSTREAM_API_BASE"),
  upstreamSecret: required("SOLVELANG_ADMIN_UPSTREAM_SECRET", 32),
  adminOrigin: required("SOLVELANG_ADMIN_ORIGIN"),
  sessionSecret: required("SOLVELANG_ADMIN_SESSION_SECRET", 32),
  ...(sso ? { sso } : {}),
  ...(mgov ? { mgov } : {}),
});

export async function handler(event) {
  return application(event);
}
