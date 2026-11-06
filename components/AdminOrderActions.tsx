"use client";

import { useState } from "react";

async function postForm(orderId: string, form: HTMLFormElement) {
  const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/shipment`, { method: "POST", body: new FormData(form) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Request failed");
  return result;
}

export default function AdminOrderActions({ orderId }: { orderId: string }) {
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setStatus("正在保存…");
    try {
      await postForm(orderId, event.currentTarget);
      setStatus("物流已保存。");
      window.location.reload();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "保存失败");
      setLoading(false);
    }
  }
  return (
    <div className="admin-action-grid">
      <form onSubmit={handleSubmit}>
        <h3>物流记录</h3>
        <input name="logisticsProvider" aria-label="承运商" placeholder="承运商" required />
        <input name="trackingNumber" aria-label="物流单号" placeholder="物流单号 / 提单号" required />
        <input name="trackingUrl" type="url" aria-label="物流链接" placeholder="物流链接（可选）" />
        <select name="shipmentStatus" aria-label="物流状态" defaultValue="shipped">
          <option value="shipped">已发货</option>
          <option value="in_transit">运输中</option>
          <option value="delivered">已送达</option>
          <option value="returned">已退回</option>
        </select>
        <input name="shippedAt" aria-label="发货时间" type="datetime-local" />
        <input name="estimatedDeliveryAt" aria-label="预计送达时间" type="datetime-local" />
        <textarea name="customerVisibleNote" aria-label="物流备注" placeholder="物流备注" />
        <button className="button primary small" type="submit" disabled={loading}>保存物流</button>
      </form>
      <div><h3>支付操作</h3><p>当前为人工订单申请，未连接在线退款或预授权。</p></div>
      {status ? <p className="admin-action-status" role="status">{status}</p> : null}
    </div>
  );
}
