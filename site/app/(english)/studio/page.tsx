import type { Metadata } from "next";
import StudioApp from "../../studio/StudioApp";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/studio/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  alternates: { canonical: "https://www.solve-lang.com/studio/" },
  title: "Workflow Intelligence Studio",
  description: "Model, analyze, simulate, and export business workflows locally in your browser with deterministic SolveLang workflow intelligence.",
};

export default function StudioPage() {
  return <StudioApp />;
}
