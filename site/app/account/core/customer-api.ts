export type ApiKeySummary = {
  keyId: string;
  name: string;
  mode: "test" | "live";
  prefix: string;
  lastFour: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
};

export type McpTokenSummary = {
  keyId: string;
  name: string;
  prefix: string;
  lastFour: string;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
};

export type IssuedMcpToken = {
  token: string;
  keyId: string;
  name: string;
  prefix: string;
  lastFour: string;
  createdAt: string;
};

export type CustomerAuthState = {
  username: string | null;
  passwordConfigured: boolean;
  totpAvailable: boolean;
  totpEnabled: boolean;
  backupCodesRemaining: number;
};

export type CustomerDashboard = {
  accountId: string;
  email: string;
  csrfToken: string;
  auth: CustomerAuthState;
  subscription: {
    plan: "developer" | "pro" | "business" | null;
    status: string;
    currentPeriodEnd: number | null;
    graceUntil: number | null;
  };
  usage: {
    period: string;
    used: number | null;
    limit: number | null;
    remaining: number | null;
  };
  keys: ApiKeySummary[];
  // Present once the MCP token feature is enabled on the API
  // service; older responses simply omit both fields.
  mcpTokens?: McpTokenSummary[];
  mcpTokensEnabled?: boolean;
};

export const customerSessionChangedEvent = "solvelang:customer-session-changed";

const ACCOUNT_DEDUP_TTL_MS = 2_500;
const inFlightAccountGets = new Map<string, Promise<unknown>>();
const recentAccountResults = new Map<
  string,
  { expiresAt: number; value?: unknown; error?: CustomerApiError }
>();

export function clearCustomerAccountDedupeCache(): void {
  inFlightAccountGets.clear();
  recentAccountResults.clear();
}

export function notifyCustomerSessionChanged(): void {
  clearCustomerAccountDedupeCache();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(customerSessionChangedEvent));
}

export type AuthResult = {
  accountId?: string;
  email?: string;
  csrfToken?: string;
  mfaRequired: boolean;
  challengeToken?: string;
  expiresInSeconds?: number;
};

export type IssuedApiKey = {
  apiKey: string;
  env: string;
  key: ApiKeySummary;
};

export class CustomerApiError extends Error {
  status: number;
  code?: string;
  // Validation detail lines when the service sends them (e.g. the
  // governor's invalid_rules 400s) — rendered verbatim by screens.
  details?: string[];

  constructor(status: number, message: string, code?: string, details?: string[]) {
    super(message);
    this.name = "CustomerApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function normalizeApiBase(value: string | undefined): string {
  const base = value?.trim().replace(/\/+$/, "") ?? "";
  if (!base) return "";
  if (!/^https:\/\//i.test(base)) throw new Error("Customer API base URL must use HTTPS.");
  return base;
}

export function magicTokenFromHash(hash: string): string | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const token = new URLSearchParams(raw).get("magic_token");
  return token && /^ml_[a-f0-9]{24}_[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export function newRequestId(): string {
  return `checkout_${crypto.randomUUID().replaceAll("-", "")}`;
}

export async function customerApi<T>(
  baseUrl: string,
  path: string,
  options: RequestInit & { csrfToken?: string } = {},
): Promise<T> {
  if (!baseUrl) throw new CustomerApiError(503, "Customer API access is not configured yet.", "customer_api_unconfigured");
  const method = (options.method ?? "GET").toUpperCase();
  const isAccountGet = method === "GET" && path === "/customer/account";
  const cacheKey = `${baseUrl}${path}`;

  if (!isAccountGet && method !== "GET" && path.startsWith("/customer/")) {
    clearCustomerAccountDedupeCache();
  }

  if (isAccountGet) {
    const recent = recentAccountResults.get(cacheKey);
    if (recent && recent.expiresAt > Date.now()) {
      if (recent.error) throw recent.error;
      return recent.value as T;
    }
    const existingInFlight = inFlightAccountGets.get(cacheKey);
    if (existingInFlight) {
      return existingInFlight as Promise<T>;
    }
  }

  const execute = async (): Promise<T> => {
    const headers = new Headers(options.headers);
    headers.set("accept", "application/json");
    if (options.body) headers.set("content-type", "application/json");
    if (options.csrfToken) headers.set("x-solvelang-csrf", options.csrfToken);

    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      credentials: "include",
      cache: "no-store",
    });
    const payload = await response.json().catch(() => ({})) as { error?: string; code?: string; details?: unknown };
    if (!response.ok) {
      const details = Array.isArray(payload.details)
        ? payload.details.filter((entry): entry is string => typeof entry === "string")
        : undefined;
      const err = new CustomerApiError(response.status, payload.error ?? "Request failed.", payload.code, details);
      if (isAccountGet && response.status === 401) {
        recentAccountResults.set(cacheKey, { expiresAt: Date.now() + ACCOUNT_DEDUP_TTL_MS, error: err });
      }
      throw err;
    }
    if (isAccountGet) {
      recentAccountResults.set(cacheKey, { expiresAt: Date.now() + ACCOUNT_DEDUP_TTL_MS, value: payload });
    }
    return payload as T;
  };

  if (!isAccountGet) {
    return execute();
  }

  const promise = execute().finally(() => {
    inFlightAccountGets.delete(cacheKey);
  });
  inFlightAccountGets.set(cacheKey, promise);
  return promise;
}
