"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { formatUsd } from "../ci-bill-check/core/bill-check";
import {
  buildCalculatorUrl,
  parseCalculatorParams,
  priceRunnerCosts,
  RUNNER_RATES_PROVENANCE,
  type RunnerSize,
} from "./core/calculator";

const DEFAULTS = {
  monthlyActualMinutes: "3000",
  averageJobSeconds: "45",
  shortJobSharePercent: "40",
  shortJobAverageSeconds: "20",
  runner: "linux-2-core" as RunnerSize,
};

type FieldKey = keyof typeof DEFAULTS;

export function RunnerCostCalculatorApp() {
  // A shared link carries the whole calculation in its query string.
  // The params are read through useSyncExternalStore: the server
  // snapshot is empty (matching the prerender), the client snapshot
  // carries the link's values - the same pattern as the CI Bill Check.
  const sharedSearch = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => "",
  );
  const shared = useMemo(() => parseCalculatorParams(sharedSearch), [sharedSearch]);

  const [touched, setTouched] = useState<Partial<Record<FieldKey, string>>>({});
  const [linkCopied, setLinkCopied] = useState(false);
  const value = (key: FieldKey): string =>
    touched[key] ?? shared[key] ?? DEFAULTS[key];
  const setValue = (key: FieldKey) => (next: string) =>
    setTouched((prev) => ({ ...prev, [key]: next }));

  const current = {
    monthlyActualMinutes: value("monthlyActualMinutes"),
    averageJobSeconds: value("averageJobSeconds"),
    shortJobSharePercent: value("shortJobSharePercent"),
    shortJobAverageSeconds: value("shortJobAverageSeconds"),
    runner: value("runner") as RunnerSize,
  };

  const estimate = useMemo(
    () =>
      priceRunnerCosts({
        monthlyActualMinutes: Number(current.monthlyActualMinutes),
        averageJobSeconds: Number(current.averageJobSeconds),
        shortJobSharePercent: Number(current.shortJobSharePercent),
        shortJobAverageSeconds: Number(current.shortJobAverageSeconds),
        runner: current.runner,
      }),
    // The five fields are the inputs; the object identity is not.
    [current.monthlyActualMinutes, current.averageJobSeconds, current.shortJobSharePercent, current.shortJobAverageSeconds, current.runner],
  );

  // Once the visitor changes a field, the address bar carries the
  // current calculation, so copying the URL shares the result.
  const touchedOnce = useRef(false);
  useEffect(() => {
    if (Object.keys(touched).length === 0) return;
    if (!touchedOnce.current) {
      touchedOnce.current = true;
    }
    try { window.history.replaceState(null, "", buildCalculatorUrl(current)); } catch { /* sandboxed/rate-limited: keep old URL */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touched]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(buildCalculatorUrl(current));
      setLinkCopied(true);
    } catch {
      setLinkCopied(false);
    }
  }

  const field = "mt-2 w-full rounded-xl border border-line bg-canvas p-4 font-mono text-sm text-ink";
  const numberField = (
    key: FieldKey,
    label: string,
    hint: string,
    props: Record<string, string> = {},
  ) => (
    <div>
      <label className="block text-sm font-medium text-ink" htmlFor={`calc-${key}`}>{label}</label>
      <input
        id={`calc-${key}`}
        type="number"
        className={field}
        value={value(key)}
        onChange={(event) => setValue(key)(event.target.value)}
        {...props}
      />
      <p className="mt-2 text-sm leading-6 text-muted">{hint}</p>
    </div>
  );

  return (
    <section className="mx-auto max-w-6xl px-6 pb-20 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="rounded-3xl border border-line bg-panel p-6">
          <h2 className="text-xl font-semibold text-ink">Your month, in four numbers</h2>
          <p className="mt-2 text-sm leading-6 text-muted">No signup, nothing sent anywhere - the arithmetic runs in your browser. Minutes here are actual job time: add up your jobs&apos; real durations for a month, before any billing rule touches them.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {numberField("monthlyActualMinutes", "Actual job minutes per month", "The sum of your Linux jobs' real durations for one month, in minutes.", { min: "0", step: "any" })}
            {numberField("averageJobSeconds", "Average job length (seconds)", "Total job seconds divided by the number of jobs.", { min: "1", step: "any" })}
            {numberField("shortJobSharePercent", "Jobs under a minute (%)", "The share of the month's jobs that finish in under 60 seconds.", { min: "0", max: "100", step: "any" })}
            {numberField("shortJobAverageSeconds", "Short jobs average (seconds)", "The average length of those short jobs - under 60 seconds by definition.", { min: "1", max: "59", step: "any" })}
          </div>
          <div className="mt-5">
            <label className="block text-sm font-medium text-ink" htmlFor="calc-runner">GitHub runner size</label>
            <select
              id="calc-runner"
              className={field}
              value={current.runner}
              onChange={(event) => setValue("runner")(event.target.value)}
            >
              <option value="linux-2-core">Linux (2-core) - $0.006/min</option>
              <option value="linux-4-core">Linux (4-core) - $0.012/min</option>
            </select>
            <p className="mt-2 text-sm leading-6 text-muted">The GitHub side is priced on the runner you pick. The SolveLang side is Standard: $0.004/min metered per second, the same job seconds - a comparison of billing models, not of runner speed.</p>
          </div>
        </div>
        <div className="rounded-3xl border border-line bg-panel p-6" aria-live="polite">
          <h2 className="text-xl font-semibold text-ink">The same month, two meters</h2>
          {estimate ? (
            <div className="mt-3 space-y-3 text-sm leading-6 text-ink">
              <p>That is about {Math.round(estimate.jobsPerMonth).toLocaleString("en-US")} jobs. The jobs that are not short average {estimate.longJobAverageSeconds.toFixed(1)} seconds - derived from your average, so the two buckets reproduce the month you described.</p>
              <p>GitHub bills {estimate.githubBilledMinutes.toLocaleString("en-US", { maximumFractionDigits: 1 })} minutes for {estimate.actualMinutes.toLocaleString("en-US")} actual minutes: <strong>{formatUsd(estimate.githubUsd)}</strong> at ${estimate.githubRatePerMinuteUsd.toFixed(3)}/min. The rounding alone is {estimate.roundingWasteMinutes.toLocaleString("en-US", { maximumFractionDigits: 1 })} minutes - {formatUsd(estimate.roundingWasteUsd)}, {estimate.roundingWasteSharePercent.toFixed(1)}% of that bill, buying no work.</p>
              <p>SolveLang Standard meters the same seconds per second: {estimate.solvelangBilledMinutes.toLocaleString("en-US", { maximumFractionDigits: 1 })} billed minutes = <strong>{formatUsd(estimate.solvelangUsd)}</strong>.{estimate.minimumAddedMinutes > 0.05 ? ` The 10-second minimum adds ${estimate.minimumAddedMinutes.toLocaleString("en-US", { maximumFractionDigits: 1 })} minutes for jobs shorter than 10 seconds - it is in the figure, not hidden from it.` : ""}</p>
              <p>Difference on this month: <strong>{formatUsd(estimate.differenceUsd)}</strong> ({estimate.differencePercent.toFixed(1)}% of the GitHub figure) - about {formatUsd(estimate.differenceUsd * 12)} over a year of identical months.</p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button type="button" onClick={() => void copyLink()} className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink">{linkCopied ? "Link copied" : "Copy link to this calculation"}</button>
                <a href="/ci-bill-check/" className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white">Measure my real runs instead</a>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm leading-6 text-muted" role="alert">Those numbers cannot describe a month: the short jobs&apos; average must be under 60 seconds and below the overall average, and the overall average must be positive. Adjust the distribution and the figures return - the calculator shows no totals for an impossible distribution.</p>
          )}
          <p className="mt-4 text-sm leading-6 text-muted">Rates: {RUNNER_RATES_PROVENANCE} Figures price usage at the card, before any plan-included compute dollars, discounts, or taxes.</p>
        </div>
      </div>
    </section>
  );
}
