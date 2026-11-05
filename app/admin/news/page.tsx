import AdminShell from "@/components/AdminShell";
import AdminEditor from "@/components/AdminEditor";
import { zhPublishStatus } from "@/lib/adminZh";
import { listAdminPosts } from "@/lib/backendStore";
import { AdminListControls, AdminPagination } from "@/components/AdminListControls";
import { paginate, parseAdminListQuery } from "@/lib/adminList";
import AdminTimeFilter from "@/components/AdminTimeFilter";
import { isInsideAdminTimeRange, parseAdminTimeFilter } from "@/lib/adminTimeFilter";

export const dynamic = "force-dynamic";

export default async function AdminNewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = parseAdminListQuery(params, 20);
  const timeFilter = parseAdminTimeFilter(params, "all");
  const allPosts = await listAdminPosts("news");
  const posts = allPosts.filter((post) => isInsideAdminTimeRange(post.updatedAt, timeFilter) && (!query.search || `${post.title} ${post.slug} ${post.source} ${post.category}`.toLowerCase().includes(query.search.toLowerCase())) && (!query.status || post.status === query.status)).sort((a, b) => query.sort === "updated_desc" ? b.updatedAt.localeCompare(a.updatedAt) : b.publishDate.localeCompare(a.publishDate));
  const page = paginate(posts, query);
  return (
    <AdminShell active="news">
      <div className="admin-title"><p className="eyebrow">Industry News CMS</p><h1>新闻管理</h1><p>发布公司新闻、行业事实和海外市场动态。News 自动抓取、撰写、总结及发布已停用，仅支持人工管理。</p><AdminTimeFilter action="/admin/news" range={timeFilter.range} start={timeFilter.start} end={timeFilter.end} label="新闻更新时间" summary={timeFilter.summary} /></div>
      <AdminEditor title="新增新闻">
        <form className="admin-form-grid admin-form-wide" action="/api/admin/posts" method="post"><input type="hidden" name="type" value="news" /><input name="title" placeholder="新闻标题" required /><input name="slug" placeholder="新闻链接 slug" required /><select name="status" defaultValue="draft"><option value="draft">草稿</option><option value="published">已发布</option><option value="unpublished">已下架</option><option value="scheduled">定时发布</option><option value="archived">已归档</option></select><input name="publishDate" type="date" /><input name="category" placeholder="分类，例如 Market News / Company News" /><input name="author" placeholder="作者，例如 COWIN Editorial Team" /><input name="source" placeholder="来源名称 / URL" /><input name="coverImage" placeholder="/volt-lab/products/xceed_transparent.png" /><input name="tags" placeholder="标签，用英文逗号分隔" /><textarea name="excerpt" placeholder="新闻摘要" /><textarea name="content" placeholder="新闻正文，可用 Markdown" /><input name="seoTitle" placeholder="SEO Title" /><textarea name="seoDescription" placeholder="Meta Description" /><button type="submit">保存新闻</button></form>
      </AdminEditor>
      <section className="admin-panel"><AdminListControls action="/admin/news" query={query} statuses={["draft", "published", "unpublished", "scheduled", "archived"]} sortOptions={[{ value: "updated_desc", label: "最近更新" }, { value: "published_desc", label: "发布时间" }]} /><div className="admin-table-wrap"><table><thead><tr><th>标题</th><th>日期</th><th>来源</th><th>状态</th><th>SEO / 摘要</th></tr></thead><tbody>{page.items.length ? page.items.map((post) => <tr key={post.id}><td><strong>{post.title}</strong><br /><small>{post.slug}</small></td><td>{post.publishDate}</td><td>{post.source || "-"}</td><td><span className={`admin-status ${post.status}`}>{zhPublishStatus(post.status)}</span></td><td>{post.seoTitle}<br /><small>{post.excerpt}</small></td></tr>) : <tr><td colSpan={5}>没有符合条件的新闻数据。</td></tr>}</tbody></table></div><AdminPagination action="/admin/news" query={query} {...page} /></section>
    </AdminShell>
  );
}
