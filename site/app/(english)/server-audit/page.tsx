import type { Metadata } from "next";
import ServerAuditApp from "../../server-audit/ServerAuditApp";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/server-audit/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  alternates: { canonical: "https://www.solve-lang.com/server-audit/" },
  title: "Server Audit",
  description: "Analyze a redacted, read-only server posture snapshot locally in your browser with deterministic operational and security checks.",
};

export default function ServerAuditPage() {
  return <ServerAuditApp />;
}
