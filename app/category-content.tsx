import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MessageSquare } from "lucide-react";
import InnerPage, { Breadcrumbs, PageIntro } from "@/components/InnerPage";
import CatalogGrid from "@/components/CatalogGrid";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";

type Category = { slug: string; label: string; title: string; description: string; comparison: string; specs: string[] };

export const categoryPages: Record<string, Category> = {
  dirtBikes: { slug: "electric-dirt-bikes", label: "Off-road lineup", title: "Electric dirt bikes", description: "Two platforms. Compare power, handling and the parts that keep you riding.", comparison: "Compare power platforms", specs: ["Power System", "Peak Power", "Top Speed", "Max Torque"] },
  eBikes: { slug: "electric-bikes", label: "Everyday riding", title: "Electric bikes", description: "Find the right frame for commuting, errands and comfort on daily rides.", comparison: "Compare frame styles", specs: ["Frame", "Use Case", "Suspension"] },
  wheelchairs: { slug: "electric-wheelchairs", label: "Daily mobility", title: "Electric wheelchairs", description: "Review the SMART B02 capacity, range and motor configuration before choosing.", comparison: "SMART B02 at a glance", specs: ["Capacity", "Range", "Motors"] },
  accessories: { slug: "accessories", label: "COWIN service parts", title: "Parts & accessories", description: "Find batteries, chargers and service parts for compatible COWIN models.", comparison: "Check model compatibility", specs: ["Compatibility", "Part Type"] },
};

export async function CategoryPage({ data }: { data: Category }) {
  const items = (await listStorefrontProducts()).filter((product) => product.categorySlug === data.slug);
  return <InnerPage active={`/${data.slug}`} footer={<CategoryFooter />}>
    <main>
      {data.slug === "electric-dirt-bikes" ? <section className="cw-category-hero"><Image src="/volt-lab/source/xtreme_lifestyle.webp" alt="COWIN electric dirt bike outdoors" fill sizes="100vw" preload /><div className="cw-wrap"><div><p className="cw-kicker">{data.label}</p><h1>{data.title}</h1><p>{data.description}</p></div></div></section> : <div className="cw-wrap"><Breadcrumbs items={[{ label: data.title }]} /><PageIntro label={data.label} title={data.title}><p>{data.description}</p></PageIntro></div>}
      <CatalogGrid products={items} parts={data.slug === "accessories"} />
      <div className="cw-wrap">
        {items.length > 0 && <section className="cw-band" id="compare"><h2>{data.comparison}</h2><div className="cw-scroll-table" role="region" tabIndex={0} aria-label={data.comparison}><table><thead><tr><th scope="col">Specification</th>{items.map((item) => <th scope="col" key={item.slug}><Link href={`/products/${item.slug}`}>{item.name}</Link></th>)}</tr></thead><tbody>{data.specs.map((label) => <tr key={label}><th scope="row">{label}</th>{items.map((item) => <td key={item.slug}>{item.specifications?.find((spec) => spec.label === label)?.value || "See model details"}</td>)}</tr>)}</tbody></table></div></section>}
        <section className="cw-band cw-support"><div><h2>Questions before you order?</h2><p>Confirm fit, availability or delivery with COWIN.</p></div><Link className="cw-button" href="/contact">Contact support <MessageSquare size={17} /></Link></section>
      </div>
    </main>
  </InnerPage>;
}

function CategoryFooter() {
  return <footer className="cw-footer"><div className="cw-wrap"><div><Link className="brand" href="/">COWIN</Link><p>Electric mobility.</p><nav aria-label="Footer"><Link href="/contact">Support</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></div><form className="cw-newsletter" action="/api/newsletter/subscribe" method="post"><label htmlFor="category-email">Product updates</label><input type="hidden" name="source" value="category-footer" /><div><input id="category-email" type="email" name="email" placeholder="Email address" autoComplete="email" required /><button className="cw-button cw-primary" type="submit" aria-label="Subscribe to product updates"><ArrowRight size={18} /></button></div></form></div></footer>;
}
