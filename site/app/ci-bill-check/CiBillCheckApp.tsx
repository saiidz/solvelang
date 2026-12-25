"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { readFirstTouchCampaign } from "../attribution/first-touch";
import {
  buildBillSummary,
  formatUsd,
  parseBillCheckResponse,
  priceTypedMinutes,
  renderBillCheckMarkdown,
  TYPED_RATES_PROVENANCE,
  type CiBillCheck,
} from "./core/bill-check";
import {
  buildEmbedSnippet,
  buildEstimateSummary,
  buildEstimateUrl,
  buildRepoCheckSummary,
  buildResultUrl,
  CI_BILL_CHECK_URL,
  cleanEstimateMinutes,
  ESTIMATE_MINUTES_MAX,
  parseEstimateParams,
  parseRepoParam,
  parseRepoSlug,
  sanitizeEstimateMinutes,
  type EstimateMinutes,
} from "./core/share-link";

// history.replaceState throws SecurityError in some sandboxed /
// opaque-origin embed contexts and under Safari's rate limit; the
// shareable URL is a nicety, never worth breaking the calculator.
function safeReplaceState(url: string) {
  try { window.history.replaceState(null, "", url); } catch { /* address bar keeps the old URL */ }
}

const API_URL = "https://api.solve-lang.com/public/ci-bill-check";

function TypedMinutesEstimator() {
  // A shared estimate link carries ?l=&w=&m=: the params are read
  // through useSyncExternalStore (server snapshot empty, matching
  // the prerender; client snapshot carries the link's figures), and
  // each field derives its untouched value from them. Invalid
  // params fall back to the defaults inside parseEstimateParams.
  const sharedSearch = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => "",
  );
  const shared = useMemo(() => parseEstimateParams(sharedSearch), [sharedSearch]);
  const [touched, setTouched] = useState<Partial<Record<keyof EstimateMinutes, string>>>({});
  const value = (key: keyof EstimateMinutes): string => touched[key] ?? String(shared[key]);
  const setValue = (key: keyof EstimateMinutes) => (next: string) =>
    setTouched((prev) => ({ ...prev, [key]: next }));

  // Typed figures price and share as whole minutes inside the
  // validated range, so the estimate on screen is always the
  // estimate the copied link reproduces.
  const minutes = sanitizeEstimateMinutes({
    linux: Number(value("linux")),
    windows: Number(value("windows")),
    macos: Number(value("macos")),
  });
  const estimate = useMemo(
    () =>
      priceTypedMinutes({
        linuxMinutes: minutes.linux,
        windowsMinutes: minutes.windows,
        macosMinutes: minutes.macos,
      }),
    [minutes.linux, minutes.windows, minutes.macos],
  );

  // Once the visitor changes a field, the address bar carries the
  // current estimate (replaceState, debounced, unknown params such
  // as UTMs preserved), so copying the URL shares the result.
  useEffect(() => {
    if (Object.keys(touched).length === 0) return;
    const timer = window.setTimeout(() => {
      const url = new URL(buildEstimateUrl(minutes, window.location.search));
      safeReplaceState(`${url.pathname}${url.search}${window.location.hash}`);
    }, 300);
    return () => window.clearTimeout(timer);
    // minutes is rebuilt per render; its three fields are the inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touched, minutes.linux, minutes.windows, minutes.macos]);

  const [copied, setCopied] = useState<"link" | "summary" | null>(null);
  const [fallback, setFallback] = useState<{ label: string; text: string } | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  async function copyShare(kind: "link" | "summary") {
    const url = buildEstimateUrl(minutes, window.location.search);
    const text = kind === "link" ? url : buildEstimateSummary(minutes, url);
    try {
      await navigator.clipboard.writeText(text);
      setFallback(null);
      setCopied(kind);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard denied: show the text in a readonly field to copy
      // by hand instead of failing silently.
      setCopied(null);
      setFallback({ label: kind === "link" ? "Copy this link" : "Copy this summary", text });
    }
  }
  const field = "mt-2 w-full rounded-2xl border border-line bg-canvas p-4 font-mono text-sm text-ink";
  return (
    <div className="mb-8 rounded-3xl border border-line bg-panel p-6">
      <h2 className="text-xl font-semibold text-ink">Estimate from your bill&apos;s minutes</h2>
      <p className="mt-2 text-sm leading-6 text-muted">Type the minutes from your own GitHub bill - the whole minutes GitHub billed you for, by operating system. The GitHub figure prices those minutes on GitHub&apos;s <a href="/minutes-cost/" className="font-semibold text-accent">January 2026 rate card</a> (Linux $0.006/min, Windows $0.010/min, macOS $0.062/min). The SolveLang figure prices your Linux minutes only, at SolveLang Standard&apos;s $0.004/min metered per second - SolveLang runners are Linux-only today, so Windows and macOS minutes are priced at GitHub&apos;s rates with no SolveLang comparison. This is an estimate from your invoice numbers, computed here in your browser - nothing is sent anywhere. Typed minutes are already whole billed minutes, so this mode measures no rounding: for your measured rounding number, run the real-runs check below, which prices your repository&apos;s actual job seconds.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {(
          [
            ["linux", "Linux minutes"],
            ["windows", "Windows minutes"],
            ["macos", "macOS minutes"],
          ] as [keyof EstimateMinutes, string][]
        ).map(([key, label]) => (
          <div key={key}>
            <label className="block text-sm font-medium text-ink" htmlFor={`typed-${key}`}>{label}</label>
            <input
              id={`typed-${key}`}
              type="number"
              min="0"
              max={ESTIMATE_MINUTES_MAX}
              step="1"
              inputMode="numeric"
              className={field}
              value={value(key)}
              onChange={(event) => setValue(key)(event.target.value)}
              onBlur={() => setValue(key)(String(cleanEstimateMinutes(Number(value(key)))))}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-2 text-sm leading-6 text-ink">
        <p>GitHub&apos;s bill for these minutes: Linux {formatUsd(estimate.github.linuxUsd)} + Windows {formatUsd(estimate.github.windowsUsd)} + macOS {formatUsd(estimate.github.macosUsd)} = {formatUsd(estimate.github.totalUsd)}.</p>
        <p>Your Linux minutes on SolveLang Standard at $0.004/min metered per second: {formatUsd(estimate.solvelangStandardUsd)}.</p>
        <p>Difference on the Linux minutes: {formatUsd(estimate.differenceUsd)} - before any rounding is counted. Your rounding number is measured, not typed: the real-runs check below reads it from your actual jobs.</p>
        <p>Know your average job length instead of your billed minutes? The <a href="/runner-cost-calculator/" className="font-semibold text-accent">runner cost calculator</a> prices a month from job lengths, short jobs included.</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => void copyShare("link")} className="min-h-11 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white">{copied === "link" ? "Link copied" : "Copy link to this check"}</button>
        <button type="button" onClick={() => void copyShare("summary")} className="min-h-11 rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink">{copied === "summary" ? "Summary copied" : "Copy summary"}</button>
      </div>
      {fallback ? (
        <div className="mt-3">
          <label className="block text-sm font-medium text-ink" htmlFor="typed-share-fallback">{fallback.label}</label>
          {fallback.text.includes("\n") ? (
            <textarea id="typed-share-fallback" readOnly rows={6} className={field} value={fallback.text} onFocus={(event) => event.target.select()} />
          ) : (
            <input id="typed-share-fallback" readOnly className={`${field} min-h-11`} value={fallback.text} onFocus={(event) => event.target.select()} />
          )}
        </div>
      ) : null}
      <p className="mt-3 text-sm leading-6 text-muted">The copied link carries these minutes in its address - nothing is stored on a server, and whoever opens it sees the same figures.</p>
      <p className="mt-3 text-sm leading-6 text-muted">Rates: {TYPED_RATES_PROVENANCE}</p>
    </div>
  );
}

export function CiBillCheckApp({ embed = false }: { embed?: boolean } = {}) {
  const [slug, setSlug] = useState<string | null>(null);
  const [check, setCheck] = useState<CiBillCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [repoCopied, setRepoCopied] = useState<"link" | "summary" | null>(null);
  const [repoFallback, setRepoFallback] = useState<{ label: string; text: string } | null>(null);
  const repoCopiedTimer = useRef<number | undefined>(undefined);
  const [embedCopied, setEmbedCopied] = useState(false);

  const summary = useMemo(() => (check ? buildBillSummary(check) : []), [check]);
  const markdown = useMemo(() => (check ? renderBillCheckMarkdown(check) : ""), [check]);
  const embedSnippet = useMemo(() => buildEmbedSnippet(check?.repo), [check]);

  async function runCheck(rawSlug?: string) {
    const parsed = parseRepoSlug(rawSlug ?? slug ?? shared);
    if (!parsed) {
      setError("Enter a public repository as owner/repo (or paste its GitHub URL).");
      return;
    }
    const campaign = readFirstTouchCampaign();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // The landing campaign rides along when this visit carries
        // a persisted first touch, so the completion is logged with
        // the page that sent the visitor (SEO -> Sales map, section
        // 3, item 3). With no first touch the body is exactly the
        // owner/repo pair it has always been.
        body: JSON.stringify({ ...parsed, ...(campaign ? { campaign } : {}) }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const message = payload?.error?.message ?? `The check service answered ${response.status}.`;
        setError(message);
        setCheck(null);
        return;
      }
      const result = parseBillCheckResponse(payload?.check);
      setCheck(result);
      setRepoCopied(null);
      setRepoFallback(null);
      // The result lives at a shareable URL: ?repo=owner/repo re-runs
      // this check on load (the sample refreshes on open). Unknown
      // params such as UTMs ride along; the write is relative so it
      // is safe on any origin serving the page. The embed leaves the
      // host page's URL alone.
      if (!embed) {
        const url = new URL(buildResultUrl(result.repo, window.location.search));
        safeReplaceState(`${url.pathname}${url.search}${window.location.hash}`);
      }
    } catch {
      setError("The check could not be reached or its answer could not be read. No figures were produced.");
      setCheck(null);
    } finally {
      setBusy(false);
    }
  }

  // A shared or embedded link carries ?repo=owner/repo: prefill the
  // field and run that check on load, so the link IS the result. The
  // param is read through useSyncExternalStore: the server snapshot
  // is empty (matching the prerender), the client snapshot carries
  // the link's repo — no setState in an effect, no ref writes during
  // render, and the field derives its untouched value from it.
  const shared = useSyncExternalStore(
    () => () => {},
    () => {
      const parsed = parseRepoParam(window.location.search);
      return parsed ? `${parsed.owner}/${parsed.repo}` : "";
    },
    () => "",
  );
  const autoRanRef = useRef(false);
  useEffect(() => {
    if (autoRanRef.current || !shared) return;
    autoRanRef.current = true;
    void runCheck(shared);
    // runCheck is re-created per render; the guard makes it run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared]);

  async function copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async function copyRepoShare(kind: "link" | "summary") {
    if (!check) return;
    const url = buildResultUrl(check.repo, window.location.search);
    const text = kind === "link" ? url : buildRepoCheckSummary(check, url);
    if (await copyText(text)) {
      setRepoFallback(null);
      setRepoCopied(kind);
      window.clearTimeout(repoCopiedTimer.current);
      repoCopiedTimer.current = window.setTimeout(() => setRepoCopied(null), 2000);
    } else {
      setRepoCopied(null);
      setRepoFallback({ label: kind === "link" ? "Copy this link" : "Copy this summary", text });
    }
  }

  function download() {
    const blob = new Blob([markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "ci-bill-check.md";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const pricingHref = embed ? "https://www.solve-lang.com/pricing/" : "/pricing/";
  const external = embed ? { target: "_blank", rel: "noreferrer" } : {};

  return (
    <section className={embed ? "mx-auto max-w-3xl px-4 pb-10 pt-6" : "mx-auto max-w-6xl px-6 pb-20 lg:px-8"}>
      {embed ? (
        <p className="mb-4 text-center text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang CI Bill Check</p>
      ) : (
        <TypedMinutesEstimator />
      )}
      <div className={embed ? "grid gap-8" : "grid gap-8 lg:grid-cols-2"}>
        <div className="rounded-3xl border border-line bg-panel p-6">
          <h2 className="text-xl font-semibold text-ink">Check a public repository</h2>
          <p className="mt-2 text-sm leading-6 text-muted">Free, no signup. Name any public GitHub repository. The check reads its 10 most recent completed workflow runs from the GitHub API - real job seconds, per operating system - and prices that exact work two ways: GitHub&apos;s billing model, which rounds every job up to a whole minute, and SolveLang Standard, which meters per second with a 10-second minimum. The figures are totals over that sample only. Nothing is projected or estimated, and if the API returns nothing usable, the page says data unavailable and produces no figures. Checks are cached for 30 minutes.</p>
          <p className="mt-2 text-sm leading-6 text-muted">Sharing a repository link re-runs this check when it is opened - the sample refreshes on open (the 10 most recent completed runs at that time), so the figures can change between opens. {embed ? "" : " For frozen numbers, share the estimate link above."}</p>
          <form onSubmit={(event) => { event.preventDefault(); void runCheck(); }}>
          <label className="mt-4 block text-sm font-medium text-ink" htmlFor="bill-slug">Repository</label>
          <input
            id="bill-slug"
            className="mt-2 w-full rounded-2xl border border-line bg-canvas p-4 font-mono text-sm text-ink"
            placeholder="owner/repo"
            value={slug ?? shared}
            onChange={(event) => setSlug(event.target.value)}
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "bill-error" : undefined}
          />
          {error ? <p id="bill-error" role="alert" className="mt-3 text-sm font-medium text-danger">{error}</p> : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Checking..." : "Run the free check"}</button>
            {check ? <button type="button" onClick={download} className="min-h-11 rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink">Download report (.md)</button> : null}
            {check && !embed ? (
              <button type="button" onClick={() => void copyRepoShare("link")} className="min-h-11 rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink">{repoCopied === "link" ? "Result link copied" : "Copy result link"}</button>
            ) : null}
            {check && !embed ? (
              <button type="button" onClick={() => void copyRepoShare("summary")} className="min-h-11 rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink">{repoCopied === "summary" ? "Summary copied" : "Copy summary"}</button>
            ) : null}
          </div>
          {repoFallback ? (
            <div className="mt-3">
              <label className="block text-sm font-medium text-ink" htmlFor="repo-share-fallback">{repoFallback.label}</label>
              {repoFallback.text.includes("\n") ? (
                <textarea id="repo-share-fallback" readOnly rows={6} className="mt-2 w-full rounded-2xl border border-line bg-canvas p-4 font-mono text-sm text-ink" value={repoFallback.text} onFocus={(event) => event.target.select()} />
              ) : (
                <input id="repo-share-fallback" readOnly className="mt-2 min-h-11 w-full rounded-2xl border border-line bg-canvas p-4 font-mono text-sm text-ink" value={repoFallback.text} onFocus={(event) => event.target.select()} />
              )}
            </div>
          ) : null}
          </form>
        </div>
        <div className="rounded-3xl border border-line bg-panel p-6" aria-live="polite">
          <h2 className="text-xl font-semibold text-ink">Bill check</h2>
          {check ? (
            <>
              <div className="mt-3 space-y-3 text-sm leading-6 text-ink">
                {summary.map((line, index) => (
                  <p key={index}>{line}</p>
                ))}
              </div>
              <pre className="mt-4 max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-2xl border border-line bg-canvas p-4 text-xs leading-5 text-ink">{markdown}</pre>
              <p className="mt-4 text-sm leading-6 text-muted">That rounding number is the first lever: {embed ? <a href="https://www.solve-lang.com/reduce-bill/" {...external} className="font-semibold text-accent">how to reduce your GitHub Actions bill</a> : <a href="/reduce-bill/" {...external} className="font-semibold text-accent">how to reduce your GitHub Actions bill</a>} works the levers in order, starting with deleting it.</p>
              <p className="mt-3 text-sm leading-6 text-muted">Meter your own repositories per second instead: <a href={pricingHref} {...external} className="font-semibold text-accent">300 free minutes, then packs from $20</a>.</p>
              <div className="mt-5 rounded-2xl border border-line bg-canvas p-5">
                <h3 className="text-base font-semibold text-ink">The other half of the bill: your merge queue</h3>
                <p className="mt-2">This check priced the rounding. The other lever is how many runs your merge queue burns for each pull request that actually lands. On our own production repository: 4 PRs entered the queue, 1 merged, 3 were thrown out on failed checks - about 5 CI runs for every 1 merge.</p>
                <p className="mt-2">Send us this repository&apos;s name and you get the free Queue Waste Report: your runs per merged PR, your dequeues by cause, your wait-versus-runtime split - computed from your public record, the same report we published on ourselves. It gives you back the two things the queue is eating: your CI hours, and a clear read on where they go.</p>
                <p className="mt-2">Free. No signup, no access, no call required. Reports are prepared by hand, in a small batch each week - this week&apos;s batch closes Friday.</p>
                <p className="mt-4"><a href={`mailto:hello@solve-lang.com?subject=${encodeURIComponent(`Free Queue Waste Report - ${check.repo}`)}&body=${encodeURIComponent(`Please prepare the free Queue Waste Report for ${check.repo}.`)}`} className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white">Request the free report</a></p>
              </div>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">No check yet. One honesty note up front: GitHub does not charge for standard runners on public repositories, so this is a comparison of the two billing models over real measured work - it is what the same work would cost under each model, and on private repositories the per-minute model is the one that bills.</p>
          )}
        </div>
      </div>
      {!embed ? (
        <div className="mt-8 rounded-3xl border border-line bg-panel p-6">
          <h2 className="text-xl font-semibold text-ink">Embed this check on your site</h2>
          <p className="mt-2 text-sm leading-6 text-muted">Writing about CI costs? Paste this snippet into your page and your readers can run the check without leaving it{check ? " - it is pre-filled with the repository you just checked" : ""}. The widget is free and carries no tracking.</p>
          <pre className="mt-4 overflow-auto whitespace-pre-wrap rounded-2xl border border-line bg-canvas p-4 text-xs leading-5 text-ink">{embedSnippet}</pre>
          <div className="mt-4">
            <button type="button" onClick={() => void copyText(embedSnippet).then(setEmbedCopied)} className="min-h-11 rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink">{embedCopied ? "Embed code copied" : "Copy embed code"}</button>
          </div>
        </div>
      ) : (
        <p className="mt-6 text-center text-sm leading-6 text-muted">
          Powered by <a href={CI_BILL_CHECK_URL} target="_blank" rel="noreferrer" className="font-semibold text-accent">SolveLang</a> - per-second runner minutes. <a href={pricingHref} {...external} className="font-semibold text-accent">300 free minutes, then packs from $20</a>.
        </p>
      )}
    </section>
  );
}
