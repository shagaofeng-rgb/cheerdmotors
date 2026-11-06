import { readStoreObject } from "@/lib/durableStore";
import { products, productSlugs, type SiteProduct } from "@/lib/site";
import { rebrandLegacyText } from "@/lib/brand";
import { validCatalogIdentifier } from "@/lib/checkout";
import type { AdminProduct } from "@/lib/backendStore";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { PUBLIC_CATALOG_TAG } from "@/lib/publicCache";

const STORE_FILE = "admin-store.json";

type StoredCatalog = { products?: AdminProduct[] };

export const publicProductCategories = {
  "electric-dirt-bikes": "Electric Dirt Bikes",
  "electric-bikes": "Electric Bikes",
  "electric-wheelchairs": "Electric Wheelchairs",
  accessories: "Accessories",
} as const;

export function isPublicProductCategory(slug: string): slug is keyof typeof publicProductCategories {
  return Object.hasOwn(publicProductCategories, slug);
}

export function storefrontCategorySlug(slug: string) {
  return slug === "parts-accessories" ? "accessories" : slug;
}

export function validProductImage(value: string) {
  if (/^\/(?!\/)[^\\\s]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(value)) return true;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; }
  catch { return false; }
}

function usesLegacyExtractedImage(value?: string) {
  return Boolean(value && /^\/volt-lab\/category\//.test(value));
}

function mergeProduct(base: SiteProduct, stored?: AdminProduct): SiteProduct | null {
  if (stored?.status && stored.status !== "published") return null;
  if (!stored) return base;
  const activePriceCents = stored.salePriceCents || stored.priceCents;
  const inventory = Number.isFinite(stored.stock) ? Math.max(0, Number(stored.stock)) : base.inventory;
  const customShortDescription = stored.shortDescription && !/for (?:CHEERDMOTO|COWIN) retail, dealer and service sales/i.test(stored.shortDescription);
  const customDescription = stored.fullDescription && !/connected to the (?:Cheerdmoto|COWIN) admin system/i.test(stored.fullDescription);
  const customFeatures = stored.keyFeatures?.length && JSON.stringify(stored.keyFeatures) !== JSON.stringify(base.specs);
  const seededSpecs = stored.specifications?.length === base.specs.length && stored.specifications.every((item, index) => item.value === base.specs[index]);
  const customSpecs = !seededSpecs && Boolean(stored.specifications?.length);
  const customShipping = stored.shippingInfo && !/Shipping method can be confirmed after order or dealer quote/i.test(stored.shippingInfo);
  const categorySlug = storefrontCategorySlug(stored.categorySlug);
  return {
    ...base,
    name: rebrandLegacyText(stored.name || base.name),
    category: rebrandLegacyText(stored.categoryName || base.category),
    categorySlug: isPublicProductCategory(categorySlug) ? categorySlug : base.categorySlug,
    categoryPath: isPublicProductCategory(categorySlug) ? `/${categorySlug}` : base.categoryPath,
    image: usesLegacyExtractedImage(stored.coverImage) ? base.image : stored.coverImage || base.image,
    gallery: stored.galleryImages?.some(usesLegacyExtractedImage)
      ? base.gallery
      : stored.galleryImages && stored.galleryImages.length > 1 ? stored.galleryImages : base.gallery,
    shortDescription: rebrandLegacyText((customShortDescription ? stored.shortDescription : base.shortDescription) || ""),
    description: rebrandLegacyText((customDescription ? stored.fullDescription : base.description) || ""),
    keyFeatures: (customFeatures ? stored.keyFeatures : base.keyFeatures)?.map(rebrandLegacyText),
    specifications: customSpecs
      ? stored.specifications.map((item) => ({ label: rebrandLegacyText(item.label), value: rebrandLegacyText(item.value), group: "Product details" }))
      : base.specifications,
    priceAmount: activePriceCents ? activePriceCents / 100 : base.priceAmount,
    compareAtPriceAmount: stored.salePriceCents && stored.priceCents ? stored.priceCents / 100 : base.compareAtPriceAmount,
    sku: (stored.sku || base.sku)?.replace(/^CM-/, "CW-"),
    inventory,
    stockStatus: inventory === 0 ? "out_of_stock" : base.stockStatus === "preorder" ? "preorder" : "in_stock",
    shippingInfo: rebrandLegacyText((customShipping ? stored.shippingInfo : base.shippingInfo) || ""),
    variants: base.variants?.map((variant) => ({ ...variant, inventory: Math.min(variant.inventory, inventory ?? variant.inventory) })),
    allowCart: stored.allowCart,
    allowDirectOrder: stored.allowDirectOrder,
    updatedAt: stored.updatedAt,
    minimumOrderQuantity: stored.moq,
    seoTitle: stored.seoTitle,
    seoDescription: stored.seoDescription,
  };
}

function fromManagedProduct(product: AdminProduct): SiteProduct | null {
  const categorySlug = storefrontCategorySlug(product.categorySlug);
  if (product.status !== "published" || !validCatalogIdentifier(product.slug) || !isPublicProductCategory(categorySlug) || !validProductImage(product.coverImage)) return null;
  const specs = product.specifications.map(({ label, value }) => `${label}: ${value}`);
  const priceAmount = (product.salePriceCents || product.priceCents) / 100;
  const inventory = Math.max(0, Math.trunc(product.stock));
  return {
    slug: product.slug, name: product.name, categorySlug, categoryPath: `/${categorySlug}`, category: publicProductCategories[categorySlug],
    image: product.coverImage, gallery: [product.coverImage, ...product.galleryImages.filter(validProductImage)], brand: "COWIN", sku: product.sku,
    shortDescription: product.shortDescription, description: product.fullDescription, keyFeatures: product.keyFeatures,
    specs, specifications: product.specifications, priceAmount, compareAtPriceAmount: product.priceCents / 100,
    inventory, stockStatus: inventory > 0 ? "in_stock" : "out_of_stock", shippingInfo: product.shippingInfo,
    allowCart: product.allowCart && priceAmount > 0, allowDirectOrder: product.allowDirectOrder && priceAmount > 0,
    updatedAt: product.updatedAt, minimumOrderQuantity: product.moq, seoTitle: product.seoTitle, seoDescription: product.seoDescription,
  };
}

async function readCatalog() {
  const store = await readStoreObject<StoredCatalog>(STORE_FILE, true);
  if (!store && process.env.VERCEL_ENV === "production") throw new Error("Managed product store is unavailable");
  const stored = new Map((store?.products || []).map((product) => [product.slug, product]));
  const managed = [...stored.values()].filter(({ slug }) => !Object.hasOwn(products, slug)).sort((a, b) => a.sortOrder - b.sortOrder);
  return [...productSlugs.map((slug) => mergeProduct(products[slug], stored.get(slug))), ...managed.map(fromManagedProduct)].filter((product): product is SiteProduct => Boolean(product));
}

const cachedCatalog = unstable_cache(readCatalog, ["cowin-public-catalog-v1"], { tags: [PUBLIC_CATALOG_TAG], revalidate: 120 });

export const listStorefrontProducts = cache(async (fresh = false) => fresh ? readCatalog() : cachedCatalog());

export async function getStorefrontProduct(slug: string) {
  return (await listStorefrontProducts()).find((product) => product.slug === slug) || null;
}
