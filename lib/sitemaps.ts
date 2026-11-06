import { listPublicPostSummaries } from "@/lib/backendStore";
import { absoluteUrl, indexablePosts, postPath } from "@/lib/content";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";

type Entry = { url: string; lastModified?: string };
const SITE_ROUTES = ["/", "/electric-dirt-bikes", "/electric-bikes", "/electric-wheelchairs", "/accessories", "/news", "/blog", "/contact", "/privacy", "/terms"];

function validLastModified(value?: string) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : undefined;
}

export async function storefrontSitemap(): Promise<Entry[]> {
  return [
    ...SITE_ROUTES.map((path) => ({ url: absoluteUrl(path) })),
    ...(await listStorefrontProducts()).map((product) => ({ url: absoluteUrl(`/products/${product.slug}`), lastModified: validLastModified(product.updatedAt) })),
  ];
}

export async function editorialSitemap(type: "news" | "blog"): Promise<Entry[]> {
  const rows = await listPublicPostSummaries(type);
  return (type === "blog" ? indexablePosts(rows) : rows).map((post) => ({ url: absoluteUrl(postPath(post)), lastModified: validLastModified(post.updatedAt) }));
}

function xmlEscape(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function sitemapXml(entries: Entry[]) {
  const rows = entries.map(({ url, lastModified }) => `<url><loc>${xmlEscape(url)}</loc>${lastModified ? `<lastmod>${lastModified}</lastmod>` : ""}</url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows}</urlset>`;
}
