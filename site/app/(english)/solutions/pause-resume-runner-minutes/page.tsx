import type { Metadata } from "next";
import { alternatesForRoute } from "../../../i18n/seo";
import { SolutionArticle } from "../SolutionArticle";
import { solutionBySlug } from "../solutions-data";

const entry = solutionBySlug("pause-resume-runner-minutes");

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/solutions/pause-resume-runner-minutes/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: entry.title,
  description: entry.summary,
  alternates: alternatesForRoute("solutions/pause-resume-runner-minutes"),
};

export default function Page() {
  return <SolutionArticle entry={entry} />;
}
