import type { Metadata } from 'next';

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/run/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  alternates: { canonical: "https://www.solve-lang.com/run/" },
  title: "Browser Preview",
  description:
    "Try the browser-safe SolveLang preview for simple workflow scripts. It runs locally in the browser and does not call a server.",
};

export default function RunLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
