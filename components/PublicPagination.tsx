import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Props = {
  pathname: string;
  page: number;
  totalPages: number;
  query?: Record<string, string | undefined>;
};

function href(pathname: string, page: number, query: Props["query"]) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([key, value]) => value && params.set(key, value));
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return `${pathname}${search ? `?${search}` : ""}`;
}

export default function PublicPagination({ pathname, page, totalPages, query }: Props) {
  if (totalPages <= 1) return null;
  const pages = totalPages <= 24 ? Array.from({ length: totalPages }, (_, index) => index + 1) : [1, 2, 3, page - 1, page, page + 1, totalPages - 2, totalPages - 1, totalPages]
    .filter((item) => item >= 1 && item <= totalPages)
    .filter((item, index, values) => values.indexOf(item) === index)
    .sort((a, b) => a - b);
  return (
    <nav className="content-pagination" aria-label="Content pagination">
      <span className="sr-only">Page {page} of {totalPages}</span>
      {page > 1 ? <Link href={href(pathname, page - 1, query)}><ChevronLeft size={17} />Previous</Link> : <span aria-disabled="true"><ChevronLeft size={17} />Previous</span>}
      <span className="pagination-pages" aria-label={`Page ${page} of ${totalPages}`}>
        {pages.map((item, index) => <span className="pagination-page-wrap" key={item}>{index > 0 && item - pages[index - 1] > 1 ? <i aria-hidden="true">...</i> : null}{item === page ? <strong aria-current="page">{item}</strong> : <Link href={href(pathname, item, query)}>{item}</Link>}</span>)}
      </span>
      {page < totalPages ? <Link href={href(pathname, page + 1, query)}>Next<ChevronRight size={17} /></Link> : <span aria-disabled="true">Next<ChevronRight size={17} /></span>}
    </nav>
  );
}
