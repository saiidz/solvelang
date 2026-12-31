import type { Metadata } from "next";
import Link from "next/link";
import { alternatesForRoute } from "../../i18n/seo";
import { learnGuides } from "./learn-data";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/learn/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "Learn",
  description:
    "SolveLang learn guides, organised by the question you would type: what a merge queue is, how to reduce GitHub Actions costs, whether to self-host runners, how the queues compare, how to set Merge Governance up, and how to review AI-generated code.",
  alternates: alternatesForRoute("learn"),
};

export default function LearnIndexPage() {
  return (
    <main className="min-h-screen bg-panel text-ink">
      <section className="mx-auto max-w-4xl px-6 py-20">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">Learn</p>
        <h1 className="mt-4 text-4xl font-semibold">Start from the question you have</h1>
        <p className="mt-5 text-lg leading-8 text-muted">
          Every guide below opens with the answer, carries the table or the copy-paste setup where that is the point,
          is dated, and states its honest limits on the page. Prices are our published prices or each vendor&apos;s own
          pricing page, re-read on the date the guide says.
        </p>
        <div className="mt-10 space-y-5">
          {learnGuides.map((entry) => (
            <section key={entry.slug} className="rounded-2xl border border-line p-6">
              <h2 className="text-xl font-semibold">
                <Link className="text-accent underline" href={`/learn/${entry.slug}/`}>
                  {entry.question}
                </Link>
              </h2>
              <p className="mt-3 leading-7 text-muted">{entry.summary}</p>
              <p className="mt-2 text-sm text-muted">Updated {entry.updated}</p>
            </section>
          ))}
        </div>
        <p className="mt-10 leading-7 text-muted">
          Looking for product documentation instead? The{" "}
          <Link className="font-semibold text-accent underline" href="/docs/">
            documentation hub
          </Link>{" "}
          covers setup and reference, and the{" "}
          <Link className="font-semibold text-accent underline" href="/merge-queue-alternatives/">
            merge queue comparison
          </Link>{" "}
          puts the queues side by side. Still stuck? Email{" "}
          <a className="font-semibold text-accent underline" href="mailto:hello@solve-lang.com">
            hello@solve-lang.com
          </a>
          .
        </p>
      </section>
    </main>
  );
}
