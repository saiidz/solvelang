import type { Metadata } from "next";
import { alternatesForRoute } from "../../../i18n/seo";
import { LearnArticle } from "../LearnArticle";
import { learnBySlug } from "../learn-data";

const entry = learnBySlug("solvelang-mcp-server");

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/learn/solvelang-mcp-server/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: entry.title,
  description: entry.summary,
  alternates: alternatesForRoute("learn/solvelang-mcp-server"),
};

export default function Page() {
  return <LearnArticle entry={entry} />;
}
