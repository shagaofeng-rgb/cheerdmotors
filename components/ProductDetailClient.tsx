"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BatteryCharging, Check, Gauge, Link2, ListChecks, Maximize2, MessageSquare, Minus, Plus, RotateCw, ShieldCheck, ShoppingBag, Truck, Weight, Wrench, X, Zap } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import type { SiteProduct } from "@/lib/site";
import { CART_STORAGE_KEY, MAX_CHECKOUT_LINES, MAX_CHECKOUT_QUANTITY, readCartItems } from "@/lib/checkout";
import { dualUnit } from "@/lib/productMeasurements";
import { Breadcrumbs } from "@/components/InnerPage";
import StoreProductCard, { productPrice } from "@/components/StoreProductCard";

const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

function specIcon(label: string) {
  if (/speed/i.test(label)) return Gauge;
  if (/torque/i.test(label)) return RotateCw;
  if (/peak|motor/i.test(label)) return Zap;
  if (/system|range/i.test(label)) return BatteryCharging;
  if (/capacity/i.test(label)) return Weight;
  if (/fit|compatibility/i.test(label)) return Link2;
  if (/part type/i.test(label)) return Wrench;
  return ListChecks;
}

export default function ProductDetailClient({ product, related }: { product: SiteProduct; related: SiteProduct[] }) {
  const variants = product.variants || [];
  const [variantId, setVariantId] = useState(variants.find((variant) => variant.inventory > 0)?.id || variants[0]?.id || "");
  const variant = variants.find((item) => item.id === variantId);
  const gallery = [...new Set([variant?.image, product.image, ...(product.gallery || [])].filter((image): image is string => Boolean(image)))];
  const [selectedImage, setSelectedImage] = useState<string>();
  const image = selectedImage && gallery.includes(selectedImage) ? selectedImage : gallery[0];
  const [quantity, setQuantity] = useState(1);
  const [tab, setTab] = useState("overview");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const zoomButton = useRef<HTMLButtonElement>(null);
  const limit = Math.min(variant?.inventory ?? product.inventory ?? 0, MAX_CHECKOUT_QUANTITY);
  const available = limit > 0 && product.stockStatus !== "out_of_stock";
  const part = product.categorySlug === "accessories";
  const price = variant?.priceAmount ?? product.priceAmount;
  const purchasable = available && price > 0;
  const comparePrice = variant?.compareAtPriceAmount ?? product.compareAtPriceAmount;
  const contact = `/contact?product=${encodeURIComponent(product.slug)}`;
  const checkout = `/checkout?${new URLSearchParams({ productSlug: product.slug, quantity: String(quantity), ...(variant ? { variantId: variant.id } : {}) })}`;
  const facts = (product.specifications || []).filter(({ label, value }) => value && !/warranty/i.test(label)).slice(0, 4);

  function changeQuantity(next: number, max = limit) {
    setQuantity(Math.max(1, Math.min(max || 1, Number.isFinite(next) ? Math.trunc(next) : 1)));
  }

  function addToCart() {
    if (!purchasable || product.allowCart === false || product.allowDirectOrder === false) return;
    try {
      const existing = readCartItems();
      const sameItem = (item: { productSlug: string; variantId?: string }) => item.productSlug === product.slug && (item.variantId || "") === (variant?.id || "");
      const sameLines = existing.filter(sameItem);
      const nextQuantity = quantity + sameLines.reduce((total, item) => total + item.quantity, 0);
      if (nextQuantity > limit || quantity + existing.filter((item) => item.productSlug === product.slug).reduce((total, item) => total + item.quantity, 0) > (product.inventory ?? 0)) {
        setNotice("The selected quantity exceeds current stock for your bag.");
        return;
      }
      if (existing.length - sameLines.length >= MAX_CHECKOUT_LINES) { setNotice("Your bag has reached its item limit."); return; }
      const item = { productSlug: product.slug, productName: product.name, variantId: variant?.id || "", variantLabel: variant?.label || "", quantity: nextQuantity, price };
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([...existing.filter((entry) => !sameItem(entry)), item]));
      window.dispatchEvent(new CustomEvent("cheerdmoto:add_to_cart", { detail: item }));
      window.dispatchEvent(new CustomEvent("cheerdmoto:open_cart"));
      setNotice(`${product.name} added to your bag.`);
    } catch {
      setNotice("Your bag could not be saved. You can still request this item directly.");
    }
  }

  return <main className="cw-wrap cw-pdp">
    <Breadcrumbs items={[{ label: product.category, href: product.categoryPath }, { label: product.name }]} />
    <section className="cw-pdp-grid">
      <div>
        <div className="cw-stage">
          <span className="cw-sku">{variant?.sku || product.sku}</span>
          <Image src={image} alt={`${product.name} product photo`} fill sizes="(max-width: 720px) 100vw, 54vw" preload unoptimized={image.startsWith("https://")} />
          <button ref={zoomButton} className="cw-icon-button cw-zoom" type="button" title="Enlarge product photo" aria-label="Enlarge product photo" onClick={() => dialog.current?.showModal()}><Maximize2 size={19} aria-hidden="true" /></button>
        </div>
        {gallery.length > 1 && <div className="cw-thumbs" aria-label="Product photos">{gallery.map((src, index) => <button type="button" key={src} aria-pressed={src === image} aria-label={`View photo ${index + 1}`} onClick={() => setSelectedImage(src)}><Image src={src} alt="" fill sizes="74px" unoptimized={src.startsWith("https://")} /></button>)}</div>}
      </div>
      <section className="cw-purchase" aria-label="Purchase options">
        <p className="cw-kicker">{product.category}</p><h1>{product.name}</h1><p className="cw-description">{product.shortDescription || product.description}</p>
        <div className="cw-price-row"><div><strong>{price > 0 ? productPrice(price) : "Request pricing"}</strong>{price > 0 && comparePrice && comparePrice > price ? <del>{productPrice(comparePrice)}</del> : null}</div><span className="cw-stock" data-available={available}>{available ? product.stockStatus === "preorder" ? "Pre-order" : "In stock" : "Out of stock"}</span></div>
        {variants.length > 0 && <fieldset className="cw-variants"><legend>{part ? "Configuration" : "Select configuration"}</legend><div>{variants.map((item) => <button type="button" key={item.id} aria-pressed={item.id === variantId} disabled={item.inventory < 1} onClick={() => { setVariantId(item.id); setSelectedImage(undefined); changeQuantity(quantity, item.inventory); setNotice(""); }}>
          {item.options.Color && <span className="cw-swatch" data-color={/orange/i.test(item.options.Color) ? "orange" : "black"} aria-hidden="true" />}{item.label}
        </button>)}</div></fieldset>}
        <div className="cw-buy-row">
          <div className="cw-stepper" role="group" aria-label="Quantity"><button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => changeQuantity(quantity - 1)}><Minus size={16} /></button><output aria-live="polite">{quantity}</output><button type="button" aria-label="Increase quantity" disabled={quantity >= limit} onClick={() => changeQuantity(quantity + 1)}><Plus size={16} /></button></div>
          <button className="cw-button cw-primary" type="button" disabled={!purchasable || product.allowCart === false || product.allowDirectOrder === false} onClick={addToCart}><ShoppingBag size={18} aria-hidden="true" /> Add to bag</button>
          {purchasable && product.allowDirectOrder !== false ? <Link className="cw-button" href={checkout}>Request order <ArrowRight size={17} aria-hidden="true" /></Link> : <Link className="cw-button" href={contact}>Ask about availability <ArrowRight size={17} aria-hidden="true" /></Link>}
        </div>
        <div className="cw-buy-help"><button type="button" onClick={() => { setTab("ownership"); document.getElementById("product-tabs")?.scrollIntoView({ block: "nearest" }); document.getElementById("product-tab-ownership")?.focus({ preventScroll: true }); }}><Truck size={16} aria-hidden="true" /> Delivery &amp; warranty</button><Link href={contact}><MessageSquare size={16} aria-hidden="true" /> Ask a question</Link><Link href={`${contact}&topic=bulk`}>Request a bulk quote</Link></div>
        {notice && <p className="cw-notice" role="status">{notice}</p>}
      </section>
    </section>
    {facts.length > 0 && <dl className="cw-facts" data-count={facts.length}>{facts.map(({ label, value }) => { const Icon = specIcon(label); return <div key={label}><Icon size={19} aria-hidden="true" /><dt>{label}</dt><dd>{dualUnit(value)}</dd></div>; })}</dl>}
    <ProductTabs product={product} related={related} selected={tab} select={setTab} contact={contact} />
    {related.length > 0 && <section className="cw-band"><h2>Related models &amp; parts</h2><div className="cw-grid">{related.map((item) => <StoreProductCard product={item} key={item.slug} />)}</div></section>}
    <dialog ref={dialog} className="cw-photo-dialog" aria-label={`${product.name} enlarged photo`} onClose={() => zoomButton.current?.focus()} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <button className="cw-icon-button" type="button" aria-label="Close image preview" onClick={() => dialog.current?.close()}><X size={20} /></button>
      <Image src={image} alt={`${product.name} enlarged photo`} width={1200} height={850} unoptimized={image.startsWith("https://")} />
    </dialog>
  </main>;
}

function ProductTabs({ product, related, selected, select, contact }: { product: SiteProduct; related: SiteProduct[]; selected: string; select: (id: string) => void; contact: string }) {
  const ready = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);
  const part = product.categorySlug === "accessories";
  const specs = product.specifications || [];
  const groups = [...new Set(specs.map((item) => item.group || "Product details"))];
  const comparison = [product, ...related.filter((item) => item.categorySlug === product.categorySlug)];
  const tabs: { id: string; label: string; content: ReactNode }[] = [
    { id: "overview", label: part ? "Fitment" : "Overview", content: <div className="cw-detail-columns"><div><h2>{part ? "Compatibility & use" : product.model || product.name}</h2><p>{product.description || product.shortDescription}</p>{part && <Link className="cw-text-link" href={contact}>Confirm model fit <ArrowRight size={16} /></Link>}</div>{product.keyFeatures?.length ? <ul className="cw-checks">{product.keyFeatures.map((feature) => <li key={feature}><Check size={17} aria-hidden="true" />{feature}</li>)}</ul> : null}</div> },
    { id: "specs", label: "Specifications", content: <div className="cw-detail-columns">{groups.length ? groups.map((group) => <section key={group}><h2>{group}</h2><dl className="cw-spec-table">{specs.filter((item) => (item.group || "Product details") === group).map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{dualUnit(value)}</dd></div>)}</dl></section>) : <ul>{product.specs.map((spec) => <li key={spec}>{spec}</li>)}</ul>}</div> },
    { id: "box", label: "In the box", content: <><h2>Included items</h2>{product.packageIncludes?.length ? <ul className="cw-checks">{product.packageIncludes.map((item) => <li key={item}><Check size={17} aria-hidden="true" />{item}</li>)}</ul> : <Link className="cw-text-link" href={contact}>Confirm package contents <ArrowRight size={16} /></Link>}</> },
    { id: "ownership", label: "Shipping & support", content: <><div className="cw-detail-columns"><div><h2><Truck size={19} aria-hidden="true" /> Delivery</h2><p>{product.shippingInfo || "Delivery timing is confirmed after order review."}</p></div><div><h2><ShieldCheck size={19} aria-hidden="true" /> Warranty</h2><p>{product.warranty || "Warranty depends on final order terms."}</p></div></div>{product.faq?.map(({ question, answer }) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}<div className="cw-inline-links"><Link className="cw-button" href={contact}>Contact support <MessageSquare size={16} /></Link><Link href="/terms">View terms</Link><Link href="/privacy">Privacy policy</Link></div></> },
  ];
  if (!part && comparison.length > 1) tabs.push({ id: "compare", label: "Compare models", content: <div className="cw-scroll-table" tabIndex={0} role="region" aria-label="Compare models"><table><thead><tr><th scope="col">Model</th>{comparison.map((item) => <th scope="col" key={item.slug}><Link href={`/products/${item.slug}`}>{item.name}</Link></th>)}</tr></thead><tbody><tr><th scope="row">Price</th>{comparison.map((item) => <td key={item.slug}>{productPrice(item.priceAmount)}</td>)}</tr><tr><th scope="row">Highlights</th>{comparison.map((item) => <td key={item.slug}>{item.specs.join(" / ")}</td>)}</tr></tbody></table></div> });

  function onKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = ({ ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 } as Record<string, number>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(tabs[next].id);
    document.getElementById(`product-tab-${tabs[next].id}`)?.focus();
  }

  return <section aria-label="Product details">
    <div className="cw-tabs" id="product-tabs" role="tablist" aria-label="Product information" aria-busy={!ready}>{tabs.map(({ id, label }, index) => <button type="button" key={id} role="tab" id={`product-tab-${id}`} aria-selected={selected === id} aria-controls={`product-panel-${id}`} tabIndex={selected === id ? 0 : -1} disabled={!ready} onKeyDown={(event) => onKey(event, index)} onClick={() => select(id)}>{label}</button>)}</div>
    {tabs.map(({ id, content }) => <section key={id} className="cw-tab-content" role="tabpanel" id={`product-panel-${id}`} aria-labelledby={`product-tab-${id}`} tabIndex={0} hidden={selected !== id}>{content}</section>)}
  </section>;
}
