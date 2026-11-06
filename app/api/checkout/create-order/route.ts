import { NextResponse } from "next/server";
import { createStoreOrder, appendAnalyticsEvent } from "@/lib/commerceStore";
import { notifyCustomerSubmission } from "@/lib/notifications";
import { parseCheckoutSelections } from "@/lib/checkout";
import { customerRequestFailure, CustomerRequestError, field, limitCustomerRequest, readCustomerRequest, requestKey, validEmail } from "@/lib/customerRequests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const payload = await readCustomerRequest(request);
    const legacyQuantity = typeof payload.quantity === "string" && /^\d+$/.test(payload.quantity) ? Number(payload.quantity) : payload.quantity;
    const selections = parseCheckoutSelections(payload.items ?? [{ productSlug: payload.productSlug, variantId: payload.variantId, quantity: legacyQuantity ?? 1 }]);
    if (!selections) throw new CustomerRequestError("Choose valid products and whole quantities from 1 to 99.");
    const customer = { name: field(payload.name, 120), email: field(payload.email, 180).toLowerCase(), phone: field(payload.phone, 80), company: field(payload.company, 120), country: field(payload.country, 100), address: field(payload.address, 500), message: field(payload.message, 1000) };
    if (!customer.name || !customer.country || !validEmail(customer.email) || !customer.address) throw new CustomerRequestError("Name, valid email, country and shipping address are required.");
    const expectedSubtotalCents = payload.expectedSubtotalCents;
    if (expectedSubtotalCents !== undefined && (typeof expectedSubtotalCents !== "number" || !Number.isSafeInteger(expectedSubtotalCents) || expectedSubtotalCents <= 0)) throw new CustomerRequestError("Invalid order summary.");
    const idempotencyKey = requestKey(payload.idempotencyKey);
    await limitCustomerRequest(request, "checkout", 24);
    const { order, created } = await createStoreOrder({ selections, expectedSubtotalCents, customer, idempotencyKey });
    if (created) {
      try {
        await appendAnalyticsEvent({ id: `${order.id}-created`, type: "order_created", visitorId: field(payload.visitorId, 160) || order.id, sessionId: field(payload.sessionId, 160) || order.id, page: "/checkout", pageTitle: "Order request created", referrer: field(payload.referrer), country: order.customer.country, city: "", device: field(payload.device, 40) || "Unknown", browser: field(request.headers.get("user-agent"), 260) || "Checkout", os: field(payload.os, 80) || "Unknown", timestamp: order.createdAt, payload: { orderId: order.id, productSlug: order.productSlug } });
      } catch { console.error("order_analytics_unavailable"); }
    }
    const products = (order.items || []).map((item) => `${item.productName} (${item.variantLabel}) x ${item.quantity}`).join("; ");
    const notification = await notifyCustomerSubmission("order", order.id, { ...order.customer, product: products || order.productName, page: "/checkout", orderId: order.id, createdAt: order.createdAt });
    const response = NextResponse.json({ ok: true, order: { id: order.id }, notification, checkoutUrl: `/checkout?orderId=${encodeURIComponent(order.id)}` }, { status: 200, headers: { "Cache-Control": "no-store" } });
    if (order.receiptToken) response.cookies.set("cowin_order_receipt", order.receiptToken, { httpOnly: true, secure: process.env.VERCEL === "1", sameSite: "lax", path: "/checkout", maxAge: 60 * 60 * 24 });
    return response;
  } catch (error) {
    return customerRequestFailure(error, "order");
  }
}
