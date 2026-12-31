import type { Metadata } from "next";
import LandingPage from "../components/homepage/LandingPage";
import { alternatesForRoute } from "../i18n/seo";

const homeTitle =
  "SolveLang: per-second GitHub Actions runner minutes (5,000/$20) + merge queue/governance that runs on your own runners";
const homeDescription =
  "SolveLang: per-second GitHub Actions runner minutes (5,000/$20) + merge queue/governance that runs on your own runners";

export const metadata: Metadata = {
  title: {
    absolute: homeTitle,
  },
  description: homeDescription,
  alternates: alternatesForRoute(""),
  openGraph: {
    url: "https://www.solve-lang.com/",
    title: homeTitle,
    description: homeDescription,
    images: [
      {
        url: "/solvelang-social-preview.png",
        width: 1200,
        height: 630,
        alt: "SolveLang — Understand first. Automate second.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: homeTitle,
    description: homeDescription,
    images: ["/solvelang-social-preview.png"],
  },
};

export default function HomePage() {
  return <LandingPage />;
}
