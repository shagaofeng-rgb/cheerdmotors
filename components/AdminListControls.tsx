import Link from "next/link";
import { queryString, type AdminListQuery } from "@/lib/adminList";

type SortOption = { value: string; label: string };

export function AdminListControls({ action, query, countries = [], channels = [], classifications = [], statuses = [], sortOptions = [], pageSizes = [10, 20, 50, 100] }: { action: string; query: AdminListQuery; countries?: string[]; channels?: string[]; classifications?: string[]; statuses?: string[]; sortOptions?: SortOption[]; pageSizes?: number[] }) {
  return (
    <form className="admin-list-controls" action={action} method="get">
      {query.range ? <input type="hidden" name="range" value={query.range} /> : null}
      {query.start ? <input type="hidden" name="start" value={query.start} /> : null}
      {query.end ? <input type="hidden" name="end" value={query.end} /> : null}
      <input name="search" aria-label="搜索" defaultValue={query.search} placeholder="搜索访客、页面、来源或产品" />
      {countries.length ? <select name="country" defaultValue={query.country}><option value="">全部国家/地区</option>{countries.map((value) => <option key={value}>{value}</option>)}</select> : null}
      {channels.length ? <select name="channel" defaultValue={query.channel}><option value="">全部渠道</option>{channels.map((value) => <option key={value}>{value}</option>)}</select> : null}
      {classifications.length ? <select name="classification" defaultValue={query.classification}><option value="">全部客户分类</option>{classifications.map((value) => <option key={value}>{value}</option>)}</select> : null}
      {statuses.length ? <select name="status" defaultValue={query.status}><option value="">全部状态</option>{statuses.map((value) => <option key={value}>{value}</option>)}</select> : null}
      {sortOptions.length ? <select name="sort" defaultValue={query.sort || sortOptions[0].value}>{sortOptions.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select> : null}
      <select name="pageSize" aria-label="每页条数" defaultValue={query.pageSize}>{pageSizes.map((size) => <option value={size} key={size}>{size} 条/页</option>)}</select>
      <button type="submit">筛选</button>
      <Link className="admin-link-button" href={action}>清除</Link>
    </form>
  );
}

export function AdminPagination({ action, query, page, pages, total }: { action: string; query: AdminListQuery; page: number; pages: number; total: number }) {
  const href = (next: number) => `${action}${queryString({ ...query, page: next })}`;
  const pageNumbers = pages <= 9 ? Array.from({ length: pages }, (_, index) => index + 1) : [1, 2, page - 1, page, page + 1, pages - 1, pages].filter((value, index, values) => value >= 1 && value <= pages && values.indexOf(value) === index).sort((a, b) => a - b);
  return <div className="admin-pagination"><span>共 {total} 条 · 第 {page}/{pages} 页</span><div><Link className={page <= 1 ? "is-disabled" : ""} aria-disabled={page <= 1} href={page <= 1 ? "#" : href(page - 1)}>上一页</Link>{pageNumbers.map((value, index) => <span className="admin-page-number" key={value}>{index > 0 && value - pageNumbers[index - 1] > 1 ? <i>…</i> : null}{value === page ? <strong aria-current="page">{value}</strong> : <Link href={href(value)}>{value}</Link>}</span>)}<Link className={page >= pages ? "is-disabled" : ""} aria-disabled={page >= pages} href={page >= pages ? "#" : href(page + 1)}>下一页</Link></div></div>;
}
