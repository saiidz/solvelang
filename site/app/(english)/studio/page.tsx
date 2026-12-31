import type { Metadata } from "next";
import StudioApp from "../../studio/StudioApp";

export const metadata: Metadata = {
  alternates: { canonical: "https://www.solve-lang.com/studio/" },
  title: "Workflow Intelligence Studio",
  description: "Model, analyze, simulate, and export business workflows locally in your browser with deterministic SolveLang workflow intelligence.",
};

export default function StudioPage() {
  return <StudioApp />;
}
