import type { Metadata } from "next";
import { alternatesForRoute } from "../../../i18n/seo";
import { LearnArticle } from "../LearnArticle";
import { learnBySlug } from "../learn-data";

const entry = learnBySlug("how-much-of-a-github-actions-bill-is-round-up");

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/learn/how-much-of-a-github-actions-bill-is-round-up/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: entry.title,
  description: entry.summary,
  alternates: alternatesForRoute("learn/how-much-of-a-github-actions-bill-is-round-up"),
};

export default function Page() {
  return <LearnArticle entry={entry} />;
}
