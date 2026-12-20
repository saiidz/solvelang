import type { Metadata } from "next";
import { alternatesForRoute } from "../../../i18n/seo";
import { LearnArticle } from "../LearnArticle";
import { learnBySlug } from "../learn-data";

const entry = learnBySlug("set-up-merge-governance");

export const metadata: Metadata = {
  title: entry.title,
  description: entry.summary,
  alternates: alternatesForRoute("learn/set-up-merge-governance"),
};

export default function Page() {
  return <LearnArticle entry={entry} />;
}
