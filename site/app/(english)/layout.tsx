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
// Merchant-listing fields (GSC fix, Dec 18, 2026): every Product
// carries the real brand image and the truthful prepaid return
// position; every Offer carries the maintained price-valid date
// (renewed at each pricing review). No shipping fields: these are
// digital services.
const priceValidUntil = "2027-12-18";
const productImage = `${brandFacts.canonicalDomain}${socialImagePath}`;
const merchantReturnPolicy = { "@type": "MerchantReturnPolicy", returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted", merchantReturnLink: `${brandFacts.canonicalDomain}/refund-policy/` };
const siteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": organizationId, name: brandFacts.publicName, alternateName: brandFacts.alternateNames, url: `${brandFacts.canonicalDomain}/`, logo: `${brandFacts.canonicalDomain}/solvelang-mark.svg`, email: brandFacts.contactInformation.email, description: brandFacts.shortDefinition, sameAs: brandFacts.officialSocialProfiles },
    { "@type": "BreadcrumbList", "@id": `${brandFacts.canonicalDomain}/#breadcrumb`, itemListElement: [{ "@type": "ListItem", position: 1, name: brandFacts.publicName, item: `${brandFacts.canonicalDomain}/` }] },
    { "@type": "WebSite", "@id": websiteId, name: brandFacts.publicName, alternateName: brandFacts.alternateNames, url: `${brandFacts.canonicalDomain}/`, description: brandFacts.shortDefinition, publisher: { "@id": organizationId } },
    { "@type": "SoftwareApplication", "@id": softwareId, name: brandFacts.publicName, url: `${brandFacts.canonicalDomain}/`, image: `${brandFacts.canonicalDomain}/solvelang-logo.svg`, applicationCategory: "BusinessApplication", applicationSubCategory: "Workflow language and analysis tooling", description: brandFacts.fullDescription, featureList: brandFacts.features, isAccessibleForFree: true, publisher: { "@id": organizationId }, sameAs: [brandFacts.officialSocialProfiles[0]] },
    { "@type": "Product", "@id": `${brandFacts.canonicalDomain}/#runner-minutes`, name: "SolveLang Runner Minutes", description: "Prepaid GitHub Actions runner minutes on fresh Linux machines, metered per second from each job's own start and finish. Prices include tax.", image: productImage, hasMerchantReturnPolicy: merchantReturnPolicy, brand: { "@id": organizationId }, url: `${brandFacts.canonicalDomain}/services/`, offers: [
      { "@type": "Offer", name: "5,000 Standard runner minutes", price: "20", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, url: `${brandFacts.canonicalDomain}/services/` },
      { "@type": "Offer", name: "25,000 Standard runner minutes", price: "100", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, url: `${brandFacts.canonicalDomain}/services/` },
      { "@type": "Offer", name: "100,000 Standard runner minutes", price: "400", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, url: `${brandFacts.canonicalDomain}/services/` },
    ] },
    { "@type": "Product", "@id": `${brandFacts.canonicalDomain}/#verification`, name: "SolveLang Verification", description: "Graded verification of pull requests against the combined tree they land as, with proof posted on the PR. Free for public repositories.", image: productImage, hasMerchantReturnPolicy: merchantReturnPolicy, brand: { "@id": organizationId }, url: `${brandFacts.canonicalDomain}/ai-code-verification/`, offers: [
      { "@type": "Offer", name: "Verification Pilot", price: "900", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "One-time pilot, up to 200 PR checks.", url: `${brandFacts.canonicalDomain}/ai-code-verification/` },
      { "@type": "Offer", name: "Verification Starter", price: "100", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per month.", url: `${brandFacts.canonicalDomain}/ai-code-verification/` },
      { "@type": "Offer", name: "Verification Team", price: "200", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per month.", url: `${brandFacts.canonicalDomain}/ai-code-verification/` },
      { "@type": "Offer", name: "Verification Scale", price: "400", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per month.", url: `${brandFacts.canonicalDomain}/ai-code-verification/` },
    ] },
    { "@type": "Product", "@id": `${brandFacts.canonicalDomain}/#merge-governance`, name: "SolveLang Merge Governance (Process Solution)", description: "Governed merge automation for GitHub pull-request queues: combined-tree checks, binding rules, kill switches, and a decision audit log.", image: productImage, hasMerchantReturnPolicy: merchantReturnPolicy, brand: { "@id": organizationId }, url: `${brandFacts.canonicalDomain}/process-solution/`, offers: [
      { "@type": "Offer", name: "Merge Governance Indie", price: "19", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per developer per month (monthly only).", url: `${brandFacts.canonicalDomain}/process-solution/` },
      { "@type": "Offer", name: "Merge Governance Regular", price: "20", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per developer per month; $240 per year.", url: `${brandFacts.canonicalDomain}/process-solution/` },
      { "@type": "Offer", name: "Merge Governance Plus", price: "50", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per developer per month; $600 per year.", url: `${brandFacts.canonicalDomain}/process-solution/` },
    ] },
    { "@type": "Product", "@id": `${brandFacts.canonicalDomain}/#team-context`, name: "SolveLang Team Context", description: "A shared, versioned context index for a team's repositories, read by AI coding tools before they write code.", image: productImage, hasMerchantReturnPolicy: merchantReturnPolicy, brand: { "@id": organizationId }, url: `${brandFacts.canonicalDomain}/services/`, offers: [
      { "@type": "Offer", name: "Team Context seat", price: "8", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per active seat per month.", url: `${brandFacts.canonicalDomain}/services/` },
    ] },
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
