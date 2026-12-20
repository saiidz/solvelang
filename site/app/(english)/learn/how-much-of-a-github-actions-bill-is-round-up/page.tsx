import type { Metadata } from "next";
import { alternatesForRoute } from "../../../i18n/seo";
import { LearnArticle } from "../LearnArticle";
import { learnBySlug } from "../learn-data";

const entry = learnBySlug("how-much-of-a-github-actions-bill-is-round-up");

export const metadata: Metadata = {
  title: entry.title,
  description: entry.summary,
  alternates: alternatesForRoute("learn/how-much-of-a-github-actions-bill-is-round-up"),
};

export default function Page() {
  return <LearnArticle entry={entry} />;
}
