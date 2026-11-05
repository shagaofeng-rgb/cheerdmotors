"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import type { SiteProduct } from "@/lib/site";
import CustomerJourneyFields from "@/components/CustomerJourneyFields";
import { Breadcrumbs, PageIntro } from "@/components/InnerPage";

type Props = {
  product: SiteProduct | null;
  quantity: number;
  variantId: string;
  existingOrderId: string;
};

function money(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

export default function CheckoutClient({ product, quantity, variantId, existingOrderId }: Props) {
  const variant = product?.variants?.find((item) => item.id === variantId) || product?.variants?.[0] || null;
  const available = product?.stockStatus === "out_of_stock" ? 0 : variant?.inventory ?? product?.inventory ?? 99;
  const safeQuantity = Math.max(1, Math.min(Number.isFinite(quantity) ? Math.trunc(quantity) : 1, available));
  const unitPrice = variant?.priceAmount || product?.priceAmount || 0;
  const total = unitPrice * safeQuantity;
  const [status, setStatus] = useState(existingOrderId ? `Order ${existingOrderId} is ready for review.` : "");
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(Boolean(existingOrderId));
  const [paymentUrl, setPaymentUrl] = useState("");
  const idempotencyKey = useRef(globalThis.crypto?.randomUUID?.() || `checkout_${Date.now()}_${Math.random().toString(16).slice(2)}`);
  const variantLabel = variant?.label || "Standard";

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product || available < 1 || completed || loading) return;
    setLoading(true);
    setStatus("");
    const formData = new FormData(event.currentTarget);
    const payload = Object.fromEntries(formData.entries());
    payload.idempotencyKey = idempotencyKey.current;
    try {
      const response = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        setStatus(result.message || "Unable to create order. Please check your information.");
        return;
      }
      setPaymentUrl(result.paymentUrl || "");
      setCompleted(true);
      setStatus(`Order ${result.order.id} created. ${result.paymentUrl ? "Continue to secure payment." : "Payment link will be confirmed after order review."}`);
    } catch {
      setStatus("Unable to reach checkout. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!product) {
    return (
      <main className="cw-wrap cw-service">
        <Breadcrumbs items={[{ label: "Checkout" }]} /><PageIntro label="Checkout" title={existingOrderId ? "Order review" : "Choose a product first"}><p>{status || "Open a product detail page to start your order."}</p></PageIntro>
        <Link className="cw-button cw-primary" href="/#products">Shop products <ArrowRight size={17} /></Link>
      </main>
    );
  }

  return (
    <main className="cw-wrap cw-service">
      <Breadcrumbs items={[{ label: "Checkout" }]} /><PageIntro label="Checkout" title="Confirm your order"><p>Enter delivery and contact details for order review.</p></PageIntro>
      <section className="cw-service-grid">
        <form className="cw-form" onSubmit={submitOrder}>
          <h2>Contact &amp; delivery</h2>
          <input type="hidden" name="productSlug" value={product.slug} />
          <input type="hidden" name="variantId" value={variant?.id || ""} />
          <input type="hidden" name="quantity" value={safeQuantity} />
          <input type="hidden" name="paymentMethod" value="card" />
          <CustomerJourneyFields />
          <label>Name<input name="name" required autoComplete="name" /></label>
          <label>Email<input name="email" type="email" required autoComplete="email" /></label>
          <label>Phone<input name="phone" autoComplete="tel" /></label>
          <label>Company<input name="company" autoComplete="organization" /></label>
          <label>Country<input name="country" required autoComplete="country-name" /></label>
          <label className="cw-wide">Shipping address<textarea name="address" required rows={4} /></label>
          <label className="cw-wide">Message<textarea name="message" rows={3} placeholder="Optional order notes" /></label>
          <div className="cw-wide cw-inline-links"><button className="cw-button cw-primary" type="submit" disabled={loading || completed || available < 1}>{loading ? "Creating order..." : completed ? "Order created" : available < 1 ? "Out of stock" : "Create order"} <ArrowRight size={17} /></button>
          {paymentUrl ? <a className="cw-button" href={paymentUrl}>Continue to secure payment</a> : null}</div>
          {status ? <p className="cw-wide cw-notice" role="status">{status}</p> : null}
        </form>
        <aside className="cw-order-summary">
          <h2>Order summary</h2>
          <div className="cw-order-item"><Image src={variant?.image || product.image} alt={product.name} width={120} height={90} unoptimized={(variant?.image || product.image).startsWith("https://")} /><div><strong>{product.name}</strong><p>{variantLabel}</p></div></div>
          <dl className="cw-spec-table">
            <div><dt>Unit price</dt><dd>{money(unitPrice)}</dd></div>
            <div><dt>Quantity</dt><dd>{safeQuantity}</dd></div>
            <div><dt>Shipping</dt><dd>Confirmed after review</dd></div>
            <div><dt>Total</dt><dd>{money(total)}</dd></div>
          </dl>
          <p className="cw-payment-note"><ShieldCheck size={18} /> Card details are handled by the payment provider.</p>
        </aside>
      </section>
    </main>
  );
}
