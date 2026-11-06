import { editorialSitemap, sitemapXml } from "@/lib/sitemaps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(sitemapXml(await editorialSitemap("news")), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=300" },
  });
}
