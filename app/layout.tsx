import type { Metadata } from "next";
import { Suspense } from "react";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import { SITE_URL } from "@/lib/content";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "COWIN | Intelligent Electric Mobility", template: "%s" },
  description:
    "COWIN electric dirt bikes, e-bikes, smart mobility platforms, and support programs.",
  openGraph: { siteName: "COWIN", type: "website" },
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": [{ "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: "COWIN", url: SITE_URL, logo: `${SITE_URL}/icon.svg` }, { "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: SITE_URL, name: "COWIN", publisher: { "@id": `${SITE_URL}/#organization` } }] }) }} />
        <Suspense fallback={null}>
          <AnalyticsTracker />
        </Suspense>
      </body>
    </html>
  );
}
