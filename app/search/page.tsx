import Link from "next/link";
import { ArrowRight, BookOpen, Search } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listPublishedPosts } from "@/lib/backendStore";
import { absoluteUrl, postPath } from "@/lib/content";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";
import InnerPage, { Breadcrumbs, PageIntro } from "@/components/InnerPage";
import ContentImage from "@/components/ContentImage";
import PublicPagination from "@/components/PublicPagination";
import { publicPageNumber } from "@/lib/publicPagination";
import { productPrice } from "@/components/StoreProductCard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search | COWIN",
  description: "Search COWIN products, News and Blog content.",
  alternates: { canonical: absoluteUrl("/search") },
  robots: { index: false, follow: true },
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = (Array.isArray(params.q) ? params.q[0] : params.q || "").trim().slice(0, 160);
  const q = query.toLowerCase();
  const [posts, storefrontProducts] = await Promise.all([listPublishedPosts(), listStorefrontProducts()]);
  const postResults = q ? posts.filter((post) => `${post.title} ${post.excerpt} ${post.content} ${post.tags.join(" ")}`.toLowerCase().includes(q)) : posts.slice(0, 8);
  const productResults = q ? storefrontProducts.filter((product) => `${product.name} ${product.category} ${product.specs.join(" ")}`.toLowerCase().includes(q)) : [];
  const results = [
    ...productResults.map((product) => ({ href: `/products/${product.slug}`, title: product.name, meta: `${product.category} · ${productPrice(product.priceAmount)}`, image: product.image })),
    ...postResults.map((post) => ({ href: postPath(post), title: post.title, meta: `${post.type === "blog" ? "Buying guide" : "News"} · ${post.publishDate}`, image: "" })),
  ];
  const page = publicPageNumber(params.page);
  const totalPages = Math.max(1, Math.ceil(results.length / 12));
  if (page > totalPages) notFound();
  return <InnerPage><main className="cw-wrap cw-service">
    <Breadcrumbs items={[{ label: "Search" }]} /><PageIntro label="COWIN catalog" title="Search"><p>Find models, accessories and guides.</p></PageIntro>
    <form className="cw-search-form" role="search"><label className="sr-only" htmlFor="site-search">Search the COWIN website</label><input id="site-search" type="search" name="q" defaultValue={query} maxLength={160} placeholder="Search products and articles" /><button type="submit" className="cw-button cw-primary"><Search size={18} /> Search</button></form>
    <section className="cw-search-results" aria-label="Results"><p>{q ? `${results.length} results` : "Latest content"}</p>{results.slice((page - 1) * 12, page * 12).map((result) => <Link className="cw-result" href={result.href} key={result.href}>{result.image ? <ContentImage src={result.image} alt="" /> : <span className="cw-result-icon"><BookOpen size={20} aria-hidden="true" /></span>}<div><strong>{result.title}</strong><p>{result.meta}</p></div><ArrowRight size={18} aria-hidden="true" /></Link>)}{!results.length && <p>No matching products or articles.</p>}</section>
    <PublicPagination pathname="/search" page={page} totalPages={totalPages} query={{ q: query }} />
  </main></InnerPage>;
}
