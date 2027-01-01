import { brandFacts } from "../brandFacts";

// Product nodes moved out of the sitewide layout graph (Jan 1 2027):
// rendered only on pricing/services/process-solution/ai-code-verification
// so unrelated pages stop carrying merchant-listing warnings.
// Prices/offers verbatim from the previous sitewide nodes.
// No aggregateRating/review: none exist yet, never invent them.
const organizationId = `${brandFacts.canonicalDomain}/#organization`;
const priceValidUntil = "2027-12-18";
const productImage = `${brandFacts.canonicalDomain}/solvelang-social-preview.png`;
const merchantReturnPolicy = { "@type": "MerchantReturnPolicy", returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted", merchantReturnLink: `${brandFacts.canonicalDomain}/refund-policy/` };

export const runnerMinutesProduct = { "@type": "Product", "@id": `${brandFacts.canonicalDomain}/#runner-minutes`, name: "SolveLang Runner Minutes", description: "Prepaid GitHub Actions runner minutes on fresh Linux machines, metered per second from each job's own start and finish. Prices include tax.", image: productImage, hasMerchantReturnPolicy: merchantReturnPolicy, brand: { "@id": organizationId }, url: `${brandFacts.canonicalDomain}/services/`, offers: [
  { "@type": "Offer", name: "5,000 Standard runner minutes", price: "20", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, url: `${brandFacts.canonicalDomain}/services/` },
  { "@type": "Offer", name: "25,000 Standard runner minutes", price: "100", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, url: `${brandFacts.canonicalDomain}/services/` },
  { "@type": "Offer", name: "100,000 Standard runner minutes", price: "400", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, url: `${brandFacts.canonicalDomain}/services/` },
] };

export const verificationProduct = { "@type": "Product", "@id": `${brandFacts.canonicalDomain}/#verification`, name: "SolveLang Verification", description: "Graded verification of pull requests against the combined tree they land as, with proof posted on the PR. Free for public repositories.", image: productImage, hasMerchantReturnPolicy: merchantReturnPolicy, brand: { "@id": organizationId }, url: `${brandFacts.canonicalDomain}/ai-code-verification/`, offers: [
  { "@type": "Offer", name: "Verification Pilot", price: "900", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "One-time pilot, up to 200 PR checks.", url: `${brandFacts.canonicalDomain}/ai-code-verification/` },
  { "@type": "Offer", name: "Verification Starter", price: "100", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per month.", url: `${brandFacts.canonicalDomain}/ai-code-verification/` },
  { "@type": "Offer", name: "Verification Team", price: "200", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per month.", url: `${brandFacts.canonicalDomain}/ai-code-verification/` },
  { "@type": "Offer", name: "Verification Scale", price: "400", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per month.", url: `${brandFacts.canonicalDomain}/ai-code-verification/` },
] };

export const mergeGovernanceProduct = { "@type": "Product", "@id": `${brandFacts.canonicalDomain}/#merge-governance`, name: "SolveLang Merge Governance (Process Solution)", description: "Governed merge automation for GitHub pull-request queues: combined-tree checks, binding rules, kill switches, and a decision audit log.", image: productImage, hasMerchantReturnPolicy: merchantReturnPolicy, brand: { "@id": organizationId }, url: `${brandFacts.canonicalDomain}/process-solution/`, offers: [
  { "@type": "Offer", name: "Merge Governance Indie", price: "19", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per developer per month (monthly only).", url: `${brandFacts.canonicalDomain}/process-solution/` },
  { "@type": "Offer", name: "Merge Governance Regular", price: "20", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per developer per month; $240 per year.", url: `${brandFacts.canonicalDomain}/process-solution/` },
  { "@type": "Offer", name: "Merge Governance Plus", price: "50", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per developer per month; $600 per year.", url: `${brandFacts.canonicalDomain}/process-solution/` },
] };

export const teamContextProduct = { "@type": "Product", "@id": `${brandFacts.canonicalDomain}/#team-context`, name: "SolveLang Team Context", description: "A shared, versioned context index for a team's repositories, read by AI coding tools before they write code.", image: productImage, hasMerchantReturnPolicy: merchantReturnPolicy, brand: { "@id": organizationId }, url: `${brandFacts.canonicalDomain}/services/`, offers: [
  { "@type": "Offer", name: "Team Context seat", price: "8", priceCurrency: "USD", availability: "https://schema.org/InStock", priceValidUntil, description: "Per active seat per month.", url: `${brandFacts.canonicalDomain}/services/` },
] };

export const allProductsJsonLd = {
  "@context": "https://schema.org",
  "@graph": [runnerMinutesProduct, verificationProduct, mergeGovernanceProduct, teamContextProduct],
};
export function productJsonLd(product: unknown) {
  return { "@context": "https://schema.org", "@graph": [product] };
}
