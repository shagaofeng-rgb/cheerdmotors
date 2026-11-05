"use client";

import { useState } from "react";
import type { SiteProduct } from "@/lib/site";
import StoreProductCard from "@/components/StoreProductCard";

export default function CatalogGrid({ products, parts }: { products: SiteProduct[]; parts: boolean }) {
  const [sort, setSort] = useState("");
  const [filter, setFilter] = useState("");
  const visible = products.filter((product) => !filter || `${product.name} ${product.specs.join(" ")}`.toLowerCase().includes(filter));
  if (sort) visible.sort((a, b) => (a.priceAmount - b.priceAmount) * (sort === "low" ? 1 : -1));
  return <>
    <div className="cw-catalog-bar"><div className="cw-wrap"><strong aria-live="polite">{visible.length} {parts ? visible.length === 1 ? "part" : "parts" : visible.length === 1 ? "model" : "models"}</strong><div className="cw-inline-links">
      {parts && <select aria-label="Filter by part" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">All parts</option><option value="battery">Batteries</option><option value="brake">Brakes</option><option value="charger">Chargers</option></select>}
      <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
    </div></div></div>
    <section className="cw-wrap cw-catalog" aria-label="Products"><div className="cw-grid" data-size={visible.length}>{visible.map((product, index) => <StoreProductCard key={product.slug} product={product} eager={index < 3} />)}</div>{!visible.length && <p>No products match this selection.</p>}</section>
  </>;
}
