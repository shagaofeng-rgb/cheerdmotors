import { notFound } from "next/navigation";
import AdminOrderActions from "@/components/AdminOrderActions";
import AdminShell from "@/components/AdminShell";
import { findStoreOrder, orderItemLabels, readAuthorizationRecords, readRefundRecords, readShipmentRecords } from "@/lib/commerceStore";

export const dynamic = "force-dynamic";

function money(value: number) {
  return `USD ${value.toLocaleString()}`;
}

function JsonBlock({ value }: { value: unknown }) {
  return <pre className="admin-json">{JSON.stringify(value, null, 2)}</pre>;
}

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const order = await findStoreOrder(orderId);
  if (!order) notFound();
  const [refunds, shipments, authorizations] = await Promise.all([readRefundRecords(), readShipmentRecords(), readAuthorizationRecords()]);
  return (
    <AdminShell active="orders">
      <div className="admin-title"><p className="eyebrow">订单详情</p><h1>{order.id}</h1><p>{orderItemLabels(order).join("; ")} · {money(order.total)}</p></div>
      {order.items?.length ? <section className="admin-panel"><h2>商品明细</h2><div className="admin-table-wrap"><table><thead><tr><th>商品</th><th>选项 / SKU</th><th>数量</th><th>单价</th><th>小计</th></tr></thead><tbody>{order.items.map((item) => <tr key={`${item.productSlug}:${item.variantId || ""}`}><td>{item.productName}</td><td>{item.variantLabel} / {item.sku || "-"}</td><td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td>{money(item.subtotal)}</td></tr>)}</tbody></table></div></section> : null}
      <section className="admin-detail-grid">
        <article className="admin-panel"><h2>Buyer</h2><dl className="admin-detail-list"><div><dt>Name</dt><dd>{order.customer.name}</dd></div><div><dt>Email</dt><dd>{order.customer.email}</dd></div><div><dt>Phone</dt><dd>{order.customer.phone}</dd></div><div><dt>Country</dt><dd>{order.customer.country}</dd></div><div><dt>Address</dt><dd>{order.customer.address}</dd></div></dl></article>
        <article className="admin-panel"><h2>Status</h2><dl className="admin-detail-list"><div><dt>Order</dt><dd>{order.status}</dd></div><div><dt>Gateway</dt><dd>{order.gatewayStatus}</dd></div><div><dt>Payment ID</dt><dd>{order.paymentId || order.transactionId || "Waiting"}</dd></div><div><dt>Refund</dt><dd>{order.refundStatus || "None"}</dd></div><div><dt>Shipment</dt><dd>{order.shipmentStatus}</dd></div><div><dt>Tracking</dt><dd>{order.trackingNumber || "Not shipped"}</dd></div></dl></article>
      </section>
      <section className="admin-panel"><h2>订单操作</h2><AdminOrderActions orderId={order.id} /></section>
      <section className="admin-detail-grid">
        <article className="admin-panel"><h2>Shipment records</h2>{shipments.filter((item) => item.orderId === order.id).length ? shipments.filter((item) => item.orderId === order.id).reverse().map((item) => <JsonBlock key={item.id} value={item} />) : <p>No shipment records yet.</p>}</article>
        <article className="admin-panel"><h2>Refund records</h2>{refunds.filter((item) => item.orderId === order.id).length ? refunds.filter((item) => item.orderId === order.id).reverse().map((item) => <JsonBlock key={item.id} value={item} />) : <p>No refund records yet.</p>}</article>
        <article className="admin-panel"><h2>Authorization records</h2>{authorizations.filter((item) => item.orderId === order.id).length ? authorizations.filter((item) => item.orderId === order.id).reverse().map((item) => <JsonBlock key={item.id} value={item} />) : <p>No authorization records yet.</p>}</article>
      </section>
    </AdminShell>
  );
}
