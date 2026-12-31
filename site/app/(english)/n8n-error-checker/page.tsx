import type { Metadata } from "next";
import { PreflightLanding } from "../../components/PreflightLanding";
import { alternatesForRoute } from "../../i18n/seo";
export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/n8n-error-checker/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] }, title: "n8n Error Checker", description: "Check n8n workflow exports for missing error paths, disabled safeguards, and risky external calls.", alternates: alternatesForRoute("n8n-error-checker") };
export default function Page(){return <PreflightLanding eyebrow="n8n error checker" title="Find missing failure paths before users do." description="Check whether external calls, webhooks, and branches have enabled failure handling and deliberate outcomes." bullets={["Disabled error nodes do not count","Respond to Webhook is not an error handler","External-call warnings","Clear remediation guidance"]}/>;}
