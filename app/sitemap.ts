import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/content";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = ["/", "/electric-dirt-bikes", "/electric-bikes", "/electric-wheelchairs", "/accessories", "/news", "/blog", "/contact", "/privacy", "/terms"];
  const storefrontProducts = await listStorefrontProducts();
  return [
    ...staticRoutes.map((route) => ({ url: absoluteUrl(route), changeFrequency: route === "/" ? "weekly" as const : "monthly" as const, priority: route === "/" ? 1 : 0.8 })),
    ...storefrontProducts.map((product) => ({ url: absoluteUrl(`/products/${product.slug}`), changeFrequency: "weekly" as const, priority: 0.85 })),
  ];
}
