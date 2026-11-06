import AdminShell from "@/components/AdminShell";
import { readAdminStore } from "@/lib/backendStore";
import { durableStoreConfigured } from "@/lib/durableStore";
import { googleSearchConsoleStatus } from "@/lib/googleSearchConsole";
import { CUSTOMER_NOTIFICATION_EMAIL, notificationStatus, readNotificationHistory } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ settings }, history, feedback] = await Promise.all([readAdminStore(), readNotificationHistory(), searchParams]);
  const stableStore = durableStoreConfigured();
  const googleSearch = googleSearchConsoleStatus();
  const blobReady = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const notifications = notificationStatus();
  const notificationLabels = { started: "正在提交", accepted: "服务商已接收", sent: "历史提交成功", failed: "提交失败", skipped: "未尝试发送" };
  const kinds = { inquiry: "询盘", order: "订单申请", newsletter: "订阅" };
  return (
    <AdminShell active="settings">
      <div className="admin-title"><p className="eyebrow">系统配置</p><h1>系统设置</h1><p>管理公司信息、邮箱通知、支付接口和隐私合规准备状态。</p></div>
      <section className="admin-panel">
        <div><h2>公司资料</h2></div>
        <form className="admin-form-grid" action="/api/admin/settings" method="post">
          <label>公司名称<input name="companyName" defaultValue={settings.companyName} maxLength={160} required /></label>
          <label>WhatsApp<input name="whatsapp" defaultValue={settings.whatsapp} maxLength={80} /></label>
          <label>公司地址<textarea name="address" defaultValue={settings.address} maxLength={600} /></label>
          <button type="submit">保存公司资料</button>
        </form>
        {feedback.saved === "1" ? <p className="admin-login-notice" role="status">公司资料已保存。</p> : null}
        {feedback.error ? <p className="admin-login-error" role="alert">未能保存公司资料，请检查名称并重试。</p> : null}
        <dl className="admin-config-list"><div><dt>客户联系与通知收件邮箱</dt><dd>{CUSTOMER_NOTIFICATION_EMAIL}</dd></div><div><dt>订单申请币种</dt><dd>USD</dd></div></dl>
      </section>
      <section className="admin-panel"><div><p className="eyebrow">环境变量检查</p><h2>生产环境必须配置</h2></div><dl className="admin-config-list"><div><dt>后台登录</dt><dd>ADMIN_EMAIL, ADMIN_PASSWORD_HASH 或 ADMIN_PASSWORD, ADMIN_JWT_SECRET</dd></div><div><dt>订单存储</dt><dd>{stableStore ? "已连接 KV / Upstash Redis，订单和会员数据会稳定保存。" : "待连接 Upstash Redis；需要 KV_REST_API_URL + KV_REST_API_TOKEN，或 UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN。"}</dd></div><div><dt>图片上传</dt><dd>{blobReady ? "已连接 Vercel Blob，媒体库支持图片上传。" : "需要 BLOB_READ_WRITE_TOKEN。"}</dd></div><div><dt>Google 排名数据</dt><dd>{googleSearch.configured ? `已连接 ${googleSearch.siteUrl}` : "需要 GOOGLE_SEARCH_CONSOLE_SITE_URL, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY。"}</dd></div><div><dt>客户表单邮件</dt><dd>{notifications.deliveryConfigured ? `联系、订单和订阅表单会发送到 ${notifications.to}。` : `收件人已固定为 ${notifications.to}；还需要 RESEND_API_KEY 和已验证发件人 RESEND_FROM。`}</dd></div><div><dt>支付</dt><dd>后续按 COWIN 收款通道接入；当前为人工报价/订单记录模式。</dd></div></dl></section>
      <section className="admin-panel"><div><h2>通知记录</h2><p>最近 30 条 · 北京时间 · 服务商接收不代表收件箱已送达</p></div>
        {!notifications.deliveryConfigured && <p className="admin-login-error" role="alert">发信尚未配置。请在后台查看已保存的线索与订单。</p>}
        <div className="admin-table-wrap"><table><thead><tr><th>时间</th><th>类型</th><th>业务编号</th><th>状态</th><th>结果</th></tr></thead><tbody>
          {history.length ? history.slice().reverse().map((entry, index) => <tr key={`${entry.startedAt}-${entry.reference || index}-${entry.status}`}><td>{new Date(entry.completedAt || entry.startedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}</td><td>{kinds[entry.type]}</td><td>{entry.reference || "—"}</td><td>{notificationLabels[entry.status]}</td><td>{entry.reason || entry.providerId || "—"}</td></tr>) : <tr><td colSpan={5}>暂无通知记录。</td></tr>}
        </tbody></table></div>
      </section>
    </AdminShell>
  );
}
