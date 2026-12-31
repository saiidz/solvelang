import type { Metadata } from "next";
import { WorkflowPreflight } from "../../check/WorkflowPreflight";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/check/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  alternates: { canonical: "https://www.solve-lang.com/check/" },
  title: "Free n8n Workflow Validator and Preflight",
  description: "Upload an exported n8n workflow and receive an automated deterministic preflight score, risk findings, and downloadable evidence without sending workflow data to a server.",
};
export default function WorkflowCheckPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 text-center lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Workflow Preflight</p>
        <h1 className="mx-auto mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Check an n8n workflow before it reaches production.</h1>
        <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">Upload workflow JSON and get an immediate deterministic scan for missing paths, unsafe execution signals, absent human review, and weak failure handling. No call and no manual delivery.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm text-muted"><span className="rounded-full border border-line bg-panel px-4 py-2">No account required</span><span className="rounded-full border border-line bg-panel px-4 py-2">Runs locally</span><span className="rounded-full border border-line bg-panel px-4 py-2">Deterministic findings</span></div>
      </section>
      <WorkflowPreflight />
    </main>
  );
}
