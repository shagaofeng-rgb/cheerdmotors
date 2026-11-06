import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { absoluteUrl } from "@/lib/content";
import { CUSTOMER_NOTIFICATION_EMAIL } from "@/lib/notifications";
import { Mail, PackageCheck, Wrench } from "lucide-react";
import InnerPage, { Breadcrumbs, PageIntro } from "@/components/InnerPage";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";
import ContactInquiryForm from "@/components/ContactInquiryForm";

export const metadata: Metadata = {
  title: "Contact COWIN | Product Inquiry",
  description: "Send COWIN a product inquiry about electric dirt bikes, e-bikes, smart wheelchairs or accessories.",
  alternates: { canonical: absoluteUrl("/contact") },
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string; product?: string; topic?: string }> }) {
  const [{ sent, error, product, topic }, catalog] = await Promise.all([searchParams, listStorefrontProducts()]);
  const confirmed = sent && /^IN-[a-f0-9-]{36}$/.test(sent) && (await cookies()).get("cowin_inquiry_receipt")?.value === sent;
  return (
    <InnerPage><main className="cw-wrap cw-service">
      <Breadcrumbs items={[{ label: "Support" }]} /><PageIntro label="Customer support" title="Contact COWIN"><p>Questions about a model, a part or an order? Send your details to our team.</p></PageIntro>
      {confirmed ? <p className="cw-notice" role="status">Your inquiry was saved. Our team will follow up using the contact details you provided.</p> : null}
      {error ? <p className="cw-notice" role="alert">{error === "invalid" ? "Enter your name, a valid email and a message." : "We could not save your inquiry. Please try again or email our support team."}</p> : null}
      <section className="cw-service-grid">
        <ContactInquiryForm products={catalog.map(({ slug, name }) => ({ slug, name }))} selectedProduct={catalog.find((item) => item.slug === product)?.name || ""} initialTopic={topic === "bulk" ? "Bulk quote / dealer inquiry" : "Product question"} fallbackKey={randomUUID()} />
        <aside className="cw-contact-list"><div><strong><Mail size={18} /> Email support</strong><a href={`mailto:${CUSTOMER_NOTIFICATION_EMAIL}`}>{CUSTOMER_NOTIFICATION_EMAIL}</a></div><div><strong><PackageCheck size={18} /> Order support</strong><p>Include your order number if you already placed an order.</p></div><div><strong><Wrench size={18} /> Parts fitment</strong><p>Include your model and part number when available.</p></div></aside>
      </section>
    </main></InnerPage>
  );
}
