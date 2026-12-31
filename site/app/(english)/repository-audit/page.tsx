import type { Metadata } from "next";
import { RepositoryAuditApp } from "../../repository-audit/RepositoryAuditApp";
export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/repository-audit/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Free Repository Audit and Codebase Inventory",
  description: "Upload a ZIP or TAR repository archive and receive a deterministic local inventory, duplicate and backup findings, technology detection, and downloadable evidence without executing repository code.",
  alternates: { canonical: "https://www.solve-lang.com/repository-audit/" },
};
export default function RepositoryAuditPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 text-center lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Repository Audit</p>
        <h1 className="mx-auto mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">See what is inside a repository before changing it.</h1>
        <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">Upload a repository archive and get a deterministic read-only inventory, architecture signals, duplicate and backup candidates, generated-output warnings, and downloadable evidence. The scan stays in your browser.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm text-muted"><span className="rounded-full border border-line bg-panel px-4 py-2">No account required</span><span className="rounded-full border border-line bg-panel px-4 py-2">Runs locally</span><span className="rounded-full border border-line bg-panel px-4 py-2">No code execution</span><span className="rounded-full border border-line bg-panel px-4 py-2">Evidence export</span></div>
      </section>
      <RepositoryAuditApp />
    </main>
  );
}
