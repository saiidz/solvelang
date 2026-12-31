import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/pr-clear/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "PR Clear — Read, Fix, Merge (preview) — SolveLang",
  description: "SolveLang PR Clear is a spec'd service in preview: every pull request read in full, scoped restore-only fixes, and merges only on recorded proof — tiered proof for ordinary changes, the full battery for payments, auth, and uploads/storage. Not bookable yet; no public price.",
  alternates: { canonical: "https://www.solve-lang.com/pr-clear/" },
};

const LEAD =
  "PR Clear is a spec'd SolveLang service, in preview: a reviewer reads every pull request in full, fixes what is scoped and provable, and merges only on recorded proof. It is not bookable yet, and there is no public price — pricing comes only after the true cost per run is measured. This page states exactly what the service is, what it will not do, and what is proven today.";

const SECTIONS: ReadonlyArray<{ id: string; heading: string; body: string }> = [
  {
    id: "pr-clear-read-heading",
    heading: "Read in full, first",
    body: "Every pull request is read in full: the diff, the touched files, and the repository's own rules. The anchors are recorded before any change: pull request, head SHA, base, file count, and whether the change touches the fence — payments, authentication, or uploads and storage.",
  },
  {
    id: "pr-clear-fix-heading",
    heading: "Scoped, restore-only fixes",
    body: "Fixes are scoped and restore-only: a fix restores intended behavior; it never changes a function, a design, or money behavior on the reviewer's own call. Fast local checks drive the fix loop — that speed is iteration speed, never the merge proof.",
  },
  {
    id: "pr-clear-merge-heading",
    heading: "Merged only on proof",
    body: "A merge happens only on proof. Ordinary changes land on tiered proof: the tests covering the change pass, the required gate is green on the current head, and the branch is conflict-free — with the full battery still running behind the landing. Fence code — payments, auth, uploads and storage — never merges without the full battery, finished green. No exceptions, at any price.",
  },
  {
    id: "pr-clear-not-zero-ci-heading",
    heading: "Not a zero-CI service",
    body: "PR Clear is not a zero-CI service. Zero-CI is the fix-loop speed, never the merge proof. The pairing is the opposite: fast local iteration, hard merge gate.",
  },
  {
    id: "pr-clear-verified-language-heading",
    heading: "What a result statement means",
    body: "When PR Clear reports a result, it names the check, the recorded environment, the recorded tree, and the recorded result. It never calls a change 'safe to merge' as a blanket claim — the merge proof statement follows the same discipline as SolveLang Verification's receipts.",
  },
  {
    id: "pr-clear-proven-heading",
    heading: "Proven today — and not yet proven",
    body: "Proven: this exact read-fix-merge discipline runs today on SolveLang's own repositories and queues, under the same gates described above. Not yet proven: the full battery cannot run on an arbitrary customer repository without setup, so the lead motion is backtest-first — the discipline is demonstrated on evidence before it is sold as execution on a new repository. PR Clear does not run on customer repositories today.",
  },
];

const STATUS_LINE =
  "Preview — spec'd offering. No public price. No checkout. No client outreach. If you want to be told when a pilot opens, write to hello@solve-lang.com.";

export default function PrClearPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 text-center lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang PR Clear — preview</p>
        <h1 className="mx-auto mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">Your PR queue, cleared — reviewed by Muse, merged only on proof.</h1>
        <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">{LEAD}</p>
      </section>

      <div className="mx-auto max-w-6xl px-6 pb-20 lg:px-8">
        <div className="grid gap-8">
          {SECTIONS.map((section) => (
            <section key={section.id} className="rounded-3xl border border-line bg-panel p-8 sm:p-10" aria-labelledby={section.id}>
              <h2 id={section.id} className="text-3xl font-bold">{section.heading}</h2>
              <p className="mt-4 max-w-4xl leading-7 text-body">{section.body}</p>
            </section>
          ))}
        </div>

        <section className="mt-10 rounded-3xl border border-line bg-panel p-8 sm:p-10" aria-labelledby="pr-clear-status-heading">
          <h2 id="pr-clear-status-heading" className="text-3xl font-bold">Status</h2>
          <p className="mt-4 max-w-4xl leading-7 text-body">{STATUS_LINE}</p>
        </section>
      </div>
    </main>
  );
}
