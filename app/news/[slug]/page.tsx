import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findPublishedPost, listPublishedPosts } from "@/lib/backendStore";
import { absoluteUrl, contentFallbackImage, markdownToBlocks, postPath, productUrl } from "@/lib/content";
import SiteNav from "@/components/SiteNav";
import ContentImage from "@/components/ContentImage";
import { products, type ProductSlug } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await findPublishedPost("news", slug);
  if (!post) return {};
  return {
    title: post.seoTitle || post.title,
    description: post.seoDescription || post.excerpt,
    alternates: { canonical: absoluteUrl(postPath(post)) },
    openGraph: { title: post.title, description: post.excerpt, url: absoluteUrl(postPath(post)), images: [absoluteUrl(post.coverImage)], type: "article" },
    twitter: { card: "summary_large_image", title: post.title, description: post.excerpt, images: [absoluteUrl(post.coverImage)] },
  };
}

export default async function NewsDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await findPublishedPost("news", slug);
  if (!post) notFound();
  const [relatedPosts, related] = await Promise.all([
    listPublishedPosts("news").then((posts) => posts.filter((candidate) => candidate.id !== post.id && (candidate.category === post.category || candidate.tags.some((tag) => post.tags.includes(tag)))).slice(0, 3)),
    Promise.resolve((post.relatedProductSlugs || []).map((relatedSlug) => products[relatedSlug as ProductSlug]).filter(Boolean)),
  ]);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: post.title,
    description: post.seoDescription || post.excerpt,
    image: [absoluteUrl(post.coverImage)],
    datePublished: post.createdAt,
    dateModified: post.updatedAt,
    author: { "@type": "Organization", name: post.author || "COWIN" },
    publisher: { "@type": "Organization", name: "COWIN", url: absoluteUrl("/") },
    mainEntityOfPage: absoluteUrl(postPath(post)),
    citation: post.sourceUrl || post.canonicalSourceUrl,
    about: related.map((product) => product.name),
  };
  return (
    <main className="content-site">
      <SiteNav />
      <article className="article-shell">
        <nav className="breadcrumbs"><Link href="/">Home</Link><span>/</span><Link href="/news">News</Link><span>/</span><span>{post.title}</span></nav>
        <p className="eyebrow">{post.category}</p>
        <h1>{post.title}</h1>
        <p className="article-summary">{post.excerpt}</p>
        <div className="article-meta"><span>Published {post.publishDate}</span><span>Updated {post.updatedAt.slice(0, 10)}</span><span>By {post.author}</span></div>
        <ContentImage className="article-cover" src={post.coverImage} fallback={contentFallbackImage(post)} alt={post.imageAlt || post.title} eager />
        <section className="source-panel">
          <strong>Original source</strong>
          <p>{post.sourceName || post.source} · {post.sourcePublishedAt?.slice(0, 10) || "Source date recorded"}</p>
          {post.sourceUrl ? <a href={post.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">View original source</a> : null}
        </section>
        <section className="article-body">{markdownToBlocks(post.content).map((block, index) => block.type === "heading" ? <h2 key={index}>{block.text}</h2> : <p key={index}>{block.text}</p>)}</section>
        <section className="geo-panel"><h2>AI-readable summary</h2><p>{post.geoSummary || post.excerpt}</p></section>
        <section className="related-products"><h2>Related COWIN products</h2>{related.map((product) => <Link href={productUrl(product.slug)} key={product.slug}><strong>{product.name}</strong><span>{product.category}</span></Link>)}</section>
        {relatedPosts.length ? <section className="related-products related-reading"><h2>Continue reading</h2>{relatedPosts.map((item) => <Link href={postPath(item)} key={item.id}><strong>{item.title}</strong><span>{item.publishDate}</span></Link>)}</section> : null}
        {post.faq?.length ? <section className="faq-list"><h2>FAQ</h2>{post.faq.map((item) => <details key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</section> : null}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </article>
    </main>
  );
}
