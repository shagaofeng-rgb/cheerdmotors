import { EditorialArticle } from "@/components/EditorialPages";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findPublishedPost, listPublicPostSummaries } from "@/lib/backendStore";
import { absoluteUrl, adjacentReading, postPath } from "@/lib/content";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";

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
  const relatedSlugs = new Set(post.relatedProductSlugs || []);
  const [relatedPosts, related] = await Promise.all([
    listPublicPostSummaries("news").then((posts) => adjacentReading(post, posts)),
    relatedSlugs.size ? listStorefrontProducts().then((products) => products.filter(({ slug: productSlug }) => relatedSlugs.has(productSlug))) : [],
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
  return <EditorialArticle post={post} related={related} relatedPosts={relatedPosts} structuredData={<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />} />;
}
