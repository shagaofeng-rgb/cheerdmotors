import type { Metadata } from "next";
import InnerPage, { Breadcrumbs, PageIntro } from "@/components/InnerPage";
import { absoluteUrl } from "@/lib/content";

export const metadata: Metadata = {
  title: "Privacy Policy | COWIN",
  description: "How COWIN collects, uses, stores, and protects customer inquiry, order, and website analytics data.",
  alternates: { canonical: absoluteUrl("/privacy") },
};

export default function PrivacyPage() {
  return (
    <InnerPage><main className="cw-wrap cw-legal">
      <Breadcrumbs items={[{ label: "Privacy Policy" }]} /><PageIntro label="COWIN policies" title="Privacy Policy"><p>Last updated: July 10, 2026</p></PageIntro>
      <div className="cw-reading-layout"><nav className="cw-toc" aria-label="Policy sections"><strong>On this page</strong>{["Information We Collect","How We Use Information","Website Analytics","Data Storage","Email And Communications","Contact"].map((title, index) => <a key={title} href={`#policy-${index}`}>{title}</a>)}</nav><article className="cw-reading cw-policy-copy">
        <h2 id="policy-0">Information We Collect</h2>
        <p>COWIN collects information that customers submit through inquiry forms, contact forms, checkout flows, newsletter subscriptions, and support requests. This may include name, email, phone number, company, country, product interest, shipping details, and message content.</p>
        <h2 id="policy-1">How We Use Information</h2>
        <p>We use submitted information to respond to inquiries, prepare quotations, process orders, arrange shipping, provide after-sales support, improve website performance, and understand product demand.</p>
        <h2 id="policy-2">Website Analytics</h2>
        <p>We collect basic website interaction data such as page views, referral source, device type, product views, checkout steps, and inquiry events. This data is used for internal operations, conversion analysis, SEO reporting, and customer service follow-up.</p>
        <h2 id="policy-3">Data Storage</h2>
        <p>Customer, order, content, media, and analytics data may be stored in secure cloud services connected to the COWIN website. Access is limited to authorized administrators.</p>
        <h2 id="policy-4">Email And Communications</h2>
        <p>If you submit an inquiry or subscribe to updates, we may contact you by email or other contact details you provide. You can request removal from marketing communication at any time.</p>
        <h2 id="policy-5">Contact</h2>
        <p>For privacy requests, contact us through the website contact page or the published COWIN support email.</p>
      </article></div>
    </main></InnerPage>
  );
}
