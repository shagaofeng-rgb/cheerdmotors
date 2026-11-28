import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { absoluteUrl } from "@/lib/content";
import { CUSTOMER_NOTIFICATION_EMAIL } from "@/lib/notifications";
import { Mail, PackageCheck, Wrench } from "lucide-react";
import InnerPage, { Breadcrumbs, PageIntro } from "@/components/InnerPage";
import { products, type ProductSlug } from "@/lib/site";
import ContactInquiryForm from "@/components/ContactInquiryForm";

export const metadata: Metadata = {
  title: "Contact COWIN | Product Inquiry",
  description: "Send COWIN a product inquiry about electric dirt bikes, e-bikes, smart wheelchairs or accessories.",
  alternates: { canonical: absoluteUrl("/contact") },
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string; product?: string; topic?: string }> }) {
  const { sent, error, product, topic } = await searchParams;
  const model = typeof product === "string" ? product.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180) : "";
  const selectedProduct = Object.hasOwn(products, model) ? products[model as ProductSlug].name : model;
  const confirmed = sent && /^IN-[a-f0-9-]{36}$/.test(sent) && (await cookies()).get("cowin_inquiry_receipt")?.value === sent;
  return (
    <InnerPage><main className="cw-wrap cw-service">
      <Breadcrumbs items={[{ label: "Support" }]} />
      <PageIntro label="Customer support" title="Contact COWIN">
        <p>For product questions, parts or order support, email us directly.</p>
        <p><a className="cw-button cw-primary" href={`mailto:${CUSTOMER_NOTIFICATION_EMAIL}`}><Mail size={18} aria-hidden="true" />{CUSTOMER_NOTIFICATION_EMAIL}</a></p>
      </PageIntro>
      {confirmed ? <p className="cw-notice" role="status">Your inquiry was saved. Our team will follow up using the contact details you provided.</p> : null}
      {error ? <p className="cw-notice" role="alert">{error === "invalid" ? "Enter your name, a valid email and a message." : "We could not save your inquiry. Please try again or email our support team."}</p> : null}
      <section className="cw-service-grid">
        <ContactInquiryForm selectedProduct={selectedProduct} initialTopic={topic === "bulk" ? "Bulk quote / dealer inquiry" : "Product question"} fallbackKey={randomUUID()} />
        <aside className="cw-contact-list"><div><strong><PackageCheck size={18} /> Order support</strong><p>Include your order number if you already placed an order.</p></div><div><strong><Wrench size={18} /> Parts fitment</strong><p>Include your model and part number when available.</p></div></aside>
      </section>
    </main></InnerPage>
  );
}
