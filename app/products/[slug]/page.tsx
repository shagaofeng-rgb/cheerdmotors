import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductDetailClient from "@/components/ProductDetailClient";
import InnerPage from "@/components/InnerPage";
import { absoluteUrl } from "@/lib/content";
import { productSlugs } from "@/lib/site";
import { getStorefrontProduct, listStorefrontProducts } from "@/lib/storefrontCatalog";
import { dualUnit } from "@/lib/productMeasurements";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return productSlugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getStorefrontProduct(slug);
  if (!product) return {};
  const category = ({ "electric-dirt-bikes": "Electric Dirt Bike", "electric-bikes": "Electric Bike", "electric-wheelchairs": "Power Wheelchair" } as Record<string, string>)[product.categorySlug || ""];
  const title = product.seoTitle && product.seoTitle !== `${product.name} | COWIN` ? product.seoTitle : `${product.name}${category ? ` ${category}` : ""} | COWIN`;
  const description = product.seoDescription && !/for electric mobility retail, dealer and support programs/i.test(product.seoDescription)
    ? product.seoDescription : product.shortDescription || product.description || `${product.name} specifications, availability and support.`;
  const url = absoluteUrl(`/products/${product.slug}`);
  const image = absoluteUrl(product.image);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images: [{ url: image, alt: product.name }], type: "website" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getStorefrontProduct(slug);
  if (!product) notFound();
  const relatedSlugs = new Set<string>(product.relatedIds || []);
  const related = (await listStorefrontProducts()).filter((item) => relatedSlugs.has(item.slug) || (!relatedSlugs.size && item.slug !== product.slug && item.categorySlug === product.categorySlug)).slice(0, 3);
  const productUrl = absoluteUrl(`/products/${product.slug}`);
  const imageUrls = (product.gallery?.length ? product.gallery : [product.image]).map((image) => absoluteUrl(image));
  const availability = product.stockStatus === "out_of_stock" || (product.inventory || 0) < 1 ? "OutOfStock" : product.stockStatus === "preorder" ? "PreOrder" : "InStock";
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
        { "@type": "ListItem", position: 2, name: product.category, item: absoluteUrl(product.categoryPath || "/") },
        { "@type": "ListItem", position: 3, name: product.name, item: productUrl },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      image: imageUrls,
      description: product.shortDescription || product.description || product.name,
      sku: product.sku || product.slug,
      brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
      additionalProperty: product.specifications?.filter((item) => item.value).map(({ label, value }) => ({ "@type": "PropertyValue", name: label, value: dualUnit(value) })),
      offers: product.priceAmount > 0 && product.allowDirectOrder !== false
        ? {
            "@type": "Offer",
            url: productUrl,
            priceCurrency: "USD",
            price: product.variants?.find((item) => item.inventory > 0)?.priceAmount ?? product.priceAmount,
            availability: `https://schema.org/${availability}`,
            itemCondition: "https://schema.org/NewCondition",
          }
        : undefined,
    },
  ];
  return (
    <InnerPage active={product.categoryPath}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <ProductDetailClient key={product.slug} product={product} related={related} />
    </InnerPage>
  );
}
