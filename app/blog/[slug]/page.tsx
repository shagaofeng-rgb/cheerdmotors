import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findPublishedPost, listPublishedPosts } from "@/lib/backendStore";
import { absoluteUrl, contentFallbackImage, isDuplicateBlogPost, markdownToBlocks, postPath, productUrl } from "@/lib/content";
import SiteNav from "@/components/SiteNav";
import ContentImage from "@/components/ContentImage";
import { products, type ProductSlug } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await findPublishedPost("blog", slug);
  if (!post) return {};
  const posts = await listPublishedPosts("blog");
  return { title: post.seoTitle || post.title, description: post.seoDescription || post.excerpt, alternates: { canonical: absoluteUrl(postPath(post)) }, robots: isDuplicateBlogPost(post, posts) ? { index: false, follow: true } : { index: true, follow: true }, openGraph: { title: post.title, description: post.excerpt, images: [absoluteUrl(post.coverImage)], type: "article" } };
}

export default async function BlogDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await findPublishedPost("blog", slug);
  if (!post) notFound();
  const [relatedPosts, related] = await Promise.all([
    listPublishedPosts("blog").then((posts) => posts.filter((candidate) => candidate.id !== post.id && (candidate.category === post.category || candidate.tags.some((tag) => post.tags.includes(tag)))).slice(0, 3)),
    Promise.resolve((post.relatedProductSlugs?.length ? post.relatedProductSlugs : ["xceed"]).map((relatedSlug) => products[relatedSlug as ProductSlug]).filter(Boolean)),
  ]);
  const jsonLd = { "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.seoDescription || post.excerpt, image: [absoluteUrl(post.coverImage)], datePublished: post.createdAt, dateModified: post.updatedAt, author: { "@type": "Organization", name: post.author || "COWIN" }, publisher: { "@type": "Organization", name: "COWIN", url: absoluteUrl("/") }, mainEntityOfPage: absoluteUrl(postPath(post)), about: related.map((product) => product.name) };
  return (
    <main className="content-site">
      <SiteNav />
      <article className="article-shell">
        <nav className="breadcrumbs"><Link href="/">Home</Link><span>/</span><Link href="/blog">Blog</Link><span>/</span><span>{post.title}</span></nav>
        <p className="eyebrow">{post.category}</p><h1>{post.title}</h1><p className="article-summary">{post.excerpt}</p>
        <ContentImage className="article-cover" src={post.coverImage} fallback={contentFallbackImage(post)} alt={post.imageAlt || post.title} eager />
        <section className="article-body">{markdownToBlocks(post.content).map((block, index) => block.type === "heading" ? <h2 key={index}>{block.text}</h2> : <p key={index}>{block.text}</p>)}</section>
        <section className="related-products"><h2>Related COWIN products</h2>{related.map((product) => <Link href={productUrl(product.slug)} key={product.slug}><strong>{product.name}</strong><span>{product.category}</span></Link>)}</section>
        {relatedPosts.length ? <section className="related-products related-reading"><h2>Continue reading</h2>{relatedPosts.map((item) => <Link href={postPath(item)} key={item.id}><strong>{item.title}</strong><span>{item.publishDate}</span></Link>)}</section> : null}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </article>
    </main>
  );
}
