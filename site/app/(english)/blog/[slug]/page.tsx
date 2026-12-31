import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "../../../components/JsonLd";
import { blogPosts, getBlogPost } from "../../../blog/posts";

export function generateStaticParams() {
  return blogPosts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) return {};
  return {
    title: `${post.title} — SolveLang Blog`,
    description: post.description,
    alternates: { canonical: `https://www.solve-lang.com/blog/${post.slug}/` },
    openGraph: { siteName: "SolveLang", type: "article", url: `https://www.solve-lang.com/blog/${post.slug}/`, images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `https://www.solve-lang.com/blog/${post.slug}/#article`,
    headline: post.title,
    description: post.description,
    url: `https://www.solve-lang.com/blog/${post.slug}/`,
    datePublished: post.datePublished,
    dateModified: post.dateModified,
    inLanguage: "en",
    author: { "@type": "Organization", name: "SolveLang", url: "https://www.solve-lang.com/" },
    publisher: { "@type": "Organization", name: "SolveLang", url: "https://www.solve-lang.com/" },
    mainEntityOfPage: `https://www.solve-lang.com/blog/${post.slug}/`,
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `https://www.solve-lang.com/blog/${post.slug}/#faq`,
    mainEntity: post.faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <JsonLd id={`blog-${post.slug}-article-json-ld`} data={articleJsonLd} />
      <JsonLd id={`blog-${post.slug}-faq-json-ld`} data={faqJsonLd} />
      <article className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">
          <Link href="/blog/" className="hover:text-accent">SolveLang Blog</Link>
          {" · "}
          {post.category}
        </p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">{post.title}</h1>
        <p className="mt-4 text-sm text-muted">
          Published <time dateTime={post.datePublished}>{post.datePublished}</time>
          {post.dateModified !== post.datePublished ? (
            <>
              {" · Updated "}
              <time dateTime={post.dateModified}>{post.dateModified}</time>
            </>
          ) : null}
        </p>
        {post.intro.map((paragraph) => (
          <p key={paragraph.slice(0, 32)} className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">
            {paragraph}
          </p>
        ))}
        {post.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="mt-4 max-w-3xl leading-7 text-muted">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        {post.ladder ? (
          <section>
            <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">{post.ladder.heading}</h2>
            {post.ladder.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="mt-4 max-w-3xl leading-7 text-muted">
                {paragraph}
              </p>
            ))}
            <p className="mt-6">
              <Link href={post.ladder.href} className="font-semibold text-accent underline">
                {post.ladder.linkLabel}
              </Link>
            </p>
          </section>
        ) : null}
        {post.related?.length ? (
          <div className="mt-10">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">Related reading</p>
            <ul className="mt-3 space-y-2">
              {post.related.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="font-semibold text-accent underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <aside className="mt-12 max-w-3xl rounded-3xl border border-line bg-panel p-6 sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">{post.cta.eyebrow}</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">{post.cta.heading}</h2>
          <p className="mt-3 leading-7 text-muted">{post.cta.body}</p>
          <p className="mt-6">
            <Link href={post.cta.href} className="inline-block rounded-lg bg-accent-solid px-5 py-3 font-semibold text-on-accent">
              {post.cta.linkLabel}
            </Link>
          </p>
        </aside>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Questions, answered briefly</h2>
        {post.faq.map((item) => (
          <div key={item.question} className="mt-6 max-w-3xl">
            <h3 className="font-semibold text-ink">{item.question}</h3>
            <p className="mt-2 leading-7 text-muted">{item.answer}</p>
          </div>
        ))}
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Sources</h2>
        <ul className="mt-4 max-w-3xl list-disc pl-6 leading-7 text-muted">
          {post.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} className="font-semibold text-accent" target="_blank" rel="noreferrer">
                {source.label}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-12 max-w-3xl leading-7 text-muted">
          <Link href="/blog/" className="font-semibold text-accent">More answers on the SolveLang blog</Link>
        </p>
      </article>
    </main>
  );
}
