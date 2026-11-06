import AdminShell from "@/components/AdminShell";
import Link from "next/link";
import AdminEditor from "@/components/AdminEditor";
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
  const editing = products.find((product) => product.slug === params.edit);
  const errors: Record<string, string> = { invalid: "请检查名称、链接标识、价格或库存。", image: "请填写有效的站内图片路径或 HTTPS 地址。", publish: "发布前请选择前台支持的分类并上传真实封面图。", missing: "未找到要编辑的产品。", stale: "产品已被其他操作更新，请重新打开再保存。", duplicate: "该产品链接已被使用，已有产品的链接不能修改。", category: "所选分类不存在。", save: "暂时无法保存，请稍后重试。" };
  const error = typeof params.error === "string" && Object.hasOwn(errors, params.error) ? errors[params.error] : "";
  const rows = products.filter((product) => isInsideAdminTimeRange(product.updatedAt, timeFilter) && (!query.search || `${product.name} ${product.slug} ${product.sku} ${product.categoryName}`.toLowerCase().includes(query.search.toLowerCase())) && (!query.status || product.status === query.status)).sort((a, b) => query.sort === "name_asc" ? a.name.localeCompare(b.name) : b.updatedAt.localeCompare(a.updatedAt));
  const page = paginate(rows, query);
  return (
    <AdminShell active="products">
      <div className="admin-title"><p className="eyebrow">Product CMS</p><h1>产品管理</h1><p>按商城站逻辑管理产品草稿、发布状态、SKU、库存、价格、媒体图和 SEO 字段。</p><AdminTimeFilter action="/admin/products" range={timeFilter.range} start={timeFilter.start} end={timeFilter.end} label="产品更新时间" summary={timeFilter.summary} /></div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      {params.saved && !error && <p className="admin-login-notice" role="status">产品已保存。</p>}
      <AdminEditor title={editing ? `编辑 ${editing.name}` : "新增产品"} open={Boolean(editing || error) || undefined}>
        <form className="admin-form-grid admin-form-wide" action="/api/admin/products" method="post">
          {editing ? <><input type="hidden" name="id" value={editing.id} /><input type="hidden" name="previousUpdatedAt" value={editing.updatedAt} /></> : null}
          <label>产品名称<input name="name" defaultValue={editing?.name} required /></label>
          <label>链接标识<input name="slug" defaultValue={editing?.slug} readOnly={Boolean(editing)} required maxLength={80} /></label>
          <label>产品分类<select name="categorySlug" defaultValue={editing?.categorySlug} required>{categories.map((category) => <option value={category.slug} key={category.id}>{category.name}</option>)}</select></label>
          <label>发布状态<select name="status" defaultValue={editing?.status || "draft"}><option value="draft">草稿</option><option value="published">已发布</option><option value="unpublished">已下架</option>{editing?.status === "scheduled" && <option value="scheduled">计划稿（不自动发布）</option>}<option value="archived">已归档</option></select></label>
          <label>SKU / 型号<input name="sku" defaultValue={editing?.sku} /></label>
          <label>库存数量<input name="stock" type="number" min="0" step="1" defaultValue={editing?.stock} /></label>
          <label>售价（USD）<input name="price" type="number" min="0" step=".01" defaultValue={editing ? (editing.salePriceCents || editing.priceCents) / 100 : undefined} /></label>
          <label>原价（USD）<input name="compareAtPrice" type="number" min="0" step=".01" defaultValue={editing ? editing.priceCents / 100 : undefined} /></label>
          <label>最小起订量<input name="moq" type="number" min="1" step="1" defaultValue={editing?.moq || 1} /></label>
          <label>排序权重<input name="sortOrder" type="number" min="1" step="1" defaultValue={editing?.sortOrder} /></label>
          <label>封面图<input name="coverImage" defaultValue={editing?.coverImage} /></label>
          <label>重量 / 尺寸 / 包装<input name="weightDimension" defaultValue={editing?.weightDimension} /></label>
          <label>相册图片<textarea name="galleryImages" defaultValue={editing?.galleryImages.join("\n")} /></label>
          <label>规格（每行「名称: 值」）<textarea name="specifications" defaultValue={editing?.specifications.map(({ label, value }) => `${label}: ${value}`).join("\n")} /></label>
          <label>产品短描述<textarea name="shortDescription" defaultValue={editing?.shortDescription} /></label>
          <label>产品详细描述<textarea name="fullDescription" defaultValue={editing?.fullDescription} /></label>
          <label>物流说明<textarea name="shippingInfo" defaultValue={editing?.shippingInfo} /></label>
          <label>SEO 标题<input name="seoTitle" defaultValue={editing?.seoTitle} /></label>
          <label>SEO 描述<textarea name="seoDescription" defaultValue={editing?.seoDescription} /></label>
          <label className="admin-check"><input type="checkbox" name="allowCart" defaultChecked={editing?.allowCart ?? true} /> 允许加入购物袋</label>
          <label className="admin-check"><input type="checkbox" name="allowDirectOrder" defaultChecked={editing?.allowDirectOrder ?? true} /> 允许提交订单申请</label>
          <button type="submit">保存产品</button>
          {editing ? <Link className="admin-row-link" href="/admin/products">取消编辑</Link> : null}
        </form>
      </AdminEditor>
      <section className="admin-panel">
        <div><p className="eyebrow">产品数据库</p><h2>{rows.length} 条产品记录</h2></div>
        <AdminListControls action="/admin/products" query={query} statuses={["draft", "published", "unpublished", "scheduled", "archived"]} sortOptions={[{ value: "updated_desc", label: "最近更新" }, { value: "name_asc", label: "产品名称" }]} />
        <div className="admin-table-wrap">
          <table>
            <thead><tr><th>产品</th><th>分类</th><th>价格</th><th>库存</th><th>媒体</th><th>状态</th><th>SEO</th><th>操作</th></tr></thead>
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
                  <td><Link className="admin-row-link" href={`/admin/products?edit=${encodeURIComponent(product.slug)}`}>编辑</Link>{product.status === "published" ? <><br /><Link className="admin-row-link" href={`/products/${product.slug}`}>前台</Link></> : null}</td>
                </tr>
              )) : <tr><td colSpan={8}>没有符合条件的产品数据。</td></tr>}
            </tbody>
          </table>
        </div>
        <AdminPagination action="/admin/products" query={query} {...page} />
      </section>
    </AdminShell>
  );
}
