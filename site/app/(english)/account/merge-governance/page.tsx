import type { Metadata } from "next";
import Link from "next/link";
import RedirectToLiveCenter from "@/app/account/merge-governance/RedirectToLiveCenter";

export const metadata: Metadata = {
  title: "Merge Governance — SolveLang account",
  description:
    "Merge Governance now lives in the Live Center: connect GitHub, pick the repositories to govern, enable merge governance with one click, and work your queue, statistics, and seats from one home.",
  robots: { index: false, follow: false },
};

// The standalone Merge Governance page moved into the Live Center
// (owner order Dec 21, 2026). This route stays as a door so every
// existing link keeps working.
export default function Page() {
  return (
    <main className="min-h-screen bg-canvas px-6 py-16 text-ink">
      <RedirectToLiveCenter />
      <meta httpEquiv="refresh" content="0; url=/account/live-center/" />
      <section className="mx-auto max-w-4xl rounded-3xl border bg-panel p-8 sm:p-12">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
          Merge Governance
        </p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight">
          Merge Governance now lives in the Live Center
        </h1>
        <p className="mt-5 leading-7 text-body">
          Your queue, statistics, configuration, and seats are all in the Live Center now — one
          home instead of its own page. You are being redirected automatically.
        </p>
        <Link
          className="mt-8 inline-flex rounded-xl bg-canvas px-5 py-3 font-semibold text-ink hover:bg-panel-alt"
          href="/account/live-center/"
        >
          Open the Live Center
        </Link>
      </section>
    </main>
  );
}
