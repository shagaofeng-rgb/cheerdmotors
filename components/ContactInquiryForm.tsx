"use client";

import { ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import CustomerJourneyFields from "@/components/CustomerJourneyFields";

export default function ContactInquiryForm({ products, selectedProduct, initialTopic, fallbackKey }: { products: { slug: string; name: string }[]; selectedProduct: string; initialTopic: string; fallbackKey: string }) {
  const [topic, setTopic] = useState(initialTopic);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ success: boolean; text: string } | null>(null);
  const submitting = useRef(false);
  const key = useRef(fallbackKey);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setStatus(null);
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await fetch("/api/contact/inquiry", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, idempotencyKey: key.current }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        setStatus({ success: false, text: result.message || "We could not save your inquiry. Please try again." });
        return;
      }
      key.current = globalThis.crypto.randomUUID();
      form.reset();
      setTopic(initialTopic);
      setStatus({ success: true, text: "Your inquiry was saved. Our team will follow up using the contact details you provided." });
    } catch {
      setStatus({ success: false, text: "We could not reach the server. Your details are still here; please try again." });
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return <form className="cw-form contact-form" action="/api/contact/inquiry" method="post" onSubmit={submit}>
    <h2>Product inquiry</h2>
    <input type="hidden" name="idempotencyKey" value={key.current} />
    <input hidden name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
    <CustomerJourneyFields />
    <label className="cw-wide"><span>Inquiry type</span><select name="topic" value={topic} onChange={(event) => setTopic(event.target.value)}><option>Product question</option><option>Bulk quote / dealer inquiry</option><option>Parts or order support</option></select></label>
    <label><span>Name</span><input name="name" autoComplete="name" maxLength={120} required /></label>
    <label><span>Email</span><input name="email" type="email" autoComplete="email" maxLength={180} required /></label>
    <label><span>Phone</span><input name="phone" type="tel" autoComplete="tel" maxLength={80} /></label>
    <label><span>Company</span><input name="company" autoComplete="organization" maxLength={120} /></label>
    <label><span>Country / Region</span><input name="country" autoComplete="country-name" maxLength={100} /></label>
    <label><span>Product interest</span><select name="product" defaultValue={selectedProduct}><option value="">Select a product</option>{products.map((item) => <option key={item.slug} value={item.name}>{item.name}</option>)}</select></label>
    {topic === "Bulk quote / dealer inquiry" ? <><label><span>Estimated quantity</span><input name="units" inputMode="numeric" maxLength={24} /></label><label><span>Requested delivery date or timeframe</span><input name="deliveryTiming" maxLength={120} /></label></> : null}
    <label className="cw-wide"><span>How can we help?</span><textarea name="message" rows={5} maxLength={2000} required /></label>
    <div className="cw-wide"><button className="cw-button cw-primary" type="submit" disabled={loading}>{loading ? "Submitting…" : "Submit inquiry"} <ArrowRight size={16} /></button></div>
    {status ? <p className="cw-wide cw-notice" role={status.success ? "status" : "alert"}>{status.text}</p> : null}
  </form>;
}
