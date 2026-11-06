import { products, productSlugs, type ProductSlug } from "@/lib/site";
import type { ContentPost } from "@/lib/backendStore";
import { decodeHtmlEntities } from "@/lib/text";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || "https://cheerdmotors.com").replace(/\/$/, "");

export function absoluteUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function postPath(post: Pick<ContentPost, "type" | "slug">) {
  return `/${post.type}/${post.slug}`;
}

function normalizedPostTitle(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Keep manually published Blog posts available to readers, but do not put
 * repeated titles in the XML sitemap. Google can then focus on the best,
 * most recently updated version without deleting any CMS records.
 */
export function indexablePosts<T extends Pick<ContentPost, "type" | "title" | "updatedAt">>(posts: T[]) {
  const seenBlogTitles = new Set<string>();
  return [...posts]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .filter((post) => {
      if (post.type !== "blog") return true;
      const key = normalizedPostTitle(post.title);
      if (!key || !seenBlogTitles.has(key)) {
        seenBlogTitles.add(key);
        return true;
      }
      return false;
    });
}

export function isDuplicateBlogPost(post: ContentPost, posts: Pick<ContentPost, "id" | "type" | "title" | "updatedAt">[]) {
  return post.type === "blog" && !indexablePosts(posts).some((candidate) => candidate.id === post.id);
}

export function uniquePostSeoTitle(post: ContentPost, posts: Pick<ContentPost, "id" | "title" | "seoTitle">[]) {
  const title = post.seoTitle || post.title;
  const collision = posts.some((candidate) => candidate.id !== post.id && candidate.title !== post.title && (candidate.seoTitle || candidate.title) === title);
  return collision ? `${post.title} | COWIN` : title;
}

export function adjacentReading<T extends Pick<ContentPost, "id" | "publishDate">>(post: ContentPost, posts: T[]) {
  const ordered = [...posts].sort((a, b) => a.publishDate.localeCompare(b.publishDate) || a.id.localeCompare(b.id));
  const position = ordered.findIndex((candidate) => candidate.id === post.id);
  if (position < 0) return [];
  // Neighbours create a crawlable path through the archive, including older posts.
  return [ordered[position - 1], ordered[position + 1], ordered[position - 2], ordered[position + 2]]
    .filter((candidate): candidate is T => Boolean(candidate))
    .slice(0, 3);
}

export function contentFallbackImage(post: Pick<ContentPost, "type" | "relatedProductSlugs">) {
  const relatedSlug = post.relatedProductSlugs?.find((slug) => slug in products) as ProductSlug | undefined;
  return products[relatedSlug || (post.type === "news" ? "xceed" : "xcite")].image;
}

export function cleanText(value: string, limit = 5000) {
  return decodeHtmlEntities(value)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

export function slugify(value: string) {
  return value.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 96) || `post-${Date.now()}`;
}

export function canonicalizeSourceUrl(value: string) {
  try {
    const url = new URL(value);
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "mc_cid", "mc_eid"].forEach((key) => url.searchParams.delete(key));
    url.hash = "";
    return url.toString();
  } catch {
    return value.trim();
  }
}

export function relatedProductsForText(text: string, max = 3) {
  const haystack = text.toLowerCase();
  const scored = productSlugs.map((slug) => {
    const product = products[slug];
    const terms = [product.name, product.category, ...product.specs].map((item) => item.toLowerCase());
    const score = terms.reduce((sum, term) => sum + (haystack.includes(term) ? 2 : 0) + term.split(/\s+/).filter((word) => word.length > 3 && haystack.includes(word)).length, 0);
    return { slug, score };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .filter((item) => item.score > 0)
    .slice(0, max)
    .map((item) => item.slug);
}

export function fallbackRelatedProducts(text: string, max = 3) {
  const related = relatedProductsForText(text, max);
  if (related.length) return related;
  return ["xceed", "xcite", "smart-b02"].slice(0, max) as ProductSlug[];
}

export function productUrl(slug: string) {
  const product = products[slug as ProductSlug];
  if (!product) return "/";
  return `/products/${product.slug}`;
}

export function markdownToBlocks(markdown: string) {
  return markdown
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const heading = /^#{2,3}\s+(.+)$/.exec(block);
      if (heading) return { type: "heading", text: heading[1] };
      return { type: "paragraph", text: block.replace(/^[-*]\s+/gm, "") };
    });
}
