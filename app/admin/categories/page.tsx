import AdminShell from "@/components/AdminShell";
import { zhPublishStatus } from "@/lib/adminZh";
import { listAdminCategories } from "@/lib/backendStore";
import AdminTimeFilter from "@/components/AdminTimeFilter";
import { parseAdminTimeFilter, isInsideAdminTimeRange } from "@/lib/adminTimeFilter";
import { AdminListControls, AdminPagination } from "@/components/AdminListControls";
import { paginate, parseAdminListQuery } from "@/lib/adminList";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = parseAdminListQuery(params, 20);
  const timeFilter = parseAdminTimeFilter(params, "all");
  const categories = (await listAdminCategories()).filter((category) => isInsideAdminTimeRange(category.updatedAt, timeFilter) && (!query.search || `${category.name} ${category.slug} ${category.description}`.toLowerCase().includes(query.search.toLowerCase())) && (!query.status || category.status === query.status));
  const page = paginate(categories, query);
  return (
    <AdminShell active="categories">
      <div className="admin-title"><p className="eyebrow">产品分类</p><h1>分类管理</h1><p>管理产品线、分类 SEO、前台筛选顺序和分类状态。</p><AdminTimeFilter action="/admin/categories" range={timeFilter.range} start={timeFilter.start} end={timeFilter.end} label="分类更新时间" summary={timeFilter.summary} /></div>
      <section className="admin-panel">
        <div><p className="eyebrow">快速新增</p><h2>新增分类</h2></div>
        <form className="admin-form-grid" action="/api/admin/categories" method="post">
          <input name="name" placeholder="分类名称" required />
          <input name="slug" placeholder="分类链接 slug" required />
          <input name="coverImage" placeholder="/volt-lab/products/xceed_transparent.png" />
          <input name="seoTitle" placeholder="SEO 标题" />
          <button type="submit">保存分类</button>
        </form>
      </section>
      <section className="admin-panel"><AdminListControls action="/admin/categories" query={query} statuses={["draft", "published", "unpublished", "scheduled", "archived"]} />
        <div className="admin-grid-list">
          {page.items.length ? page.items.map((category) => <article key={category.id}><strong>{category.name}</strong><span>{category.slug} | {zhPublishStatus(category.status)}</span><small>{category.description}</small></article>) : <article><strong>暂无符合条件的分类</strong><span>调整时间范围或筛选条件后重试</span></article>}
        </div>
        <AdminPagination action="/admin/categories" query={query} {...page} />
      </section>
    </AdminShell>
  );
}
