import type { Metadata } from "next";
import { alternatesForRoute } from "../../../i18n/seo";
import { LearnArticle } from "../LearnArticle";
import { learnBySlug } from "../learn-data";

const entry = learnBySlug("github-merge-queue-vs-mergify-vs-solvelang");

export const metadata: Metadata = {
  title: entry.title,
  description: entry.summary,
  alternates: alternatesForRoute("learn/github-merge-queue-vs-mergify-vs-solvelang"),
};

export default function Page() {
  return <LearnArticle entry={entry} />;
}
