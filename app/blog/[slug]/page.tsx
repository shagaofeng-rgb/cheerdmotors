import { EditorialArticle } from "@/components/EditorialPages";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findPublishedPost, listPublicPostSummaries } from "@/lib/backendStore";
import { absoluteUrl, adjacentReading, isDuplicateBlogPost, postPath, uniquePostSeoTitle } from "@/lib/content";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await findPublishedPost("blog", slug);
  if (!post) return {};
  const posts = await listPublicPostSummaries("blog");
  return { title: uniquePostSeoTitle(post, posts), description: post.seoDescription || post.excerpt, alternates: { canonical: absoluteUrl(postPath(post)) }, robots: isDuplicateBlogPost(post, posts) ? { index: false, follow: true } : { index: true, follow: true }, openGraph: { title: post.title, description: post.excerpt, images: [absoluteUrl(post.coverImage)], type: "article" } };
}

export default async function BlogDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await findPublishedPost("blog", slug);
  if (!post) notFound();
  const relatedSlugs = new Set(post.relatedProductSlugs?.length ? post.relatedProductSlugs : ["xceed"]);
  const [relatedPosts, related] = await Promise.all([
    listPublicPostSummaries("blog").then((posts) => adjacentReading(post, posts)),
    listStorefrontProducts().then((products) => products.filter(({ slug: productSlug }) => relatedSlugs.has(productSlug))),
  ]);
  const jsonLd = { "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.seoDescription || post.excerpt, image: [absoluteUrl(post.coverImage)], datePublished: post.createdAt, dateModified: post.updatedAt, author: { "@type": "Organization", name: post.author || "COWIN" }, publisher: { "@type": "Organization", name: "COWIN", url: absoluteUrl("/") }, mainEntityOfPage: absoluteUrl(postPath(post)), about: related.map((product) => product.name) };
  return <EditorialArticle post={post} related={related} relatedPosts={relatedPosts} structuredData={<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />} />;
}
