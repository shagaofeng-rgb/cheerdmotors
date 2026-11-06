"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import CustomerJourneyFields from "@/components/CustomerJourneyFields";
import { Breadcrumbs, PageIntro } from "@/components/InnerPage";
import { CART_STORAGE_KEY, checkoutMoney, checkoutSubtotal, type CartItem, type CheckoutLine } from "@/lib/checkout";

function removeRequestedItems(items: CheckoutLine[]) {
  try {
    const bag = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]") as CartItem[];
    if (!Array.isArray(bag)) return;
    const quantities = new Map(items.map((item) => [`${item.productSlug}:${item.variantId || ""}`, item.quantity]));
    const remaining = bag.flatMap((line) => {
      const key = `${line.productSlug}:${line.variantId || ""}`;
      const requested = quantities.get(key) || 0;
      quantities.set(key, Math.max(0, requested - line.quantity));
      return line.quantity > requested ? [{ ...line, quantity: line.quantity - requested }] : [];
    });
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(remaining));
    window.dispatchEvent(new Event("cheerdmoto:add_to_cart"));
  } catch { /* The saved order is independent of browser storage. */ }
}

export default function CheckoutClient({ items, notice, receipt, fromBag }: { items: CheckoutLine[]; notice: string; receipt: string; fromBag: boolean }) {
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmed, setConfirmed] = useState(receipt);
  const requestId = useRef("");
  const submitting = useRef(false);
  const subtotal = checkoutSubtotal(items);

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!items.length || confirmed || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setStatus("");
    const fields = Object.fromEntries(new FormData(event.currentTarget).entries());
    requestId.current ||= globalThis.crypto.randomUUID();
    const selections = items.map(({ productSlug, variantId, quantity }) => ({ productSlug, variantId, quantity }));
    try {
      const response = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, items: selections, expectedSubtotalCents: Math.round(subtotal * 100), idempotencyKey: requestId.current }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok || typeof result.order?.id !== "string") {
        setStatus(result.message || "Unable to save your order request. Please try again.");
        return;
      }
      if (fromBag) removeRequestedItems(items);
      setConfirmed(result.order.id);
      window.history.replaceState(null, "", `/checkout?orderId=${encodeURIComponent(result.order.id)}`);
    } catch {
      setStatus("Unable to reach checkout. Please try again.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  if (confirmed || !items.length) {
    return (
      <main className="cw-wrap cw-service">
        <Breadcrumbs items={[{ label: "Checkout" }]} />
        <PageIntro label="Checkout" title={confirmed ? "Order request received" : notice ? "Check your selection" : "Choose a product first"}>
          <p role={confirmed ? "status" : undefined}>{confirmed ? `Reference: ${confirmed}. No payment was taken. We’ll contact you to confirm delivery and payment options.` : notice || "Open a product detail page to start your order."}</p>
        </PageIntro>
        <Link className="cw-button cw-primary" href="/#choose-your-ride">Shop products <ArrowRight size={17} /></Link>
      </main>
    );
  }

  return (
    <main className="cw-wrap cw-service">
      <Breadcrumbs items={[{ label: "Checkout" }]} />
      <PageIntro label="Checkout" title="Review your order request"><p>Confirm your selection and share your delivery details.</p></PageIntro>
      <section className="cw-service-grid cw-checkout-grid">
        <aside className="cw-order-summary" aria-label="Order summary">
          <h2>Order summary</h2>
          {items.map((item) => <div className="cw-order-item" key={`${item.productSlug}:${item.variantId || ""}`}>
            <Image src={item.image} alt="" width={120} height={90} unoptimized={item.image.startsWith("https://")} />
            <div><strong>{item.productName}</strong><p>{item.variantLabel} · Qty {item.quantity}</p><p>{checkoutMoney(item.unitPrice)} each · {checkoutMoney(item.subtotal)}</p></div>
          </div>)}
          <dl className="cw-spec-table"><div><dt>Product subtotal (USD)</dt><dd>{checkoutMoney(subtotal)}</dd></div><div><dt>Shipping and taxes</dt><dd>Confirmed after review</dd></div></dl>
          <p className="cw-payment-note"><ShieldCheck size={18} /> No payment is collected with this request.</p>
        </aside>
        <form className="cw-form" onSubmit={submitOrder}>
          <h2>Contact &amp; delivery</h2>
          <CustomerJourneyFields />
          <label>Name<input name="name" required maxLength={120} autoComplete="name" /></label>
          <label>Email<input name="email" type="email" required maxLength={180} autoComplete="email" /></label>
          <label>Phone<input name="phone" type="tel" maxLength={80} autoComplete="tel" /></label>
          <label>Company<input name="company" maxLength={120} autoComplete="organization" /></label>
          <label>Country / Region<input name="country" required maxLength={100} autoComplete="country-name" /></label>
          <label className="cw-wide">Shipping address<textarea name="address" required rows={4} maxLength={500} autoComplete="street-address" /></label>
          <label className="cw-wide">Order notes<textarea name="message" rows={3} maxLength={1000} /></label>
          <div className="cw-wide"><button className="cw-button cw-primary" type="submit" disabled={loading}>{loading ? "Submitting…" : "Submit order request"} <ArrowRight size={17} /></button></div>
          {status ? <p className="cw-wide cw-notice" role="alert">{status}</p> : null}
        </form>
      </section>
    </main>
  );
}
