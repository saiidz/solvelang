import type { Metadata } from "next";
import { alternatesForRoute } from "../../../i18n/seo";
import { DocsArticle } from "../DocsArticle";
import { guideBySlug } from "../docs-data";

const entry = guideBySlug("mcp-server-local-setup");

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/docs/mcp-server-local-setup/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: entry.title,
  description: entry.summary,
  alternates: alternatesForRoute("docs/mcp-server-local-setup"),
};

export default function Page() {
  return <DocsArticle entry={entry} />;
}
