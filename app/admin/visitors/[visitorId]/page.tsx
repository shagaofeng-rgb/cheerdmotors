import Link from "next/link";
import { notFound } from "next/navigation";
import AdminShell from "@/components/AdminShell";
import AdminTimeFilter from "@/components/AdminTimeFilter";
import { zhDevice, zhEventType } from "@/lib/adminZh";
import { parseAdminTimeFilter, isInsideAdminTimeRange } from "@/lib/adminTimeFilter";
import { readAnalyticsEvents } from "@/lib/commerceStore";
import { buildVisitorJourney, channelForEvent } from "@/lib/trafficAnalytics";
import { requireAdminSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

function displayTime(value: string) {
  return new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

export default async function AdminVisitorDetailPage({ params, searchParams }: { params: Promise<{ visitorId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminSession();
  const [{ visitorId }, query] = await Promise.all([params, searchParams]);
  const timeFilter = parseAdminTimeFilter(query, "all");
  const journey = buildVisitorJourney(await readAnalyticsEvents(), visitorId);
  if (!journey.profile) notFound();
  const events = journey.events.filter((event) => isInsideAdminTimeRange(event.timestamp, timeFilter));
  const sessions = journey.sessions.map((session) => ({ ...session, events: session.events.filter((event) => isInsideAdminTimeRange(event.timestamp, timeFilter)) })).filter((session) => session.events.length);
  const profile = journey.profile;
  return (
    <AdminShell active="visitors">
      <div className="admin-title">
        <p className="eyebrow">Visitor Journey</p>
        <h1>{profile.customerName || "匿名访客"} 的访问详情</h1>
        <p>按会话展示该访客的真实访问、来源、页面行为与商业动作。同一联系方式关联到的浏览器访客会在这里合并展示。</p>
        <AdminTimeFilter action={`/admin/visitors/${encodeURIComponent(visitorId)}`} range={timeFilter.range} start={timeFilter.start} end={timeFilter.end} label="访问路径时间" summary={timeFilter.summary} />
      </div>
      <div className="admin-metrics">
        <article><span>关联访客</span><strong>{journey.linkedVisitorIds.length}</strong><small>浏览器访客 ID</small></article>
        <article><span>会话次数</span><strong>{sessions.length}</strong><small>当前时间范围</small></article>
        <article><span>行为事件</span><strong>{events.length}</strong><small>真实访问与商业动作</small></article>
        <article><span>客户阶段</span><strong>{profile.classification}</strong><small>{profile.interestedProducts.join(", ") || "暂无产品兴趣"}</small></article>
      </div>
      <section className="admin-panel">
        <div><p className="eyebrow">客户归属</p><h2>身份与来源</h2></div>
        <dl className="admin-config-list">
          <div><dt>姓名 / 公司</dt><dd>{profile.customerName || "匿名"}{profile.company ? ` · ${profile.company}` : ""}</dd></div>
          <div><dt>联系方式</dt><dd>{profile.email || profile.phone || "尚未提交"}</dd></div>
          <div><dt>首次 / 最近访问</dt><dd>{displayTime(profile.firstSeen)}<br />{displayTime(profile.lastSeen)}</dd></div>
          <div><dt>地区 / IP / 渠道</dt><dd>{profile.country}{profile.city ? ` / ${profile.city}` : ""} · {profile.maskedIp || "IP 未提供"}<br />{profile.channel}</dd></div>
        </dl>
      </section>
      <section className="admin-panel">
        <div className="admin-section-heading"><div><p className="eyebrow">完整访问路径</p><h2>按会话查看</h2></div><Link className="admin-row-link" href="/admin/visitors">返回访客中心</Link></div>
        <div className="visitor-journey-list">
          {sessions.map((session) => <article key={session.id}><header><strong>会话 {session.id.slice(0, 18)}</strong><span>{displayTime(session.startedAt)} - {displayTime(session.endedAt)}</span></header><ol>{session.events.map((event) => <li key={event.id}><time>{displayTime(event.timestamp)}</time><div><strong>{zhEventType(event.type)}</strong><span>{event.page}</span><small>{channelForEvent(event)} · {zhDevice(event.device)} · {event.referrer || "直接访问"}</small></div></li>)}</ol></article>)}
          {!sessions.length ? <p>当前时间范围没有可展示的真实访问记录。</p> : null}
        </div>
      </section>
    </AdminShell>
  );
}
