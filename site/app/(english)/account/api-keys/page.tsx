"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  type AuthResult,
  CustomerApiError,
  type CustomerDashboard,
  type IssuedApiKey,
  type IssuedMcpToken,
  customerApi,
  notifyCustomerSessionChanged,
  magicTokenFromHash,
  newRequestId,
  normalizeApiBase,
} from "@/app/account/core/customer-api";
import { buildBotFields } from "@/app/account/core/bot-fields";
import { githubAuthorizeUrl, githubSignInOutcome } from "@/app/account/core/github-install";
import { SignInHoneypot, SignInTurnstile, signInTurnstileConfigured } from "@/app/account/core/signin-bot-check";

const API_BASE = normalizeApiBase(process.env.NEXT_PUBLIC_API_ACCESS_BASE_URL);
const plans = [
  { key: "developer", name: "Developer", price: "$49/month", credits: "1,000 weighted credits", keys: "2 active keys" },
  { key: "pro", name: "Pro", price: "$199/month", credits: "10,000 weighted credits", keys: "3 active keys" },
  { key: "business", name: "Business", price: "$699/month", credits: "50,000 weighted credits", keys: "5 active keys" },
] as const;

type Screen = "loading" | "signed-out" | "dashboard";
type TotpSetup = { secret: string; otpauthUri: string; expiresInSeconds: number };

// A buyer bounced here from a checkout carries ?next=<checkout path>;
// after sign-in they return there instead of losing the checkout.
// Only same-site account paths are honored — never an external URL,
// never this page itself.
function safeNextPath(): string | null {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !/^\/account\/[a-z0-9\-/]*$/.test(next)) return null;
  if (next.startsWith("/account/api-keys")) return null;
  return next;
}

function readableDate(value: number | string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export default function ApiKeysPage() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [dashboard, setDashboard] = useState<CustomerDashboard | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [email, setEmail] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [credentialUsername, setCredentialUsername] = useState("");
  const [credentialPassword, setCredentialPassword] = useState("");
  const [credentialCurrentPassword, setCredentialCurrentPassword] = useState("");
  const [credentialCode, setCredentialCode] = useState("");
  const [totpSetup, setTotpSetup] = useState<TotpSetup | null>(null);
  const [totpPassword, setTotpPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [keyName, setKeyName] = useState("API integration");
  const [mcpTokenName, setMcpTokenName] = useState("My MCP client");
  const [issuedMcpToken, setIssuedMcpToken] = useState<IssuedMcpToken | null>(null);
  const [issued, setIssued] = useState<IssuedApiKey | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyForm, setBusyForm] = useState<"password" | "link" | null>(null);
  const [botWebsite, setBotWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [botResetSignal, setBotResetSignal] = useState(0);
  const formRenderedAt = useRef(0);

  useEffect(() => {
    formRenderedAt.current = Date.now();
  }, []);

  async function refreshDashboard() {
    const account = await customerApi<CustomerDashboard>(API_BASE, "/customer/account", { method: "GET" });
    setDashboard(account);
    setCredentialUsername(account.auth.username ?? "");
    setScreen("dashboard");
    notifyCustomerSessionChanged();
    return account;
  }

  async function finishFirstFactor(result: AuthResult) {
    if (result.mfaRequired && result.challengeToken) {
      setMfaChallenge(result.challengeToken);
      setMfaCode("");
      setScreen("signed-out");
      return;
    }
    setMfaChallenge("");
    await refreshDashboard();
    const next = safeNextPath();
    if (next) window.location.replace(next);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const githubOutcome = githubSignInOutcome(window.location.search);
        if (githubOutcome === "connected") setNotice("GitHub sign-in complete — you are signed in.");
        if (githubOutcome === "error") setError("GitHub sign-in didn't complete. You can keep using your password or a secure email link.");
        const token = magicTokenFromHash(window.location.hash);
        if (token) {
          let result: AuthResult | null = null;
          let verifyFailed = false;
          try {
            result = await customerApi<AuthResult>(API_BASE, "/customer/auth/verify", {
              method: "POST",
              body: JSON.stringify({ token }),
            });
          } catch {
            verifyFailed = true;
          }
          window.history.replaceState({}, "", `${window.location.pathname}${window.location.search}`);
          if (!active) return;
          if (verifyFailed || !result) {
            // A dead link explains itself — and nothing more. It
            // must never sign anyone out: the session check below
            // decides the screen, so a visitor who is already
            // signed in keeps their dashboard (with this message
            // showing on it), and only a visitor with no session
            // lands on the sign-in form.
            setError("That sign-in link is invalid or expired — request a fresh one below.");
          } else if (result.mfaRequired && result.challengeToken) {
            setMfaChallenge(result.challengeToken);
            setScreen("signed-out");
            return;
          }
        }
        const account = await customerApi<CustomerDashboard>(API_BASE, "/customer/account", { method: "GET" });
        if (active) {
          const next = safeNextPath();
          if (next) {
            window.location.replace(next);
            return;
          }
          setDashboard(account);
          setCredentialUsername(account.auth.username ?? "");
          setScreen("dashboard");
          notifyCustomerSessionChanged();
        }
      } catch (caught) {
        if (!active) return;
        const apiError = caught instanceof CustomerApiError ? caught : null;
        setScreen("signed-out");
        if (apiError && apiError.status !== 401) setError(apiError.message);
      }
    })();
    return () => { active = false; };
  }, []);

  function botFields() {
    return buildBotFields({ renderedAt: formRenderedAt.current, now: Date.now(), website: botWebsite, turnstileToken: turnstileToken || undefined });
  }

  function resetBotCheck() {
    setTurnstileToken("");
    setBotResetSignal((value) => value + 1);
  }

  async function passwordLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setBusyForm("password");
    setError("");
    setNotice("");
    try {
      const result = await customerApi<AuthResult>(API_BASE, "/customer/auth/password", {
        method: "POST",
        body: JSON.stringify({ identifier, password: loginPassword, ...botFields() }),
      });
      if (!result.mfaRequired) setLoginPassword("");
      await finishFirstFactor(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sign-in failed.");
    } finally {
      resetBotCheck();
      setBusyForm(null);
      setBusy(false);
    }
  }

  async function verifyMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mfaChallenge) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await customerApi<AuthResult>(API_BASE, "/customer/auth/totp/verify", {
        method: "POST",
        body: JSON.stringify({ challengeToken: mfaChallenge, code: mfaCode }),
      });
      setMfaChallenge("");
      setMfaCode("");
      setLoginPassword("");
      await finishFirstFactor(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authenticator verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setBusyForm("link");
    setError("");
    setNotice("");
    try {
      await customerApi(API_BASE, "/customer/auth/magic-link", {
        method: "POST",
        body: JSON.stringify({ email, ...botFields() }),
      });
      setNotice("Check your email for a sign-in link. It expires in 15 minutes.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sign-in could not be started.");
    } finally {
      resetBotCheck();
      setBusyForm(null);
      setBusy(false);
    }
  }

  async function saveCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dashboard) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await customerApi<{ auth: CustomerDashboard["auth"] }>(API_BASE, "/customer/auth/credentials", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify({
          username: credentialUsername,
          password: credentialPassword,
          ...(dashboard.auth.passwordConfigured
            ? {
                currentPassword: credentialCurrentPassword,
                ...(dashboard.auth.totpEnabled ? { code: credentialCode } : {}),
              }
            : {}),
        }),
      });
      setCredentialPassword("");
      setCredentialCurrentPassword("");
      setCredentialCode("");
      setDashboard({ ...dashboard, auth: result.auth });
      setCredentialUsername(result.auth.username ?? credentialUsername);
      setNotice("Password sign-in is ready. Future sign-ins do not require an email unless you use recovery.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Password sign-in could not be configured.");
    } finally {
      setBusy(false);
    }
  }

  async function beginAuthenticatorSetup() {
    if (!dashboard) return;
    setBusy(true);
    setError("");
    setNotice("");
    setBackupCodes([]);
    try {
      const setup = await customerApi<TotpSetup>(API_BASE, "/customer/auth/totp/setup", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
      });
      setTotpSetup(setup);
      setNotice("Add the setup key to your authenticator app, then confirm with your password and a fresh 6-digit code.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authenticator setup could not start.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmAuthenticator(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dashboard || !totpSetup) return;
    setBusy(true);
    setError("");
    try {
      const result = await customerApi<{ auth: CustomerDashboard["auth"]; backupCodes: string[] }>(
        API_BASE,
        "/customer/auth/totp/confirm",
        {
          method: "POST",
          csrfToken: dashboard.csrfToken,
          body: JSON.stringify({ password: totpPassword, code: totpCode }),
        },
      );
      setDashboard({ ...dashboard, auth: result.auth });
      setBackupCodes(result.backupCodes);
      setTotpSetup(null);
      setTotpPassword("");
      setTotpCode("");
      setNotice("Authenticator 2FA is enabled. Save the backup codes now; they will not be shown again.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authenticator setup could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  async function regenerateBackupCodes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dashboard) return;
    setBusy(true);
    setError("");
    try {
      const result = await customerApi<{ backupCodes: string[]; backupCodesRemaining: number }>(
        API_BASE,
        "/customer/auth/totp/backup-codes",
        {
          method: "POST",
          csrfToken: dashboard.csrfToken,
          body: JSON.stringify({ password: totpPassword, code: totpCode }),
        },
      );
      setDashboard({ ...dashboard, auth: { ...dashboard.auth, backupCodesRemaining: result.backupCodesRemaining } });
      setBackupCodes(result.backupCodes);
      setTotpPassword("");
      setTotpCode("");
      setNotice("New backup codes created. Every previous backup code is now invalid.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Backup codes could not be regenerated.");
    } finally {
      setBusy(false);
    }
  }

  async function disableAuthenticator() {
    if (!dashboard || !window.confirm("Disable authenticator 2FA for this account?")) return;
    setBusy(true);
    setError("");
    try {
      const result = await customerApi<{ auth: CustomerDashboard["auth"] }>(API_BASE, "/customer/auth/totp/disable", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify({ password: totpPassword, code: totpCode }),
      });
      setDashboard({ ...dashboard, auth: result.auth });
      setBackupCodes([]);
      setTotpPassword("");
      setTotpCode("");
      setNotice("Authenticator 2FA is disabled. Other existing sessions were invalidated by the security change.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authenticator 2FA could not be disabled.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeAllSessions() {
    if (!dashboard || !window.confirm("Sign out of every device, including this browser? You will need to sign in again.")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await customerApi(API_BASE, "/customer/auth/sessions/revoke-all", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
      });
      window.location.reload();
    } catch (caught) {
      if (caught instanceof CustomerApiError && caught.status === 401) {
        window.location.reload();
        return;
      }
      setError(caught instanceof Error ? caught.message : "Sessions could not be signed out.");
      setBusy(false);
    }
  }

  async function issueKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dashboard) return;
    setBusy(true);
    setError("");
    setIssued(null);
    try {
      const result = await customerApi<IssuedApiKey>(API_BASE, "/customer/keys", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify({ name: keyName }),
      });
      setIssued(result);
      await refreshDashboard();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "API key could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeKey(keyId: string) {
    if (!dashboard || !window.confirm("Revoke this API key? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    try {
      await customerApi(API_BASE, "/customer/keys/revoke", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify({ keyId }),
      });
      setNotice("API key revoked.");
      await refreshDashboard();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "API key could not be revoked.");
    } finally {
      setBusy(false);
    }
  }

  async function issueMcpToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dashboard) return;
    setBusy(true);
    setError("");
    setIssuedMcpToken(null);
    try {
      const result = await customerApi<IssuedMcpToken>(API_BASE, "/customer/mcp-tokens", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify({ name: mcpTokenName }),
      });
      setIssuedMcpToken(result);
      await refreshDashboard();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "MCP token could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeMcpToken(keyId: string) {
    if (!dashboard || !window.confirm("Revoke this MCP token? Any client using it loses access. This cannot be undone.")) return;
    setBusy(true);
    setError("");
    try {
      await customerApi(API_BASE, "/customer/mcp-tokens/revoke", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
        body: JSON.stringify({ keyId }),
      });
      setNotice("MCP token revoked.");
      await refreshDashboard();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "MCP token could not be revoked.");
    } finally {
      setBusy(false);
    }
  }

  function startCheckout(plan: "developer" | "pro" | "business") {
    if (!dashboard) return;
    const query = new URLSearchParams({ plan, request_id: newRequestId() });
    window.location.assign(`/account/api-checkout/?${query.toString()}`);
  }

  async function manageSubscription() {
    if (!dashboard?.subscription.plan) return;
    setBusy(true);
    setError("");
    try {
      const result = await customerApi<{ url: string }>(API_BASE, "/customer/subscriptions/portal", {
        method: "POST",
        csrfToken: dashboard.csrfToken,
      });
      window.location.assign(result.url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Subscription management could not be opened.");
      setBusy(false);
    }
  }

  if (screen === "loading") {
    return (
      <main className="min-h-screen bg-loading-canvas px-6 py-16 text-loading-text">
        <div className="mx-auto max-w-3xl">
          <p className="text-loading-muted">Loading your API account…</p>
          <section className="mt-8 rounded-3xl border border-loading-panel bg-loading-panel p-8 shadow-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang API</p>
            <h1 className="mt-3 text-4xl font-bold">API account</h1>
            <p className="mt-4 leading-7 text-loading-muted">This is your API account page. Once the session check finishes, this page will ask you to sign in — with your password, or with a secure email link if this is your first sign-in or you need recovery — before showing your keys, subscription, and credits.</p>
            <h2 className="mt-8 text-2xl font-bold">API plans</h2>
            <ul className="mt-4 space-y-3 text-loading-muted">
              <li><strong>Developer</strong> — $49/month, 1,000 weighted credits, 2 active API keys</li>
              <li><strong>Pro</strong> — $199/month, 10,000 weighted credits, 3 active API keys</li>
              <li><strong>Business</strong> — $699/month, 50,000 weighted credits, 5 active API keys</li>
            </ul>
            <Link className="mt-8 inline-flex rounded-xl bg-accent-solid px-5 py-3 font-bold text-on-accent hover:bg-accent" href="/api-pricing/">View API pricing</Link>
            <noscript>
              <p className="mt-6 rounded-xl bg-warning-soft p-4 text-sm text-warning">Sign-in on this page needs JavaScript. Please enable JavaScript to sign in and manage your API account.</p>
            </noscript>
          </section>
        </div>
      </main>
    );
  }

  if (screen === "signed-out" && mfaChallenge) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas px-6 py-16 text-ink">
        <section className="w-full max-w-lg rounded-3xl border border-accent bg-panel p-8 shadow-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">Extra security</p>
          <h1 className="mt-3 text-3xl font-bold">Authenticator verification</h1>
          <p className="mt-4 text-body">Enter the current 6-digit code from your authenticator app, or one unused backup code.</p>
          <form className="mt-8 space-y-4" onSubmit={verifyMfa}>
            <label className="block text-sm font-medium" htmlFor="mfa-code">Authenticator or backup code</label>
            <input
              id="mfa-code"
              required
              value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value)}
              autoComplete="one-time-code"
              inputMode="text"
              className="w-full rounded-xl border border-line bg-black/20 px-4 py-3 font-mono tracking-wider outline-none focus:border-accent"
              placeholder="123456 or XXXX-XXXX-XXXX-XXXX"
            />
            <button disabled={busy} className="w-full rounded-xl bg-accent-solid px-5 py-3 font-bold text-on-accent disabled:opacity-60">
              {busy ? "Verifying…" : "Verify and sign in"}
            </button>
          </form>
          {error ? <p className="mt-5 rounded-xl bg-danger-soft p-4 text-sm text-danger">{error}</p> : null}
          <button type="button" onClick={() => { setMfaChallenge(""); setMfaCode(""); setError(""); }} className="mt-5 text-sm text-muted hover:text-ink">Cancel sign-in</button>
        </section>
      </main>
    );
  }

  const botCheckPending = signInTurnstileConfigured && !turnstileToken;

  if (screen === "signed-out") {
    return (
      <main className="min-h-screen bg-canvas px-6 py-16 text-ink">
        {signInTurnstileConfigured ? (
          <section aria-label="Quick check" className="mx-auto mb-6 max-w-5xl rounded-3xl border border-line bg-panel p-8 shadow-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">Step 1 — quick check</p>
            <p className="mt-3 text-body">One quick check that you are a person. It usually finishes on its own in a few seconds — the sign-in buttons below appear as soon as it does.</p>
            <div className="mt-4 min-h-[70px]">
              <SignInTurnstile onToken={setTurnstileToken} resetSignal={botResetSignal} />
            </div>
            <p aria-live="polite" className="mt-3 text-sm text-muted">{botCheckPending ? "Quick check in progress — there are no live sign-in buttons yet, on purpose." : "Quick check complete — the sign-in buttons below are live."}</p>
          </section>
        ) : null}
        <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
          <section className="rounded-3xl border border-line bg-panel p-8 shadow-2xl">
            <Link href="/api-pricing/" className="text-sm text-body hover:text-ink">← API pricing</Link>
            <p className="mt-8 text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang API</p>
            <h1 className="mt-3 text-4xl font-bold">Sign in</h1>
            <p className="mt-4 text-body">Use your email address or username and password. Normal password sign-ins do not send email.</p>
            {API_BASE ? (
              <div className="mt-8">
                <a href={githubAuthorizeUrl(API_BASE)} className="flex w-full items-center justify-center rounded-xl bg-chrome px-5 py-3 font-bold text-chrome-text hover:bg-chrome-hover">Continue with GitHub</a>
                <p className="mt-3 text-sm text-muted">GitHub sign-in uses the verified email address on your GitHub account.</p>
              </div>
            ) : null}
            <form className="mt-8 space-y-4" onSubmit={passwordLogin}>
              <label className="block text-sm font-medium" htmlFor="identifier">Email or username</label>
              <input id="identifier" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" className="w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent" placeholder="you@company.com or username" />
              <label className="block text-sm font-medium" htmlFor="password">Password</label>
              <input id="password" type="password" required value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} autoComplete="current-password" className="w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent" />
              <SignInHoneypot value={botWebsite} onChange={setBotWebsite} />
{botCheckPending ? (
                <p className="flex h-12 items-center text-sm text-muted">Waiting for the quick check above — this button appears when it finishes.</p>
              ) : (
                <button disabled={busy} className="w-full rounded-xl bg-accent-solid px-5 py-3 font-bold text-on-accent disabled:opacity-60">{busyForm === "password" ? "Signing in…" : "Sign in"}</button>
              )}
            </form>
          </section>

          <section className="rounded-3xl border border-line bg-panel p-8 shadow-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-muted">First sign-in or recovery</p>
            <h2 className="mt-3 text-2xl font-bold">Use a secure email link</h2>
            <p className="mt-4 text-body">New accounts verify their email once here. If authenticator 2FA is enabled, recovery still requires the authenticator or a backup code.</p>
            <form className="mt-8 space-y-4" onSubmit={requestLink}>
              <label className="block text-sm font-medium" htmlFor="email">Email address</label>
              <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent" placeholder="you@company.com" />
              <SignInHoneypot value={botWebsite} onChange={setBotWebsite} />
{botCheckPending ? (
                <p className="flex h-12 items-center text-sm text-muted">Waiting for the quick check above — this button appears when it finishes.</p>
              ) : (
                <button disabled={busy} className="w-full rounded-xl border border-accent px-5 py-3 font-bold text-accent disabled:opacity-60">{busyForm === "link" ? "Sending…" : "Email me a sign-in link"}</button>
              )}
            </form>
          </section>
        </div>
        <section className="mx-auto mt-6 max-w-5xl rounded-3xl border border-line bg-panel p-8 shadow-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">Everything in the house</p>
          <h2 className="mt-3 text-2xl font-bold">What a SolveLang account includes</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-lg font-bold">Free, from the first minute</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-body">
                <li>300 trial runner minutes when you connect GitHub — once per GitHub account, valid 30 days, no card.</li>
                <li>Free tools, no signup: the CI Bill Check, the Repo Security Scan, and Verification for public repositories.</li>
                <li>An MCP token in every account (created below, once you are in) — read-only and rate-limited; the published server is v0.5.0.</li>
              </ul>
            </div>
            <div>
              <h3 className="text-lg font-bold">When you are ready to buy</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-body">
                <li>Runner Minutes billed per second, 10-second minimum: 5,000 minutes $20 · 25,000 $100 · 100,000 $400 — your balance and its expiry are always visible in your account.</li>
                <li>Merge Governance — Indie $19, Regular $20 ($240/yr), Plus $50 ($600/yr) per developer/mo. The queue engine is live governing production repositories, with self-serve Enable in the Live Center and assisted onboarding available.</li>
                <li>Verification for private repositories (the $900 pilot, credited in full on conversion), the Repo Fix Audit at $399, Team Context at $8/seat/mo, API Access from $49/mo.</li>
              </ul>
            </div>
          </div>
          <p className="mt-6 text-muted">SolveLang sells only through its own checkout on this site — never an external payment page.</p>
        </section>
        <div className="mx-auto mt-6 max-w-5xl">
          {notice ? <p className="rounded-xl bg-success-soft p-4 text-sm text-success">{notice}</p> : null}
          {error ? <p className="rounded-xl bg-danger-soft p-4 text-sm text-danger">{error}</p> : null}
        </div>
      </main>
    );
  }

  if (!dashboard) return null;
  const activeKeys = dashboard.keys.filter((key) => !key.revokedAt);

  return (
    <main className="min-h-screen bg-canvas px-6 py-12 text-ink">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-5 border-b border-line pb-8 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">API account</p>
            <h1 className="mt-2 text-4xl font-bold">Keys, subscription, and credits</h1>
            <p className="mt-2 text-muted">{dashboard.email}</p>
          </div>
          <div className="flex gap-3">
            <Link href="/account/live-center/" className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-panel">Live Center</Link>
            <Link href="/api-pricing/" className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-panel">Plans</Link>
          </div>
        </header>

        {notice ? <p className="mt-6 rounded-xl bg-success-soft p-4 text-success">{notice}</p> : null}
        {error ? <p className="mt-6 rounded-xl bg-danger-soft p-4 text-danger">{error}</p> : null}

        <section id="sign-in-security" className="mt-10">
          <h2 className="text-2xl font-bold">Sign-in & security</h2>
        <section className="mt-8 rounded-3xl border border-line bg-panel p-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">Account security</p>
              <h2 className="mt-2 text-2xl font-bold">{dashboard.auth.passwordConfigured ? "Password sign-in enabled" : "Set up password sign-in"}</h2>
              <p className="mt-2 max-w-2xl text-sm text-body">
                {dashboard.auth.passwordConfigured ? `Sign in with ${dashboard.auth.username} or your email. Changing your password asks for your current password${dashboard.auth.totpEnabled ? " and an authenticator code" : ""}. Right after an email recovery link, you can set a new password directly.` : "Choose a username and password once. Future sign-ins will not need an email link."}
              </p>
            </div>
            {dashboard.auth.passwordConfigured ? <span className="rounded-full bg-success-soft px-3 py-1 text-sm text-success">Ready</span> : <span className="rounded-full bg-warning-soft px-3 py-1 text-sm text-warning">Setup needed</span>}
          </div>
          <form onSubmit={saveCredentials} className="mt-6 grid gap-4 md:grid-cols-2 md:items-end">
            <div>
              <label htmlFor="credential-username" className="block text-sm font-medium">Username</label>
              <input id="credential-username" required minLength={3} maxLength={32} disabled={Boolean(dashboard.auth.username)} value={credentialUsername} onChange={(event) => setCredentialUsername(event.target.value)} autoComplete="username" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent disabled:opacity-60" />
            </div>
            {dashboard.auth.passwordConfigured ? (
              <div>
                <label htmlFor="credential-current-password" className="block text-sm font-medium">Current password</label>
                <input id="credential-current-password" type="password" value={credentialCurrentPassword} onChange={(event) => setCredentialCurrentPassword(event.target.value)} autoComplete="current-password" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent" />
              </div>
            ) : null}
            <div>
              <label htmlFor="credential-password" className="block text-sm font-medium">{dashboard.auth.passwordConfigured ? "New password" : "Password"}</label>
              <input id="credential-password" type="password" required minLength={12} maxLength={128} value={credentialPassword} onChange={(event) => setCredentialPassword(event.target.value)} autoComplete="new-password" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent" />
            </div>
            {dashboard.auth.passwordConfigured && dashboard.auth.totpEnabled ? (
              <div>
                <label htmlFor="credential-code" className="block text-sm font-medium">Authenticator or backup code</label>
                <input id="credential-code" type="text" value={credentialCode} onChange={(event) => setCredentialCode(event.target.value)} autoComplete="one-time-code" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent" />
              </div>
            ) : null}
            <button disabled={busy} className="rounded-xl bg-chrome px-5 py-3 font-bold text-chrome-text disabled:opacity-40 md:justify-self-start">{dashboard.auth.passwordConfigured ? "Update password" : "Enable password sign-in"}</button>
          </form>

          <div className="mt-8 border-t border-line pt-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Authenticator app</p>
                <h3 className="mt-2 text-xl font-bold">{dashboard.auth.totpEnabled ? "Two-factor authentication enabled" : "Optional two-factor authentication"}</h3>
                <p className="mt-2 max-w-2xl text-sm text-body">
                  {dashboard.auth.totpEnabled
                    ? `Password and recovery-link sign-ins require your authenticator or one unused backup code. ${dashboard.auth.backupCodesRemaining ?? 0} backup codes remain.`
                    : "Add a standards-compatible authenticator app for an extra factor after password or email recovery."}
                </p>
              </div>
              {dashboard.auth.totpEnabled ? <span className="rounded-full bg-success-soft px-3 py-1 text-sm text-success">Enabled</span> : null}
            </div>

            {!dashboard.auth.totpAvailable ? (
              <p className="mt-5 rounded-xl border border-line bg-black/10 p-4 text-sm text-muted">Authenticator setup is not enabled on this environment yet.</p>
            ) : !dashboard.auth.totpEnabled ? (
              <div className="mt-5">
                {!totpSetup ? (
                  <button type="button" disabled={busy || !dashboard.auth.passwordConfigured} onClick={beginAuthenticatorSetup} className="rounded-xl border border-accent px-4 py-2 font-semibold text-accent disabled:opacity-40">Set up authenticator app</button>
                ) : (
                  <form onSubmit={confirmAuthenticator} className="rounded-2xl border border-accent bg-accent-soft p-5">
                    <p className="text-sm text-body">Add this key to Google Authenticator, Microsoft Authenticator, 1Password, Authy, or another TOTP app.</p>
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                      <code className="break-all rounded-lg bg-black/30 px-3 py-2 text-sm text-accent">{totpSetup.secret}</code>
                      <button type="button" onClick={() => navigator.clipboard.writeText(totpSetup.secret)} className="rounded-lg border border-line px-3 py-2 text-sm">Copy key</button>
                      <a href={totpSetup.otpauthUri} className="rounded-lg border border-line px-3 py-2 text-center text-sm">Open authenticator app</a>
                    </div>
                    <div className="mt-5 grid gap-4 md:grid-cols-2">
                      <div>
                        <label htmlFor="totp-enable-password" className="block text-sm font-medium">Current password</label>
                        <input id="totp-enable-password" type="password" required value={totpPassword} onChange={(event) => setTotpPassword(event.target.value)} autoComplete="current-password" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3" />
                      </div>
                      <div>
                        <label htmlFor="totp-enable-code" className="block text-sm font-medium">6-digit authenticator code</label>
                        <input id="totp-enable-code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" value={totpCode} onChange={(event) => setTotpCode(event.target.value)} className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 font-mono tracking-widest" placeholder="123456" />
                      </div>
                    </div>
                    <div className="mt-5 flex gap-3">
                      <button disabled={busy} className="rounded-xl bg-accent-solid px-4 py-2 font-bold text-on-accent disabled:opacity-60">Enable authenticator 2FA</button>
                      <button type="button" onClick={() => { setTotpSetup(null); setTotpPassword(""); setTotpCode(""); }} className="rounded-xl border border-line px-4 py-2">Cancel</button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <form onSubmit={regenerateBackupCodes} className="mt-5 rounded-2xl border border-line bg-black/10 p-5">
                <p className="text-sm text-body">Security changes require your current password plus a fresh authenticator code or unused backup code. Reusing a TOTP time-step is rejected.</p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="totp-security-password" className="block text-sm font-medium">Current password</label>
                    <input id="totp-security-password" type="password" required value={totpPassword} onChange={(event) => setTotpPassword(event.target.value)} autoComplete="current-password" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3" />
                  </div>
                  <div>
                    <label htmlFor="totp-security-code" className="block text-sm font-medium">Fresh authenticator or backup code</label>
                    <input id="totp-security-code" required value={totpCode} onChange={(event) => setTotpCode(event.target.value)} autoComplete="one-time-code" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 font-mono" />
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button disabled={busy} className="rounded-xl border border-accent px-4 py-2 font-semibold text-accent disabled:opacity-60">Regenerate backup codes</button>
                  <button type="button" disabled={busy} onClick={disableAuthenticator} className="rounded-xl border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-60">Disable authenticator 2FA</button>
                </div>
              </form>
            )}

            {backupCodes.length > 0 ? (
              <div className="mt-5 rounded-2xl border border-warning bg-warning-soft p-5">
                <h4 className="font-bold text-warning">Save these one-time backup codes now</h4>
                <p className="mt-2 text-sm text-warning">Each code works once. SolveLang stores only keyed fingerprints and will not show these plaintext codes again.</p>
                <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-black/30 p-4 font-mono text-sm text-warning">{backupCodes.join("\n")}</pre>
                <button type="button" onClick={() => navigator.clipboard.writeText(backupCodes.join("\n"))} className="mt-4 rounded-xl bg-warning-soft px-4 py-2 font-bold text-warning">Copy backup codes</button>
              </div>
            ) : null}
          </div>

          <div className="mt-8 border-t border-line pt-6">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Sessions</p>
            <h3 className="mt-2 text-xl font-bold">Sign out everywhere</h3>
            <p className="mt-2 max-w-2xl text-sm text-body">
              Ends every signed-in session for this account on all devices, including this browser. Use this if a device is lost or you think someone else may have access. You will need to sign in again afterwards.
            </p>
            <button type="button" disabled={busy} onClick={revokeAllSessions} className="mt-5 rounded-xl border border-danger px-4 py-2 font-semibold text-danger hover:bg-danger-soft disabled:opacity-60">Sign out of all devices</button>
          </div>
        </section>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">API keys</h2>
        {issued ? (
          <section className="mt-8 rounded-3xl border border-warning bg-warning-soft p-6">
            <h2 className="text-2xl font-bold text-warning">Copy this key now</h2>
            <p className="mt-2 text-sm text-warning">For security, the complete key will not be shown again.</p>
            <pre className="mt-5 overflow-x-auto rounded-xl bg-black/40 p-4 text-sm text-warning">{issued.env}</pre>
            <button onClick={() => navigator.clipboard.writeText(issued.env)} className="mt-4 rounded-xl bg-warning-soft px-4 py-2 font-bold text-warning">Copy .env values</button>
          </section>
        ) : null}

        <section className="mt-8 grid gap-8 lg:grid-cols-[360px_1fr]">
          <form onSubmit={issueKey} className="h-fit rounded-3xl border border-line bg-panel p-6">
            <h2 className="text-2xl font-bold">Create API key</h2>
            <p className="mt-2 text-sm text-muted">Keys receive the repository audit scope assigned by your plan.</p>
            <label htmlFor="key-name" className="mt-6 block text-sm font-medium">Key name</label>
            <input id="key-name" required maxLength={80} value={keyName} onChange={(event) => setKeyName(event.target.value)} className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent" />
            <button disabled={busy || !dashboard.subscription.plan} className="mt-5 w-full rounded-xl bg-chrome px-4 py-3 font-bold text-chrome-text disabled:opacity-40">Create one-time key</button>
          </form>
          <div className="rounded-3xl border border-line bg-panel p-6">
            <h2 className="text-2xl font-bold">API keys</h2>
            <div className="mt-5 space-y-3">
              {dashboard.keys.length === 0 ? <p className="rounded-xl border border-dashed border-line p-6 text-muted">No API keys yet.</p> : dashboard.keys.map((key) => (
                <article key={key.keyId} className="flex flex-col gap-4 rounded-2xl border border-line bg-black/15 p-5 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h3 className="font-bold">{key.name}</h3>
                    <p className="mt-1 font-mono text-sm text-body">{key.prefix}…{key.lastFour}</p>
                    <p className="mt-2 text-xs text-muted">Created {readableDate(key.createdAt)} · Last used {readableDate(key.lastUsedAt)}</p>
                  </div>
                  {key.revokedAt ? <span className="rounded-full bg-danger-soft px-3 py-1 text-sm text-danger">Revoked</span> : <button disabled={busy} onClick={() => revokeKey(key.keyId)} className="rounded-xl border border-danger px-4 py-2 text-sm font-semibold text-danger hover:bg-danger-soft disabled:opacity-60">Revoke</button>}
                </article>
              ))}
            </div>
          </div>
        </section>
        </section>

        {dashboard.mcpTokensEnabled ? (
          <section className="mt-10">
            <h2 className="text-2xl font-bold">MCP tokens</h2>
            <p className="mt-2 max-w-2xl text-sm text-body">
              An MCP token connects your own MCP client (Muse, Codex, Cursor, and others) to the hosted SolveLang
              tools at <span className="font-mono">https://mcp.solve-lang.com/mcp</span> — the read-only set, under your
              account. It is <strong>not</strong> an API key: API keys call the SolveLang API, MCP tokens only open the
              hosted MCP server. See <a className="text-accent underline" href="/mcp/">the MCP guide</a> for client setup.
            </p>
            {issuedMcpToken ? (
              <section className="mt-8 rounded-3xl border border-warning bg-warning-soft p-6">
                <h3 className="text-2xl font-bold text-warning">Copy this token now</h3>
                <p className="mt-2 text-sm text-warning">For security, the complete token will not be shown again. Store it in your client&apos;s environment as SOLVELANG_TOKEN.</p>
                <pre className="mt-5 overflow-x-auto rounded-xl bg-black/40 p-4 text-sm text-warning">{issuedMcpToken.token}</pre>
                <button onClick={() => navigator.clipboard.writeText(issuedMcpToken.token)} className="mt-4 rounded-xl bg-warning-soft px-4 py-2 font-bold text-warning">Copy token</button>
              </section>
            ) : null}
            <div className="mt-8 grid gap-8 lg:grid-cols-[360px_1fr]">
              <form onSubmit={issueMcpToken} className="h-fit rounded-3xl border border-line bg-panel p-6">
                <h3 className="text-xl font-bold">Create MCP token</h3>
                <p className="mt-2 text-sm text-muted">Up to 5 active tokens. Revoking a token cuts its access within a minute.</p>
                <label htmlFor="mcp-token-name" className="mt-6 block text-sm font-medium">Token name</label>
                <input id="mcp-token-name" required maxLength={80} value={mcpTokenName} onChange={(event) => setMcpTokenName(event.target.value)} className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 outline-none focus:border-accent" />
                <button disabled={busy} className="mt-5 w-full rounded-xl bg-chrome px-4 py-3 font-bold text-chrome-text disabled:opacity-40">Create one-time token</button>
              </form>
              <div className="rounded-3xl border border-line bg-panel p-6">
                <h3 className="text-xl font-bold">Your MCP tokens</h3>
                <div className="mt-5 space-y-3">
                  {(dashboard.mcpTokens ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-line p-6 text-muted">No MCP tokens yet.</p> : (dashboard.mcpTokens ?? []).map((token) => (
                    <article key={token.keyId} className="flex flex-col gap-4 rounded-2xl border border-line bg-black/15 p-5 md:flex-row md:items-center md:justify-between">
                      <div>
                        <h4 className="font-bold">{token.name}</h4>
                        <p className="mt-1 font-mono text-sm text-body">{token.prefix}…{token.lastFour}</p>
                        <p className="mt-2 text-xs text-muted">Created {readableDate(token.createdAt)} · Last used {readableDate(token.lastUsedAt)}</p>
                      </div>
                      {token.revokedAt ? <span className="rounded-full bg-danger-soft px-3 py-1 text-sm text-danger">Revoked</span> : <button disabled={busy} onClick={() => revokeMcpToken(token.keyId)} className="rounded-xl border border-danger px-4 py-2 text-sm font-semibold text-danger hover:bg-danger-soft disabled:opacity-60">Revoke</button>}
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <section className="mt-10">
          <h2 className="text-2xl font-bold">Plan & billing</h2>
        <section className="mt-8 grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-line bg-panel p-6">
            <p className="text-sm text-muted">Plan</p>
            <p className="mt-2 text-2xl font-bold capitalize">{dashboard.subscription.plan ?? "No subscription"}</p>
            <p className="mt-1 text-sm capitalize text-body">{dashboard.subscription.status}</p>
            {dashboard.subscription.plan ? <button type="button" onClick={manageSubscription} disabled={busy} className="mt-5 rounded-xl border border-accent px-4 py-2 text-sm font-semibold text-accent hover:bg-accent-soft disabled:opacity-60">Manage subscription</button> : null}
          </div>
          <div className="rounded-2xl border border-line bg-panel p-6">
            <p className="text-sm text-muted">Credits used</p>
            <p className="mt-2 text-2xl font-bold">{dashboard.usage.used ?? 0} / {dashboard.usage.limit ?? "—"}</p>
            <p className="mt-1 text-sm text-body">Remaining {dashboard.usage.remaining ?? "—"} · Period {dashboard.usage.period}</p>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-6">
            <p className="text-sm text-muted">Active API keys</p>
            <p className="mt-2 text-2xl font-bold">{activeKeys.length}</p>
            <p className="mt-1 text-sm text-body">Current period ends {readableDate(dashboard.subscription.currentPeriodEnd)}</p>
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-fuchsia-300/20 bg-fuchsia-300/5 p-5 text-sm text-body">One base credit covers up to 5,000 input tokens and 1,000 output tokens. Express, Priority, and Critical processing are not selectable yet; paid priority remains disabled until the queue-backed worker is enabled and validated.</section>

        {!dashboard.subscription.plan ? (
          <section className="mt-8 rounded-3xl border border-accent bg-accent-soft p-6">
            <h2 className="text-2xl font-bold">Choose an API plan</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {plans.map((plan) => (
                <div key={plan.key} className="rounded-2xl border border-line bg-canvas/50 p-5">
                  <h3 className="text-xl font-bold">{plan.name}</h3>
                  <p className="mt-2 font-semibold text-accent">{plan.price}</p>
                  <p className="mt-3 text-sm text-body">{plan.credits}</p>
                  <p className="mt-1 text-sm text-body">{plan.keys}</p>
                  <button disabled={busy} onClick={() => startCheckout(plan.key)} className="mt-5 w-full rounded-xl bg-accent-solid px-4 py-2 font-bold text-on-accent disabled:opacity-60">Start checkout</button>
                </div>
              ))}
            </div>
          </section>
        ) : null}
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">Runner minutes</h2>
          <div className="mt-5 rounded-3xl border border-line bg-panel p-6">
            <h3 className="text-xl font-bold">Minutes live in the Live Center</h3>
            <p className="mt-2 max-w-2xl text-sm text-body">Your runner minutes balance and usage are shown in the Live Center, not on this page. Open the Live Center to see how many minutes you have left, or buy more minutes when you need them.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/account/live-center/" className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-panel">View minutes in the Live Center</Link>
              <Link href="/account/runner-minutes-checkout/" className="rounded-xl bg-chrome px-4 py-2 text-sm font-bold text-chrome-text">Buy minutes</Link>
            </div>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">Connected accounts</h2>
          <div className="mt-5 rounded-3xl border border-line bg-panel p-6">
            <h3 className="text-xl font-bold">GitHub</h3>
            <p className="mt-2 max-w-2xl text-sm text-body">Your GitHub connection lives on its own page. Install or manage the SolveLang GitHub App and see your linked installations there.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/account/github/" className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-panel">Manage GitHub connection</Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
