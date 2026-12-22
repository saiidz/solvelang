import type { Metadata } from "next";
import { alternatesForRoute } from "../../../i18n/seo";
import { LearnArticle } from "../LearnArticle";
import { learnBySlug } from "../learn-data";

const entry = learnBySlug("solvelang-mcp-server");

export const metadata: Metadata = {
  title: entry.title,
  description: entry.summary,
  alternates: alternatesForRoute("learn/solvelang-mcp-server"),
};

export default function Page() {
  return <LearnArticle entry={entry} />;
}
