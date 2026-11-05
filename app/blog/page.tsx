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
  const page = publicPageNumber(params.page);
  return {
    title: page > 1 ? `COWIN Blog - Page ${page} | Buying Guides` : "COWIN Blog | Buying Guides and Product Knowledge",
    description: "COWIN buying guides, product knowledge, ownership advice and electric mobility comparison content.",
    alternates: { canonical: absoluteUrl(page > 1 ? `/blog?page=${page}` : "/blog") },
  };
}

export default async function BlogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const page = publicPageNumber(params.page);
  const allPosts = await listPublishedPosts("blog");
  const totalPages = Math.max(1, Math.ceil(allPosts.length / PAGE_SIZE));
  if (page > totalPages) notFound();
  const posts = allPosts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return <EditorialIndex type="blog" posts={posts} page={page} totalPages={totalPages} />;
}
