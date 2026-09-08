import AdminShell from "@/components/AdminShell";
import { zhLeadStatus } from "@/lib/adminZh";
import { buildCustomerLeads } from "@/lib/backendStore";
import { readAnalyticsEvents, readStoreOrders } from "@/lib/commerceStore";
import { AdminListControls, AdminPagination } from "@/components/AdminListControls";
import { paginate, parseAdminListQuery } from "@/lib/adminList";
import AdminTimeFilter from "@/components/AdminTimeFilter";
import { parseAdminTimeFilter } from "@/lib/adminTimeFilter";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = parseAdminListQuery(params, 25);
  const timeFilter = parseAdminTimeFilter(params);
  const [orders, events] = await Promise.all([readStoreOrders(), readAnalyticsEvents()]);
  const customers = buildCustomerLeads(orders, events).filter((lead) => lead.email || lead.phone).filter((customer) => {
    const needle = query.search.toLowerCase();
    const time = new Date(customer.lastActiveTime).getTime();
    return time >= timeFilter.from.getTime() && time <= timeFilter.to.getTime() && (!needle || `${customer.name} ${customer.email} ${customer.company} ${customer.interestedProducts.join(" ")}`.toLowerCase().includes(needle)) && (!query.country || customer.country === query.country);
  });
  const page = paginate(customers, query);
  const countries = [...new Set(customers.map((customer) => customer.country).filter(Boolean))].sort();
  return (
    <AdminShell active="customers">
      <div className="admin-title"><p className="eyebrow">CRM</p><h1>客户管理</h1><p>这里只显示客户真实提交结账或询盘后留下联系方式的数据。</p><AdminTimeFilter action="/admin/customers" range={timeFilter.range} start={timeFilter.start} end={timeFilter.end} label="客户活跃时间" summary={timeFilter.summary} /></div>
      <section className="admin-panel"><AdminListControls action="/admin/customers" query={query} countries={countries} pageSizes={[10, 25, 50, 100]} /><div className="admin-table-wrap"><table><thead><tr><th>客户</th><th>联系方式</th><th>公司</th><th>国家/地区</th><th>关注产品</th><th>状态</th><th>最后活跃</th><th>访问路径</th></tr></thead><tbody>{page.items.length ? page.items.map((customer) => <tr key={customer.id}><td><strong>{customer.name}</strong><br /><small>{customer.source}</small></td><td>{customer.email}<br /><small>{customer.phone}</small></td><td>{customer.company || "-"}</td><td>{customer.country || "-"}</td><td>{customer.interestedProducts.join(", ")}</td><td><span className="admin-status published">{zhLeadStatus(customer.status)}</span></td><td>{customer.lastActiveTime.slice(0, 10)}</td><td>{customer.visitorIds[0] ? <Link className="admin-row-link" href={`/admin/visitors/${encodeURIComponent(customer.visitorIds[0])}`}>查看路径</Link> : <span>待关联</span>}</td></tr>) : <tr><td colSpan={8}>没有符合条件的真实客户数据。</td></tr>}</tbody></table></div><AdminPagination action="/admin/customers" query={query} {...page} /></section>
    </AdminShell>
  );
}
import Link from "next/link";
