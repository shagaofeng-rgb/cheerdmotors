import AdminShell from "@/components/AdminShell";
import { zhPublishStatus } from "@/lib/adminZh";
import { listAdminCategories, listAdminProducts } from "@/lib/backendStore";
import AdminTimeFilter from "@/components/AdminTimeFilter";
import { parseAdminTimeFilter, isInsideAdminTimeRange } from "@/lib/adminTimeFilter";
import { AdminListControls, AdminPagination } from "@/components/AdminListControls";
import { paginate, parseAdminListQuery } from "@/lib/adminList";

export const dynamic = "force-dynamic";

function usd(cents: number) {
  return cents ? `USD ${(cents / 100).toLocaleString()}` : "-";
}

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = parseAdminListQuery(params, 20);
  const timeFilter = parseAdminTimeFilter(params, "all");
  const [products, categories] = await Promise.all([listAdminProducts(), listAdminCategories()]);
  const rows = products.filter((product) => isInsideAdminTimeRange(product.updatedAt, timeFilter) && (!query.search || `${product.name} ${product.slug} ${product.sku} ${product.categoryName}`.toLowerCase().includes(query.search.toLowerCase())) && (!query.status || product.status === query.status)).sort((a, b) => query.sort === "name_asc" ? a.name.localeCompare(b.name) : b.updatedAt.localeCompare(a.updatedAt));
  const page = paginate(rows, query);
  return (
    <AdminShell active="products">
      <div className="admin-title"><p className="eyebrow">Product CMS</p><h1>产品管理</h1><p>按商城站逻辑管理产品草稿、发布状态、SKU、库存、价格、媒体图和 SEO 字段。</p><AdminTimeFilter action="/admin/products" range={timeFilter.range} start={timeFilter.start} end={timeFilter.end} label="产品更新时间" summary={timeFilter.summary} /></div>
      <section className="admin-panel admin-guidance-panel">
        <article><span>1</span><strong>保存草稿</strong><p>先录入产品资料、图片、价格、库存和 SEO。</p></article>
        <article><span>2</span><strong>发布产品</strong><p>状态改为已发布后，作为前台展示和商城下单数据。</p></article>
        <article><span>3</span><strong>下架/归档</strong><p>旧产品保留后台数据，但不建议继续展示给客户。</p></article>
      </section>
      <section className="admin-panel">
        <div><p className="eyebrow">快速新增</p><h2>新增产品</h2></div>
        <form className="admin-form-grid admin-form-wide" action="/api/admin/products" method="post">
          <input name="name" placeholder="产品名称，例如 XCEED" required />
          <input name="slug" placeholder="产品链接 slug，例如 xceed" required />
          <select name="categorySlug" required>{categories.map((category) => <option value={category.slug} key={category.id}>{category.name}</option>)}</select>
          <select name="status" defaultValue="draft"><option value="draft">草稿</option><option value="published">已发布</option><option value="unpublished">已下架</option><option value="scheduled">定时发布</option><option value="archived">已归档</option></select>
          <input name="sku" placeholder="SKU / 型号，例如 CW-XCEED" />
          <input name="stock" type="number" min="0" step="1" placeholder="库存数量" />
          <input name="price" type="number" min="0" step="1" placeholder="售价 USD" />
          <input name="compareAtPrice" type="number" min="0" step="1" placeholder="原价 / 划线价 USD" />
          <input name="moq" type="number" min="1" step="1" placeholder="MOQ，默认 1" />
          <input name="sortOrder" type="number" min="1" step="1" placeholder="排序权重" />
          <input name="coverImage" placeholder="/volt-lab/products/xceed_transparent.png" />
          <input name="weightDimension" placeholder="重量/尺寸/包装" />
          <textarea name="galleryImages" placeholder="产品相册图片路径，每行一个，或用英文逗号分隔" />
          <textarea name="shortDescription" placeholder="产品短描述" />
          <textarea name="fullDescription" placeholder="产品详细描述、应用场景、包装说明、交付说明" />
          <textarea name="shippingInfo" placeholder="物流说明" />
          <input name="seoTitle" placeholder="SEO Title" />
          <textarea name="seoDescription" placeholder="Meta Description" />
          <label className="admin-check"><input type="checkbox" name="showOnHome" /> 首页推荐</label>
          <label className="admin-check"><input type="checkbox" name="allowCart" defaultChecked /> 允许购物/询盘</label>
          <label className="admin-check"><input type="checkbox" name="allowDirectOrder" defaultChecked /> 允许 Buy Now 下单</label>
          <button type="submit">保存产品</button>
        </form>
      </section>
      <section className="admin-panel">
        <div><p className="eyebrow">产品数据库</p><h2>{rows.length} 条产品记录</h2></div>
        <AdminListControls action="/admin/products" query={query} statuses={["draft", "published", "unpublished", "scheduled", "archived"]} sortOptions={[{ value: "updated_desc", label: "最近更新" }, { value: "name_asc", label: "产品名称" }]} />
        <div className="admin-table-wrap">
          <table>
            <thead><tr><th>产品</th><th>分类</th><th>价格</th><th>库存</th><th>媒体</th><th>状态</th><th>SEO</th></tr></thead>
            <tbody>
              {page.items.length ? page.items.map((product) => (
                <tr key={product.id}>
                  <td><strong>{product.name}</strong><br /><small>{product.slug} | {product.sku}</small></td>
                  <td>{product.categoryName}</td>
                  <td><strong>{usd(product.salePriceCents || product.priceCents)}</strong><br /><small>原价 {usd(product.priceCents)}</small></td>
                  <td>{product.stock}<br /><small>MOQ {product.moq}</small></td>
                  <td>{product.galleryImages.length + (product.coverImage ? 1 : 0)} 张<br /><small>{product.coverImage}</small></td>
                  <td><span className={`admin-status ${product.status}`}>{zhPublishStatus(product.status)}</span></td>
                  <td>{product.seoTitle || "-"}<br /><small>{product.seoDescription || "未填写 Meta Description"}</small></td>
                </tr>
              )) : <tr><td colSpan={7}>没有符合条件的产品数据。</td></tr>}
            </tbody>
          </table>
        </div>
        <AdminPagination action="/admin/products" query={query} {...page} />
      </section>
    </AdminShell>
  );
}
