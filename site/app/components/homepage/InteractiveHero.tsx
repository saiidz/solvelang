"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "./landing.module.css";

const experiences = [
  { id: "runners", label: "Run CI in seconds", eyebrow: "Runner Minutes · per-second metering", href: "/services/", action: "Claim 300 free minutes", description: "Illustrative view of per-second runner-minute metering on a sample workflow run. Open the services page for the live packs and the free trial." },
  { id: "verification", label: "Verify a PR", eyebrow: "AI PR Verification · proof on the PR", href: "/verification/backtest/", action: "Backtest your repo free", description: "Illustrative verification report for a sample pull request, with verified and unverified findings labeled. Open the free backtest to run it on a real repository." },
  { id: "governance", label: "Govern the merge queue", eyebrow: "Merge Governance · Process Solution", href: "/process-solution/", action: "See merge governance", description: "Illustrative merge queue governed by binding rules, with one pull request held by a rule. Open Process Solution for the live product." },
  { id: "studio", label: "Model a workflow", eyebrow: "Workflow Intelligence Studio", href: "/studio/", action: "Open Studio", description: "Illustrative Studio workflow model. The actual workspace saves locally first and performs no external action by default." },
] as const;

function RunnerSurface() {
  return (
    <div className={styles.heroSurface} aria-hidden="true">
      <div className={styles.surfaceTop}><span className={styles.surfaceMark}>S</span><span>CI run · build-and-test</span><span className={styles.surfaceState}>Per-second metering</span></div>
      <div className={styles.reportSurface}>
        <div className={styles.reportHeading}><span>SAMPLE WORKFLOW RUN</span><strong>You pay for the seconds you use.</strong><p>Each job is metered from its own start and finish — never rounded up to the next minute.</p></div>
        <div className={styles.panelRows}>
          <div className={styles.panelRow}><span>build</span><span className={styles.panelRight}>ran 0:37 · billed <strong>0:37</strong> · GitHub rounds to 1:00</span></div>
          <div className={styles.panelRow}><span>unit tests</span><span className={styles.panelRight}>ran 1:12 · billed <strong>1:12</strong> · GitHub rounds to 2:00</span></div>
          <div className={styles.panelRow}><span>lint + types</span><span className={styles.panelRight}>ran 2:05 · billed <strong>2:05</strong> · GitHub rounds to 3:00</span></div>
          <div className={`${styles.panelRow} ${styles.panelTotal}`}><span>Total</span><span className={styles.panelRight}>billed <strong>3:54</strong> · rounded 6:00</span></div>
        </div>
        <div className={styles.surfaceFooter}><span className={styles.statusDot} /> Metered per second <span className={styles.footerDivider}>/</span> 10-second minimum per job</div>
      </div>
    </div>
  );
}

function VerificationSurface() {
  return (
    <div className={styles.heroSurface} aria-hidden="true">
      <div className={styles.surfaceTop}><span className={styles.surfaceMark}>S</span><span>PR #128 · Add rate limiting</span><span className={styles.surfaceState}>Proof on the PR</span></div>
      <div className={styles.reportSurface}>
        <div className={styles.reportHeading}><span>VERIFIED AGAINST THE COMBINED TREE</span><strong>Findings, graded — not guessed.</strong><p>Every finding is checked against the tree the PR actually lands as. What cannot be proven is labeled unverified, in the open.</p></div>
        <div className={styles.panelRows}>
          <div className={styles.panelRow}><span>Missing null check on token refresh</span><span className={styles.panelRight}>src/auth/session.ts:84</span><span className={styles.chipOk}>Verified</span></div>
          <div className={styles.panelRow}><span>Retry loop has no backoff cap</span><span className={styles.panelRight}>src/api/client.ts:141</span><span className={styles.chipOk}>Verified</span></div>
          <div className={styles.panelRow}><span>Cache invalidation order unclear</span><span className={styles.panelRight}>src/cache/store.ts:57</span><span className={styles.chipMute}>Unverified</span></div>
        </div>
        <div className={styles.surfaceFooter}><span className={styles.statusDot} /> Public proof, Nov 2026: 13 PRs graded <span className={styles.footerDivider}>/</span> 117 findings <span className={styles.footerDivider}>/</span> 19.7% unverified, published <span className={styles.footerDivider}>/</span> 0 false “verified” labels <span className={styles.footerDivider}>/</span> <Link href="/verification/proof/">see the graded proof →</Link></div>
      </div>
    </div>
  );
}

function GovernanceSurface() {
  return (
    <div className={styles.heroSurface} aria-hidden="true">
      <div className={styles.surfaceTop}><span className={styles.surfaceMark}>S</span><span>Merge queue · main</span><span className={styles.surfaceState}>Rules enforced</span></div>
      <div className={styles.reportSurface}>
        <div className={styles.reportHeading}><span>BINDING RULES · KILL SWITCH · AUDIT LOG</span><strong>The queue merges only what the rules allow.</strong><p>Combined-tree checks and binding rules decide — and every decision is written to the audit log.</p></div>
        <div className={styles.panelRows}>
          <div className={styles.panelRow}><span>#131 Fix invoice rounding</span><span className={styles.panelRight}>combined tree green · bindings ok</span><span className={styles.chipOk}>Ready</span></div>
          <div className={styles.panelRow}><span>#132 Bump dependencies</span><span className={styles.panelRight}>combined tree green · bindings ok</span><span className={styles.chipOk}>Ready</span></div>
          <div className={styles.panelRow}><span>#133 Change payout schedule</span><span className={styles.panelRight}>held by rule: freeze window</span><span className={styles.chipHold}>Held</span></div>
        </div>
        <div className={styles.surfaceFooter}><span className={styles.statusDot} /> Every decision in the audit log <span className={styles.footerDivider}>/</span> Kill switch halts the queue instantly</div>
      </div>
    </div>
  );
}

function StudioSurface() {
  return (
    <div className={styles.heroSurface} aria-hidden="true">
      <div className={styles.surfaceTop}><span className={styles.surfaceMark}>S</span><span>Support triage workspace</span><span className={styles.surfaceState}>Saved locally</span></div>
      <div className={styles.surfaceBody}>
        <div className={styles.surfaceRail}><span className={styles.railActive}>01&nbsp; Projects</span><span>02&nbsp; Workflow Canvas</span><span>03&nbsp; Rule Inspector</span><span>04&nbsp; Scenario Lab</span><span>05&nbsp; Run Trace</span></div>
        <div className={styles.surfaceCanvas}>
          <div className={styles.surfaceCanvasHeader}><span>WORKFLOW CANVAS</span><span>Local-first model</span></div>
          <div className={styles.heroFlow}>
            <div className={styles.flowNode}><small>TRIGGER</small><strong>Incoming ticket</strong><span>Support request received</span></div>
            <div className={styles.flowConnector} aria-hidden="true" />
            <div className={styles.flowNode}><small>DECISION</small><strong>Urgency check</strong><span>Route by explicit rule</span></div>
            <div className={styles.flowConnector} aria-hidden="true" />
            <div className={`${styles.flowNode} ${styles.flowNodeAccent}`}><small>REVIEW</small><strong>Human approval</strong><span>Hold financial changes</span></div>
          </div>
          <div className={styles.surfaceFooter}><span className={styles.statusDot} /> Model only <span className={styles.footerDivider}>/</span> Nothing sent or executed</div>
        </div>
      </div>
    </div>
  );
}

export function InteractiveHero() {
  const [active, setActive] = useState(0);
  const experience = experiences[active];

  return (
    <section className={`${styles.hero} dark-island relative isolate overflow-hidden`} aria-labelledby="homepage-title">
      <div className={styles.heroGlow} aria-hidden="true" />
      <div className="relative mx-auto grid max-w-[1440px] gap-6 px-5 pb-20 pt-12 sm:gap-12 sm:px-8 sm:pt-24 lg:min-h-[770px] lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-10 lg:px-10 lg:pb-28 lg:pt-28">
        <div className="max-w-[670px]">
          <p className={styles.eyebrow} data-hero-line="" style={{ "--i": 0 } as React.CSSProperties}><span className={styles.eyebrowLine} /> RUNNERS · VERIFICATION · MERGE GOVERNANCE</p>
          <h1 id="homepage-title" className="mt-5 text-balance text-[clamp(2.65rem,5.6vw,6.5rem)] font-semibold leading-[0.99] tracking-[-0.07em] text-ink sm:mt-7" data-hero-line="" style={{ "--i": 1 } as React.CSSProperties}>CI minutes billed by the second. <span className={styles.heroAccent}>PRs verified against the real tree.</span></h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#b9c8db] sm:mt-8 sm:text-xl" data-hero-line="" style={{ "--i": 2 } as React.CSSProperties}>GitHub rounds every job up to the full minute — that round-up tax is in every CI bill. SolveLang meters runner minutes per second, and verifies AI-written PRs against the combined tree they land as, with the proof posted on the PR.</p>
          <div className="mt-6 flex flex-wrap items-center gap-4 sm:mt-9" data-hero-line="" style={{ "--i": 3 } as React.CSSProperties}>
            <Link href="/services/" className={styles.primaryButton}>Claim 300 Free Runner Minutes <span aria-hidden="true">↗</span></Link>
            <Link href="/verification/backtest/" className={styles.textLink}>Backtest Your Repo Free <span aria-hidden="true">↗</span></Link>
          </div>
          <div className={styles.heroBoundary} data-hero-line="" style={{ "--i": 4 } as React.CSSProperties}><span className={styles.statusDot} /> Public proof, Nov 2026: 13 real PRs graded · 117 findings · 19.7% unverified, published · 0 false “verified” labels · <Link href="/verification/proof/">see the graded proof →</Link></div>
        </div>
        <div className={styles.heroInteractive} data-hero-panel="">
          <div className={styles.experienceHeader}><span>CHOOSE AN EXPERIENCE</span><span>0{active + 1} / 04</span></div>
          <div className={styles.experienceTabs} aria-label="Choose a live Solve experience">
            {experiences.map((item, index) => <button key={item.id} type="button" className={index === active ? styles.experienceTabActive : styles.experienceTab} aria-pressed={index === active} onClick={() => setActive(index)}>{item.label}</button>)}
          </div>
          <div className={styles.experiencePanel} aria-live="polite" data-home-experience={experience.id}>
            <div className={styles.experienceCaption}><span>{experience.eyebrow}</span><span>PRODUCT SURFACE PREVIEW</span></div>
            <p className="sr-only">{experience.description}</p>
            {active === 0 ? <RunnerSurface /> : active === 1 ? <VerificationSurface /> : active === 2 ? <GovernanceSurface /> : <StudioSurface />}
            <Link href={experience.href} className={styles.experienceCta}>{experience.action} <span aria-hidden="true">↗</span></Link>
          </div>
          <p className={styles.heroPanelNote}>The previews above describe real public tools. Open one to interact with the actual product.</p>
        </div>
      </div>
    </section>
  );
}
