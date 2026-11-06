import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { SiteProduct } from "@/lib/site";

export function productPrice(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export default function StoreProductCard({ product, eager = false }: { product: SiteProduct; eager?: boolean }) {
  const href = `/products/${product.slug}`;
  return <article className="cw-card category-product-card">
    <Link className="cw-product-art" href={href} aria-label={`View ${product.name}`}><Image src={product.image} alt={product.name} fill sizes="(max-width: 720px) 48vw, 34vw" loading={eager ? "eager" : "lazy"} unoptimized={product.image.startsWith("https://")} /></Link>
    <div className="cw-card-body"><span className="cw-tag">{product.category}</span><h3><Link href={href}>{product.name}</Link></h3><p>{product.specs.slice(0, 2).join(" / ")}</p>
      <div className="cw-card-foot"><strong>{product.priceAmount > 0 ? productPrice(product.priceAmount) : "Request pricing"}</strong><Link className="cw-button" href={href}>View details <ArrowRight size={16} aria-hidden="true" /></Link></div>
    </div>
  </article>;
}
