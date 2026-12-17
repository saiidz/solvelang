import type { Metadata } from "next";
import Link from "next/link";
import RedirectToRefundPolicy from "./RedirectToRefundPolicy";

export const metadata: Metadata = {
  title: "SolveLang Refund Policy",
  description: "SolveLang refund terms, eligibility, and consumer information live on the Refund Policy page.",
  alternates: { canonical: "https://www.solve-lang.com/refund-policy/" },
  robots: { index: false, follow: true },
};

export default function RefundsPage() {
  return (
    <main className="min-h-screen bg-canvas px-6 py-16 text-ink">
      <RedirectToRefundPolicy />
      <meta httpEquiv="refresh" content="0; url=/refund-policy/" />
      <section className="mx-auto max-w-4xl rounded-3xl border bg-panel p-8 sm:p-12">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">SolveLang refunds</p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight">Refund policy has moved</h1>
        <p className="mt-5 leading-7 text-body">SolveLang refund terms, eligibility, and consumer information now live on the Refund Policy page. You should be redirected automatically.</p>
        <Link className="mt-8 inline-flex rounded-xl bg-canvas px-5 py-3 font-semibold text-ink hover:bg-panel-alt" href="/refund-policy/">Read the refund policy</Link>
      </section>
    </main>
  );
}
