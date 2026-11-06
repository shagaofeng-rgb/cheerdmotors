import type { MetadataRoute } from "next";
import { storefrontSitemap } from "@/lib/sitemaps";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return storefrontSitemap();
}
