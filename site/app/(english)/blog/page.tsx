import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "../../components/JsonLd";
import { blogPosts } from "../../blog/posts";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/blog/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "SolveLang Blog — CI, Runners, and Reviewing AI-Written Code",
  description:
    "Straight answers to the questions developers actually ask about CI costs, flaky tests, self-hosted runners, MCP, and reviewing AI-generated code — with the studies and the math named.",
  alternates: { canonical: "https://www.solve-lang.com/blog/" },
};

const blogJsonLd = {
  "@context": "https://schema.org",
  "@type": "Blog",
  "@id": "https://www.solve-lang.com/blog/#blog",
  name: "SolveLang Blog",
  url: "https://www.solve-lang.com/blog/",
  inLanguage: "en",
  blogPost: blogPosts.map((post) => ({
    "@type": "BlogPosting",
    headline: post.title,
    url: `https://www.solve-lang.com/blog/${post.slug}/`,
    datePublished: post.datePublished,
  })),
};

export default function BlogIndexPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <JsonLd id="blog-index-json-ld" data={blogJsonLd} />
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang Blog</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">
          Answers to the questions developers actually ask.
        </h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">
          CI costs, flaky tests, runner economics, MCP setup, and reviewing AI-written code — each post answers one
          searched question straight, names its sources, and shows the math where there is math to show.
        </p>
        <div className="mt-12 grid gap-6 sm:grid-cols-2">
          {blogPosts.map((post) => (
            <article key={post.slug} className="rounded-2xl border border-line bg-panel p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{post.category}</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">
                <Link href={`/blog/${post.slug}/`} className="hover:text-accent">
                  {post.title}
                </Link>
              </h2>
              <p className="mt-3 leading-7 text-muted">{post.description}</p>
              <p className="mt-4 text-sm text-muted">
                <time dateTime={post.datePublished}>{post.datePublished}</time>
                {" · "}
                <Link href={`/blog/${post.slug}/`} className="font-semibold text-accent">
                  Read the answer
                </Link>
              </p>
            </article>
          ))}
        </div>
        <p className="mt-12 max-w-3xl leading-7 text-muted">
          Prefer the feed? Subscribe via <a href="/blog/feed.xml" className="font-semibold text-accent">RSS</a>.
        </p>
      </section>
    </main>
  );
}
