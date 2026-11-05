import { EditorialIndex } from "@/components/EditorialPages";
import type { Metadata } from "next";
import { listPublishedPosts } from "@/lib/backendStore";
import { absoluteUrl, postPath } from "@/lib/content";
import { notFound } from "next/navigation";
import { publicPageNumber } from "@/lib/publicPagination";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 9;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const params = await searchParams;
  const category = Array.isArray(params.category) ? params.category[0] : params.category;
  const page = publicPageNumber(params.page);
  const canonical = page > 1 && !category ? absoluteUrl(`/news?page=${page}`) : absoluteUrl("/news");
  return {
    title: page > 1 ? `COWIN News - Page ${page} | Electric Mobility Updates` : "COWIN News | Electric Mobility Industry Updates",
    description: "Recent electric mobility news with source attribution, COWIN context and related product information.",
    alternates: { canonical },
    robots: category ? { index: false, follow: true } : { index: true, follow: true },
  };
}

export default async function NewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const category = Array.isArray(params.category) ? params.category[0] : params.category;
  const page = publicPageNumber(params.page);
  const allPosts = await listPublishedPosts("news");
  const filteredPosts = allPosts.filter((post) => !category || post.category === category || post.tags.includes(category));
  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE));
  if (page > totalPages) notFound();
  const posts = filteredPosts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const categories = [...new Set(allPosts.map((post) => post.category).filter(Boolean))];
  return <EditorialIndex type="news" posts={posts} page={page} totalPages={totalPages} categories={categories} category={category} />;
}
