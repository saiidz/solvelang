import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { brandFacts } from "../brandFacts";
import { JsonLd } from "../components/JsonLd";
import { LanguageSuggestion } from "../components/LanguageSuggestion";
import "../globals.css";
import { LegalFooter } from "../components/LegalFooter";
import { SiteHeader } from "../components/SiteHeader";
import { ThemeDeviceListener } from "../components/ThemeDeviceListener";
import { FirstTouchCapture } from "../attribution/FirstTouchCapture";
import { ToolPagesShell } from "../components/ToolPagesShell";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const title = "SolveLang: per-second GitHub Actions runner minutes (5,000/$20) + merge queue/governance that runs on your own runners";
const description = "SolveLang: per-second GitHub Actions runner minutes (5,000/$20) + merge queue/governance that runs on your own runners";
const socialImagePath = "/solvelang-social-preview.png";
export const metadata: Metadata = {
  metadataBase: new URL(brandFacts.canonicalDomain), applicationName: brandFacts.publicName,
  title: { default: title, template: "%s | SolveLang" }, description,
  keywords: ["GitHub Actions runner minutes", "per-second CI billing", "cheaper GitHub Actions runners", "merge queue", "merge governance", "self-hosted runners", "reduce CI bill"],
  // No title/description/url here: hardcoding them made every page share the
  // homepage og:title/og:url (live audit Dec 30 2026: og:url self on 2/105
  // sitemap pages). Next fills og:title/og:description from each page title/
  // description and og:url from its canonical.
  openGraph: { siteName: brandFacts.publicName, type: "website", images: [{ url: socialImagePath, width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  twitter: { card: "summary_large_image", images: [socialImagePath] },
};
const themePrePaintScript = `(function(){try{var t=window.localStorage.getItem("solvelang-theme");var r="dark";if(t==="light"||t==="dark"){r=t;}else if(window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches){r="light";}document.documentElement.setAttribute("data-theme",r);}catch(e){document.documentElement.setAttribute("data-theme","dark");}})();`;
const gtmDataLayerScript = `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`;
const clarityProjectId = "zm2iqwj9hv";
// Clarity session replay must never run on /account/* : those pages
// render issued API keys, MCP tokens, TOTP secrets and backup codes,
// and no masking attribute was present to keep them out of recordings.
// The loader itself refuses account paths (direct load); the account
// shell also carries data-clarity-mask for SPA navigation into it.
const clarityScript = `(function(c,l,a,r,i,t,y){if(/^\\/account(\\/|$)/.test(l.location.pathname))return;c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window, document, "clarity", "script", "${clarityProjectId}");`;
const organizationId = `${brandFacts.canonicalDomain}/#organization`;
const websiteId = `${brandFacts.canonicalDomain}/#website`;
const softwareId = `${brandFacts.canonicalDomain}/#software`;
const sourceId = `${brandFacts.canonicalDomain}/#source-code`;
const siteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": organizationId, name: brandFacts.publicName, alternateName: brandFacts.alternateNames, url: `${brandFacts.canonicalDomain}/`, logo: `${brandFacts.canonicalDomain}/solvelang-mark.svg`, email: brandFacts.contactInformation.email, description: brandFacts.shortDefinition, sameAs: brandFacts.officialSocialProfiles },
    { "@type": "BreadcrumbList", "@id": `${brandFacts.canonicalDomain}/#breadcrumb`, itemListElement: [{ "@type": "ListItem", position: 1, name: brandFacts.publicName, item: `${brandFacts.canonicalDomain}/` }] },
    { "@type": "WebSite", "@id": websiteId, name: brandFacts.publicName, alternateName: brandFacts.alternateNames, url: `${brandFacts.canonicalDomain}/`, description: brandFacts.shortDefinition, publisher: { "@id": organizationId } },
    { "@type": "SoftwareApplication", "@id": softwareId, name: brandFacts.publicName, url: `${brandFacts.canonicalDomain}/`, image: `${brandFacts.canonicalDomain}/solvelang-logo.svg`, applicationCategory: "BusinessApplication", applicationSubCategory: "Workflow language and analysis tooling", description: brandFacts.fullDescription, featureList: brandFacts.features, isAccessibleForFree: true, publisher: { "@id": organizationId }, sameAs: [brandFacts.officialSocialProfiles[0]] },
    { "@type": "SoftwareSourceCode", "@id": sourceId, name: "SolveLang source code", codeRepository: brandFacts.officialSocialProfiles[0], programmingLanguage: ["Rust", "TypeScript", "JavaScript"], runtimePlatform: "Rust CLI and web tooling", description: "Open-source source code for the versioned SolveLang language runtime, CLI, browser tooling, documentation, production API/account infrastructure, and experimental provider integrations.", license: "https://github.com/saiidz/solvelang/blob/main/LICENSE", targetProduct: { "@id": softwareId }, publisher: { "@id": organizationId } },
  ],
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr" data-theme="dark" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-TNDB6T9F" />
        <script dangerouslySetInnerHTML={{ __html: gtmDataLayerScript }} />
        <script dangerouslySetInnerHTML={{ __html: clarityScript }} />
        <style>{`html{background:#0a0e1a}`}</style>
        <script dangerouslySetInnerHTML={{ __html: themePrePaintScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-TNDB6T9F" height="0" width="0" style={{ display: "none", visibility: "hidden" }} /></noscript>
        <JsonLd id="site-json-ld" data={siteJsonLd} />
        <SiteHeader />
        <div id="site-content" tabIndex={-1} className="min-w-0 flex-1 scroll-mt-24 outline-none"><ToolPagesShell>{children}</ToolPagesShell></div>
        <LegalFooter />
        <LanguageSuggestion countryHintEndpoint="" />
        <ThemeDeviceListener />
        <FirstTouchCapture />
      </body>
    </html>
  );
}
