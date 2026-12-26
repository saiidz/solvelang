import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const privatePaths = ["/account", "/admin", "/api/", "/checkout", "/success"];

const searchCrawlers = [
  "Googlebot",
  "bingbot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
];

// Owner decision settled 2026-12-02: public pages explicitly ALLOW both
// search bots and model-training bots. Training peers below are the
// documented model-training crawlers alongside GPTBot and ClaudeBot.
const aiCrawlers = [
  "GPTBot",
  "ClaudeBot",
  "CCBot",
  "Applebot-Extended",
  "Bytespider",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: privatePaths,
      },
      ...[...searchCrawlers, ...aiCrawlers].map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: privatePaths,
      })),
    ],
    sitemap: "https://www.solve-lang.com/sitemap.xml",
    host: "https://www.solve-lang.com",
  };
}
