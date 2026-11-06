import AdminShell from "@/components/AdminShell";
import { googleSearchDateRange, googleSearchConsoleStatus, readGoogleSearchActivity, readGoogleSearchSnapshot, type GoogleSearchRow } from "@/lib/googleSearchConsole";
import { AdminListControls, AdminPagination } from "@/components/AdminListControls";
import { paginate, parseAdminListQuery } from "@/lib/adminList";

export const dynamic = "force-dynamic";

function number(value: number) {
  return value.toLocaleString("en-US");
}

function percent(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}

function position(value: number) {
  return value ? value.toFixed(1) : "-";
}

function localTime(value?: string) {
  return value ? new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false }) : "暂无";
}

function hostPath(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? parsed.hostname : `${parsed.hostname}${parsed.pathname}`;
  } catch {
    return url;
  }
}

function BarList({ rows, labels, action, query }: { rows: GoogleSearchRow[]; labels: [string, string]; action: string; query: ReturnType<typeof parseAdminListQuery> }) {
  const filteredRows = rows.filter((row) => !query.search || row.keys.join(" ").toLowerCase().includes(query.search.toLowerCase()));
  const page = paginate(filteredRows, query);
  return (
    <>
      <AdminListControls action={action} query={query} pageSizes={[10, 20, 50, 100]} />
      <div className="admin-table-wrap">
        <table>
          <thead><tr><th>{labels[0]}</th><th>{labels[1]}</th><th>点击</th><th>展现</th><th>CTR</th><th>平均排名</th></tr></thead>
          <tbody>
          {page.items.length ? page.items.map((row) => (
            <tr key={row.keys.join("|")}>
              <td><strong>{row.keys[0] || "-"}</strong></td>
              <td>{row.keys[1] ? hostPath(row.keys[1]) : "-"}</td>
              <td>{number(row.clicks)}</td>
              <td>{number(row.impressions)}</td>
              <td>{percent(row.ctr)}</td>
              <td>{position(row.position)}</td>
            </tr>
          )) : <tr><td colSpan={6}>暂无符合条件的 Google Search Console 数据。</td></tr>}
          </tbody>
        </table>
      </div>
      <AdminPagination action={action} query={query} {...page} />
    </>
  );
}

export default async function AdminGoogleRankingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = parseAdminListQuery(params, 20);
  const [snapshot, [activity, sitemap]] = await Promise.all([readGoogleSearchSnapshot(), readGoogleSearchActivity()]);
  const status = googleSearchConsoleStatus();
  const defaults = googleSearchDateRange();
  const syncState = Array.isArray(params.sync) ? params.sync[0] : params.sync;
  const lastAttempt = activity.at(-1);

  return (
    <AdminShell active="google-rankings">
      <div className="admin-title">
        <p className="eyebrow">Google Search Console</p>
        <h1>谷歌排名数据</h1>
        <p>从 Google Search Console 同步真实自然搜索关键词、页面、点击、展现、CTR 和平均排名。</p>
      </div>
      <section className="admin-panel">
        <div><p className="eyebrow">同步端口</p><h2>Search Console 数据同步</h2></div>
        <form className="admin-form-grid" action="/api/admin/google-search" method="post">
          <label>查询开始日期<input name="startDate" type="date" defaultValue={snapshot.startDate || defaults.startDate} required /></label>
          <label>查询结束日期<input name="endDate" type="date" defaultValue={snapshot.endDate || defaults.endDate} required /></label>
          <button type="submit">同步谷歌排名数据</button>
        </form>
        <dl className="admin-config-list">
          <div><dt>站点属性</dt><dd>{status.siteUrl}</dd></div>
          <div><dt>接口状态</dt><dd>{status.configured ? "已配置，可同步 Google Search Console。" : "未配置完整，需要添加 Google 服务账号环境变量。"}</dd></div>
          <div><dt>自动同步</dt><dd>每周一 17:00（北京时间）</dd></div>
          <div><dt>最近自动运行</dt><dd>{localTime(lastAttempt?.at)}{lastAttempt ? ` · ${lastAttempt.reason}` : ""}</dd></div>
          <div><dt>最后成功读取排名</dt><dd>{localTime(snapshot.syncedAt)}（北京时间）</dd></div>
          <div><dt>下方排名数据范围</dt><dd>{snapshot.syncedAt ? `${snapshot.startDate} 至 ${snapshot.endDate}（Search Console 日期）` : "尚无已同步数据"}</dd></div>
        </dl>
        {syncState === "ok" ? <p className="admin-login-notice">Google 排名数据同步完成。</p> : null}
        {syncState === "error" || snapshot.error ? <p className="admin-login-error" role="alert">Google 排名数据同步失败，仍显示最后一次成功的数据。</p> : null}
      </section>
      <section className="admin-panel"><div><h2>Google 地图提交记录</h2><p>仅在地图内容有变化或上次失败时提交。提交成功不等于已抓取或收录。</p></div><div className="admin-table-wrap"><table><thead><tr><th>地图</th><th>最近提交（北京时间）</th><th>结果</th></tr></thead><tbody>{sitemap?.results.length ? sitemap.results.map((item) => <tr key={item.sitemap}><td>{hostPath(item.sitemap)}</td><td>{localTime(item.submittedAt || sitemap.submittedAt)}</td><td>{item.ok ? "Google 已接收" : "提交失败"} · {item.status || "连接失败"}</td></tr>) : <tr><td colSpan={3}>暂无地图提交记录。</td></tr>}</tbody></table></div></section>
      <div className="admin-metrics">
        <article><span>点击</span><strong>{number(snapshot.totals.clicks)}</strong><small>Google 自然搜索</small></article>
        <article><span>展现</span><strong>{number(snapshot.totals.impressions)}</strong><small>搜索结果曝光</small></article>
        <article><span>CTR</span><strong>{percent(snapshot.totals.ctr)}</strong><small>点击率</small></article>
        <article><span>平均排名</span><strong>{position(snapshot.totals.position)}</strong><small>Search Console position</small></article>
      </div>
      <section className="admin-panel">
        <div><p className="eyebrow">关键词 + 页面</p><h2>排名明细</h2></div>
        <BarList rows={snapshot.queryPages} labels={["关键词", "排名页面"]} action="/admin/google-rankings" query={query} />
      </section>
      <section className="admin-panel">
        <div><p className="eyebrow">关键词</p><h2>搜索词表现</h2></div>
        <BarList rows={snapshot.queries} labels={["关键词", "页面"]} action="/admin/google-rankings" query={query} />
      </section>
      <section className="admin-panel">
        <div><p className="eyebrow">页面</p><h2>页面自然搜索表现</h2></div>
        <BarList rows={snapshot.pages} labels={["页面", ""]} action="/admin/google-rankings" query={query} />
      </section>
      <section className="admin-panel">
        <div><p className="eyebrow">维度拆分</p><h2>国家、设备与日期</h2></div>
        <div className="admin-two-col">
          <div className="admin-bar-list">{snapshot.countries.length ? snapshot.countries.map((row) => <p key={row.keys[0]}><span>{row.keys[0]}</span><strong>{number(row.clicks)} / {position(row.position)}</strong></p>) : <p><span>暂无国家数据</span><strong>0</strong></p>}</div>
          <div className="admin-bar-list">{snapshot.devices.length ? snapshot.devices.map((row) => <p key={row.keys[0]}><span>{row.keys[0]}</span><strong>{number(row.clicks)} / {position(row.position)}</strong></p>) : <p><span>暂无设备数据</span><strong>0</strong></p>}</div>
          <div className="admin-bar-list">{snapshot.dates.length ? snapshot.dates.slice(-14).map((row) => <p key={row.keys[0]}><span>{row.keys[0]}</span><strong>{number(row.clicks)} / {number(row.impressions)}</strong></p>) : <p><span>暂无日期数据</span><strong>0</strong></p>}</div>
          <div className="admin-bar-list">
            <p><span>服务账号邮箱</span><strong>{status.clientEmailConfigured ? "已配置" : "未配置"}</strong></p>
            <p><span>私钥</span><strong>{status.privateKeyConfigured ? "已配置" : "未配置"}</strong></p>
          </div>
        </div>
      </section>
    </AdminShell>
  );
}
