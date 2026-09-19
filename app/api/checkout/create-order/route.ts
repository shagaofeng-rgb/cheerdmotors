import { createStoreOrder, appendAnalyticsEvent } from "@/lib/commerceStore";
import { notifyOrder } from "@/lib/notifications";
import { productSlugs, type CheckoutProductSlug } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function str(value: unknown, limit = 240) {
  return String(value || "").trim().slice(0, limit);
}

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => ({}));
  const productSlug = str(payload.productSlug) as CheckoutProductSlug;
  if (!productSlugs.includes(productSlug)) return Response.json({ message: "Invalid product" }, { status: 400 });
  const customer = { name: str(payload.name), email: str(payload.email), phone: str(payload.phone), company: str(payload.company), country: str(payload.country), address: str(payload.address, 500), message: str(payload.message, 1000) };
  if (!customer.name || !customer.country || !validEmail(customer.email) || !customer.address) return Response.json({ message: "Name, valid email, country and shipping address are required." }, { status: 400 });
  let order;
  try {
    order = await createStoreOrder({
      productSlug,
      variantId: str(payload.variantId, 120),
      quantity: Number(payload.quantity || 1),
      paymentMethod: payload.paymentMethod === "card" ? "card" : payload.paymentMethod === "bank_transfer" ? "bank_transfer" : "manual_quote",
      customer,
      idempotencyKey: str(payload.idempotencyKey, 120).replace(/[^a-zA-Z0-9_-]/g, ""),
    });
  } catch (error) {
    return Response.json({ message: error instanceof Error ? error.message : "Unable to create order" }, { status: 400 });
  }
  try {
    await appendAnalyticsEvent({ id: `${Date.now()}-order-created`, type: "order_created", visitorId: str(payload.visitorId) || "checkout", sessionId: str(payload.sessionId) || order.id, page: "/checkout", pageTitle: "Checkout order created", referrer: str(payload.referrer), country: order.customer.country, city: "", device: str(payload.device) || "Unknown", browser: str(payload.browser) || "Checkout", os: str(payload.os) || "Unknown", timestamp: new Date().toISOString(), payload: { orderId: order.id, productSlug, name: order.customer.name, email: order.customer.email, phone: order.customer.phone, company: order.customer.company } });
  } catch {
    // The order is durable already; analytics must not turn a successful order into a retry and duplicate it.
  }
  const notification = await notifyOrder({ name: order.customer.name, email: order.customer.email, phone: order.customer.phone, company: order.customer.company, country: order.customer.country, product: order.productName, message: order.customer.message, page: "/checkout", address: order.customer.address, orderId: order.id, createdAt: new Date().toISOString() });
  const configuredPaymentUrl = String(process.env.OCEANPAYMENT_CHECKOUT_URL || "").trim();
  const paymentUrl = payload.paymentMethod === "card" && configuredPaymentUrl ? `${configuredPaymentUrl}${configuredPaymentUrl.includes("?") ? "&" : "?"}orderId=${encodeURIComponent(order.id)}` : "";
  return Response.json({ ok: true, order, notification: notification.ok ? "sent" : "saved", paymentUrl, checkoutUrl: `/checkout?orderId=${encodeURIComponent(order.id)}` });
}
