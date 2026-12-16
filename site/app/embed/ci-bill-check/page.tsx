import type { Metadata } from "next";
import { CiBillCheckApp } from "../../ci-bill-check/CiBillCheckApp";

export const metadata: Metadata = {
  title: "CI Bill Check — embed",
  description:
    "Embeddable SolveLang CI Bill Check: price a public GitHub repository's recent workflow runs two ways — per-minute rounding versus per-second metering.",
  robots: { index: false, follow: false },
};

export default function CiBillCheckEmbedPage() {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <CiBillCheckApp embed />
    </main>
  );
}
