import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/content";
import { CUSTOMER_NOTIFICATION_EMAIL } from "@/lib/notifications";
import { ArrowRight, Mail, PackageCheck, Wrench } from "lucide-react";
import InnerPage, { Breadcrumbs, PageIntro } from "@/components/InnerPage";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";
import CustomerJourneyFields from "@/components/CustomerJourneyFields";

export const metadata: Metadata = {
  title: "Contact COWIN | Product Inquiry",
  description: "Send COWIN a product inquiry about electric dirt bikes, e-bikes, smart wheelchairs or accessories.",
  alternates: { canonical: absoluteUrl("/contact") },
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ sent?: string; product?: string }> }) {
  const [{ sent, product }, catalog] = await Promise.all([searchParams, listStorefrontProducts()]);
  return (
    <InnerPage><main className="cw-wrap cw-service">
      <Breadcrumbs items={[{ label: "Support" }]} /><PageIntro label="Customer support" title="Contact COWIN"><p>Questions about a model, a part or an order? Send your details to our team.</p></PageIntro>
      {sent === "1" ? <p className="cw-notice" role="status">Your inquiry was saved successfully. Our team will follow up using the contact details you provided.</p> : null}
      <section className="cw-service-grid">
        <form className="cw-form contact-form" action="/api/contact/inquiry" method="post">
          <h2>Product inquiry</h2>
          <input type="hidden" name="page" value="/contact" />
          <CustomerJourneyFields />
          <label><span>Name</span><input name="name" autoComplete="name" required /></label>
          <label><span>Email</span><input name="email" type="email" autoComplete="email" required /></label>
          <label><span>Phone</span><input name="phone" autoComplete="tel" /></label>
          <label><span>Company</span><input name="company" autoComplete="organization" /></label>
          <label><span>Country / Region</span><input name="country" autoComplete="country-name" /></label>
          <label><span>Product interest</span><select name="product" defaultValue={catalog.find((item) => item.slug === product)?.name || ""}>
            <option value="" disabled>Select product interest</option>
            {catalog.map((item) => <option value={item.name} key={item.slug}>{item.name}</option>)}
          </select></label>
          <label className="cw-wide"><span>How can we help?</span><textarea name="message" rows={5} placeholder="Tell us what you need" required /></label>
          <div className="cw-wide"><button className="cw-button cw-primary" type="submit">Submit inquiry <ArrowRight size={16} /></button></div>
        </form>
        <aside className="cw-contact-list"><div><strong><Mail size={18} /> Email support</strong><a href={`mailto:${CUSTOMER_NOTIFICATION_EMAIL}`}>{CUSTOMER_NOTIFICATION_EMAIL}</a></div><div><strong><PackageCheck size={18} /> Order support</strong><p>Include your order number if you already placed an order.</p></div><div><strong><Wrench size={18} /> Parts fitment</strong><p>Include your model and part number when available.</p></div></aside>
      </section>
    </main></InnerPage>
  );
}
