import { requireAdminSession } from "@/lib/adminAuth";
import AdminRealtimeSync from "@/components/AdminRealtimeSync";
import AdminNavigation from "@/components/AdminNavigation";
import { Bike, BookOpen, ChartBar, ChartNoAxesCombined, Contact, Filter, Images, Inbox, Layers, LayoutDashboard, LogOut, Newspaper, Route, ScanSearch, Settings, ShoppingBag, Users } from "lucide-react";

const icons = { dashboard: LayoutDashboard, analytics: ChartNoAxesCombined, visitors: Users, attribution: Route, funnel: Filter, leads: Inbox, customers: Contact, orders: ShoppingBag, products: Bike, categories: Layers, media: Images, blog: BookOpen, news: Newspaper, seo: ScanSearch, "google-rankings": ChartBar, settings: Settings };

const navGroups = [
  { label: "运营总览", items: [{ key: "dashboard", label: "数据总览", href: "/admin" }, { key: "analytics", label: "流量分析", href: "/admin/analytics" }, { key: "visitors", label: "访客中心", href: "/admin/visitors" }, { key: "attribution", label: "来源归因", href: "/admin/attribution" }, { key: "funnel", label: "转化漏斗", href: "/admin/funnel" }] },
  { label: "客户与订单", items: [{ key: "leads", label: "线索/弃单", href: "/admin/leads" }, { key: "customers", label: "客户管理", href: "/admin/customers" }, { key: "orders", label: "订单管理", href: "/admin/orders" }] },
  { label: "内容与商品", items: [{ key: "products", label: "产品管理", href: "/admin/products" }, { key: "categories", label: "分类管理", href: "/admin/categories" }, { key: "media", label: "媒体库", href: "/admin/media" }, { key: "blog", label: "博客管理", href: "/admin/blog" }, { key: "news", label: "新闻管理", href: "/admin/news" }] },
  { label: "增长与系统", items: [{ key: "seo", label: "SEO 数据", href: "/admin/seo" }, { key: "google-rankings", label: "谷歌排名", href: "/admin/google-rankings" }, { key: "settings", label: "系统设置", href: "/admin/settings" }] },
] as const;

export default async function AdminShell({ active, children }: { active: string; children: React.ReactNode }) {
  const session = await requireAdminSession();
  const section = navGroups.flatMap((group) => [...group.items]).find((item) => item.key === active || item.label === active);
  return (
    <main className="admin-dashboard">
      <AdminNavigation label={section?.label || "运营后台"}>
        <a className="brand" href="/admin">COWIN</a>
        <nav aria-label="后台导航">
          {navGroups.map((group) => <div className="admin-nav-group" key={group.label}><span>{group.label}</span>{group.items.map((item) => { const Icon = icons[item.key]; return <a aria-current={section?.key === item.key ? "page" : undefined} className={section?.key === item.key ? "is-active" : ""} href={item.href} key={item.href}><Icon size={15} aria-hidden="true" />{item.label}</a>; })}</div>)}
        </nav>
        <div className="admin-sidebar-foot">
          <small>当前账号</small>
          <span>{session.email}</span>
          <form action="/api/admin/logout" method="post">
            <button type="submit"><LogOut size={15} aria-hidden="true" /> 退出登录</button>
          </form>
        </div>
      </AdminNavigation>
      <section className="admin-main">
        <div className="cw-admin-top"><span><LayoutDashboard size={16} aria-hidden="true" /> 运营后台 / {section?.label || "概览"}</span><AdminRealtimeSync /></div>
        {children}
      </section>
    </main>
  );
}
