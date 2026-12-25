"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import styles from "./landing.module.css";

// Rates as published on this site: GitHub-hosted Linux at $0.006/min with
// every job rounded up to the next whole minute; SolveLang Runner Minutes
// at $0.004/min metered per second ($20 for 5,000) with a 10-second
// minimum per job. This panel is an estimate from the visitor's own two
// numbers — the exact check is the free read-only /ci-bill-check/ tool.
const GITHUB_USD_PER_MINUTE = 0.006;
const SOLVELANG_USD_PER_MINUTE = 0.004;
const MIN_JOB_SECONDS = 10;

function money(value: number): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 100 ? 2 : 0,
  });
}

export function BillCheckPanel() {
  const [avgSeconds, setAvgSeconds] = useState("95");
  const [jobsPerMonth, setJobsPerMonth] = useState("1200");

  const result = useMemo(() => {
    const sec = Math.max(0, Number(avgSeconds) || 0);
    const jobs = Math.max(0, Math.floor(Number(jobsPerMonth) || 0));
    if (sec === 0 || jobs === 0) return null;
    const githubMinutes = jobs * Math.ceil(sec / 60);
    const githubCost = githubMinutes * GITHUB_USD_PER_MINUTE;
    const slMinutes = (jobs * Math.max(sec, MIN_JOB_SECONDS)) / 60;
    const slCost = slMinutes * SOLVELANG_USD_PER_MINUTE;
    return { githubMinutes, githubCost, slMinutes, slCost, savings: githubCost - slCost };
  }, [avgSeconds, jobsPerMonth]);

  return (
    <div className={styles.heroSurface}>
      <div className={styles.surfaceTop}>
        <span className={styles.surfaceMark}>S</span>
        <span>CI Bill Check · estimate</span>
        <span className={styles.surfaceState}>Per-second math</span>
      </div>
      <div className={styles.reportSurface}>
        <div className={styles.reportHeading}>
          <span>YOUR USAGE, ROUNDED TWO WAYS</span>
          <strong>GitHub rounds every job up. SolveLang does not.</strong>
          <p>Two numbers from your own Actions usage. Nothing leaves your browser.</p>
        </div>
        <form className={styles.billForm} onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="bill-avg-seconds">
            Average job runtime (seconds)
            <input
              id="bill-avg-seconds"
              type="number"
              min="1"
              inputMode="numeric"
              value={avgSeconds}
              onChange={(event) => setAvgSeconds(event.target.value)}
            />
          </label>
          <label htmlFor="bill-jobs">
            Jobs per month
            <input
              id="bill-jobs"
              type="number"
              min="1"
              inputMode="numeric"
              value={jobsPerMonth}
              onChange={(event) => setJobsPerMonth(event.target.value)}
            />
          </label>
        </form>
        <div aria-live="polite">
          {result ? (
            <div className={styles.panelRows}>
              <div className={styles.panelRow}>
                <span>On GitHub-hosted</span>
                <span className={styles.panelRight}>
                  {result.githubMinutes.toLocaleString()} min · <strong>{money(result.githubCost)}</strong>
                </span>
              </div>
              <div className={styles.panelRow}>
                <span>On SolveLang</span>
                <span className={styles.panelRight}>
                  {Math.round(result.slMinutes).toLocaleString()} min · <strong>{money(result.slCost)}</strong>
                </span>
              </div>
              <div className={`${styles.panelRow} ${styles.panelTotal}`}>
                <span>Round-up tax</span>
                <span className={styles.panelRight}>
                  save <strong>{money(result.savings)}</strong>/mo
                </span>
              </div>
            </div>
          ) : (
            <p>Enter both numbers to see your round-up tax.</p>
          )}
        </div>
        <p>
          Estimate only, at the rates published on this page. For your exact bill, run the free
          read-only check against your repository.
        </p>
      </div>
      <div className={styles.surfaceFooter}>
        <span className={styles.statusDot} />{" "}
        <a href="#hero3-checkout">Claim 300 free minutes</a>{" "}
        <span className={styles.footerDivider}>/</span>{" "}
        <Link href="/ci-bill-check/">Exact check on your repo ↗</Link>
      </div>
    </div>
  );
}
