import path from "node:path";
import { readStoreObject, updateStoreObject } from "@/lib/durableStore";
import { cache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { products, productSlugs, type ProductSlug } from "@/lib/site";
import { isPaidOrder, orderItemLabels, readAnalyticsEvents, readStoreOrders, type AnalyticsEvent, type StoreOrder } from "@/lib/commerceStore";
import { buildVisitorProfiles, channelForEvent, enrichEvent, groupCounts, isPageView, isRealEvent, trafficTrend } from "@/lib/trafficAnalytics";
import { decodeHtmlEntities } from "@/lib/text";
import { rebrandLegacyText } from "@/lib/brand";
import { CUSTOMER_NOTIFICATION_EMAIL } from "@/lib/notifications";
import { PUBLIC_ARTICLE_INDEX_TAG, PUBLIC_CATALOG_TAG } from "@/lib/publicCache";

const STORE_FILE = "admin-store.json";

export type PublishStatus = "draft" | "published" | "unpublished" | "scheduled" | "archived";
export type ContentType = "blog" | "news";

export type AdminCategory = {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverImage: string;
  seoTitle: string;
  seoDescription: string;
  sortOrder: number;
  status: PublishStatus;
  parentId: string;
  updatedAt: string;
};

export type AdminProduct = {
  id: string;
  slug: ProductSlug | string;
  name: string;
  categorySlug: string;
  categoryName: string;
  coverImage: string;
  galleryImages: string[];
  shortDescription: string;
  fullDescription: string;
  keyFeatures: string[];
  specifications: { label: string; value: string }[];
  applicationScenarios: string[];
  priceCents: number;
  salePriceCents: number;
  currency: "USD";
  sku: string;
  stock: number;
  moq: number;
  weightDimension: string;
  shippingInfo: string;
  seoTitle: string;
  seoDescription: string;
  status: PublishStatus;
  sortOrder: number;
  showOnHome: boolean;
  allowCart: boolean;
  allowDirectOrder: boolean;
  createdAt: string;
  updatedAt: string;
};

export type MediaAsset = {
  id: string;
  fileName: string;
  url: string;
  alt: string;
  mimeType: string;
  sizeBytes: number;
  usage: string[];
  createdAt: string;
};

export type ContentPost = {
  id: string;
  type: ContentType;
  slug: string;
  title: string;
  excerpt: string;
  coverImage: string;
  category: string;
  content: string;
  publishDate: string;
  author: string;
  source: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  status: PublishStatus;
  createdAt: string;
  updatedAt: string;
  canonicalUrl?: string;
  originalTitle?: string;
  originalLanguage?: string;
  sourceName?: string;
  sourceUrl?: string;
  canonicalSourceUrl?: string;
  sourcePublishedAt?: string;
  sourceFetchedAt?: string;
  sourceTimezone?: string;
  facts?: string;
  perspective?: string;
  customerImpact?: string;
  ourHelp?: string;
  geoSummary?: string;
  faq?: Array<{ question: string; answer: string }>;
  relatedProductSlugs?: string[];
  imageAlt?: string;
  imageSourceUrl?: string;
  imagePageUrl?: string;
  automationStatus?: "manual" | "candidate" | "published" | "review_required" | "rejected" | "failed";
  relevanceScore?: number;
  trustScore?: number;
  retryCount?: number;
};

export type SiteSettings = {
  companyName: string;
  adminNotificationEmail: string;
  contactEmail: string;
  whatsapp: string;
  address: string;
  paymentCurrency: string;
  gatewayStatus: string;
  cookieConsentReady: boolean;
  updatedAt: string;
};

export type AdminStore = {
  categories: AdminCategory[];
  products: AdminProduct[];
  media: MediaAsset[];
  posts: ContentPost[];
  settings: SiteSettings;
};

export type CustomerLead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  company: string;
  source: string;
  status: "New Lead" | "Contact Captured" | "Order Created" | "Payment Pending" | "Paid" | "Abandoned";
  interestedProducts: string[];
  cartItems: string[];
  lastActiveTime: string;
  trafficSource: string;
  notes: string;
  visitorIds: string[];
};

function now() {
  return new Date().toISOString();
}

function cents(amount: number) {
  return Math.round(amount * 100);
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const rawAdminStore = cache(async function rawAdminStore(fresh = false) {
  const stored = await readStoreObject<AdminStore>(STORE_FILE, fresh);
  if (stored) return stored;
  if (process.env.VERCEL_ENV === "production") throw new Error("Managed content store is unavailable");
  return createSeedStore();
});

export const readAdminStore = cache(async () => normalizeAdminStoreBranding(await rawAdminStore(true)));

function normalizeAdminStoreBranding(store: AdminStore): AdminStore {
  const brand = (value: string) => rebrandLegacyText(value || "");
  const legacyImage = (value?: string) => Boolean(value && /^\/volt-lab\/category\//.test(value));
  return {
    ...store,
    categories: store.categories.map((category) => ({
      ...category,
      description: brand(category.description),
      seoTitle: brand(category.seoTitle),
      seoDescription: brand(category.seoDescription),
    })),
    products: store.products.map((product) => {
      const base = products[product.slug as ProductSlug];
      return {
        ...product,
        coverImage: base && legacyImage(product.coverImage) ? base.image : product.coverImage,
        galleryImages: base && product.galleryImages.some(legacyImage) ? base.gallery || [base.image] : product.galleryImages,
        shortDescription: brand(product.shortDescription),
        fullDescription: brand(product.fullDescription),
        keyFeatures: product.keyFeatures.map(brand),
        specifications: product.specifications.map((item) => ({ label: brand(item.label), value: brand(item.value) })),
        applicationScenarios: product.applicationScenarios.map(brand),
        sku: product.sku.replace(/^CM-/, "CW-"),
        shippingInfo: brand(product.shippingInfo),
        seoTitle: brand(product.seoTitle),
        seoDescription: brand(product.seoDescription),
      };
    }),
    media: store.media.map((asset) => ({ ...asset, alt: brand(asset.alt), usage: asset.usage.map(brand) })),
    posts: store.posts.map(normalizeContentPost),
    settings: {
      ...store.settings,
      companyName: brand(store.settings.companyName) || "COWIN",
      adminNotificationEmail: CUSTOMER_NOTIFICATION_EMAIL,
      contactEmail: CUSTOMER_NOTIFICATION_EMAIL,
    },
  };
}

export async function writeAdminStore(updater: (store: AdminStore) => AdminStore) {
  const next = await updateStoreObject(STORE_FILE, () => {
    if (process.env.VERCEL_ENV === "production") throw new Error("Managed content store is unavailable");
    return createSeedStore();
  }, (store) => updater(normalizeAdminStoreBranding(store)));
  revalidateTag(PUBLIC_ARTICLE_INDEX_TAG, { expire: 0 });
  revalidateTag(PUBLIC_CATALOG_TAG, { expire: 0 });
  return next;
}

export async function listAdminProducts() {
  return (await readAdminStore()).products.sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function listAdminCategories() {
  return (await readAdminStore()).categories.sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function listAdminMedia() {
  return (await readAdminStore()).media.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listAdminPosts(type?: ContentType) {
  const posts = (await rawAdminStore(true)).posts;
  return posts.filter((post) => !type || post.type === type).map(normalizeContentPost).sort((a, b) => b.publishDate.localeCompare(a.publishDate));
}

import { industryEditions } from "./industryEditions";
async function publishedCatalog() {
  const posts = (await rawAdminStore(true)).posts;
  const slugs = new Set(posts.map(item => item.slug));
  return [...industryEditions.filter(item => !slugs.has(item.slug)), ...posts];
}

export const listPublishedPosts = cache(async function listPublishedPosts(type?: ContentType) {
  const posts = (await publishedCatalog());
  return posts.filter((post) => post.status === "published" && (!type || post.type === type)).map(normalizeContentPost).sort((a, b) => b.publishDate.localeCompare(a.publishDate));
});

export const findPublishedPost = cache(async function findPublishedPost(type: ContentType, slug: string) {
  const post = (await publishedCatalog()).find((item) => item.type === type && item.slug === slug && item.status === "published");
  return post ? normalizeContentPost(post) : null;
});

// Archive cards and sitemap entries do not need article bodies or CMS-only fields.
export type PublicPostSummary = Pick<ContentPost, "id" | "type" | "slug" | "title" | "excerpt" | "coverImage" | "imageAlt" | "category" | "publishDate" | "updatedAt" | "tags" | "source" | "sourceName" | "seoTitle" | "relatedProductSlugs">;

const cachedArticleSummaries = unstable_cache(async (type: ContentType) => {
  const posts = (await publishedCatalog());
  return posts.filter((post) => post.type === type && post.status === "published").map((row): PublicPostSummary => {
    const { id, slug, title, excerpt, coverImage, imageAlt, category, publishDate, updatedAt, tags, source, sourceName, seoTitle, relatedProductSlugs } = normalizeContentPost({ ...row, content: "" });
    return { id, type, slug, title, excerpt, coverImage, imageAlt, category, publishDate, updatedAt, tags, source, sourceName, seoTitle, relatedProductSlugs };
  }).sort((a, b) => b.publishDate.localeCompare(a.publishDate));
}, ["cowin-public-article-index-v1"], { tags: [PUBLIC_ARTICLE_INDEX_TAG], revalidate: 120 });

export const listPublicPostSummaries = cache(cachedArticleSummaries);

const KNOWN_BROKEN_COVERS = new Set([
  "https://www.electrive.com/media/2026/07/audi-a2-etron-erlkonig-2026-electrive-400x307.png",
]);

function normalizeContentPost(post: ContentPost): ContentPost {
  const relatedSlug = post.relatedProductSlugs?.find((slug) => slug in products) as ProductSlug | undefined;
  const decodedCover = decodeHtmlEntities(post.coverImage || "");
  const coverImage = KNOWN_BROKEN_COVERS.has(decodedCover) || /^\/volt-lab\/category\//.test(decodedCover)
    ? products[relatedSlug || "xceed"].image
    : decodedCover || products[relatedSlug || "xceed"].image;
  const decoded = (value?: string) => rebrandLegacyText(decodeHtmlEntities(value || ""));
  return {
    ...post,
    title: decoded(post.title),
    excerpt: decoded(post.excerpt),
    coverImage,
    category: decoded(post.category),
    content: decoded(post.content),
    author: decoded(post.author),
    source: decoded(post.source),
    tags: (post.tags || []).map(decoded),
    seoTitle: decoded(post.seoTitle),
    seoDescription: decoded(post.seoDescription),
    originalTitle: post.originalTitle ? decoded(post.originalTitle) : undefined,
    sourceName: post.sourceName ? decoded(post.sourceName) : undefined,
    sourceUrl: post.sourceUrl ? decoded(post.sourceUrl) : undefined,
    canonicalSourceUrl: post.canonicalSourceUrl ? decoded(post.canonicalSourceUrl) : undefined,
    facts: post.facts ? decoded(post.facts) : undefined,
    perspective: post.perspective ? decoded(post.perspective) : undefined,
    customerImpact: post.customerImpact ? decoded(post.customerImpact) : undefined,
    ourHelp: post.ourHelp ? decoded(post.ourHelp) : undefined,
    geoSummary: post.geoSummary ? decoded(post.geoSummary) : undefined,
    faq: post.faq?.map((item) => ({ question: decoded(item.question), answer: decoded(item.answer) })),
    imageAlt: post.imageAlt ? decoded(post.imageAlt) : undefined,
  };
}

function isInsideRange(timestamp: string, filter?: { from?: Date; to?: Date }) {
  const time = new Date(timestamp).getTime();
  if (Number.isNaN(time)) return false;
  if (filter?.from && time < filter.from.getTime()) return false;
  if (filter?.to && time > filter.to.getTime()) return false;
  return true;
}

export async function getAdminDashboardData(filter?: { from?: Date; to?: Date }) {
  const [store, orders, events] = await Promise.all([readAdminStore(), readStoreOrders(), readAnalyticsEvents()]);
  const filteredOrders = orders.filter((order) => isInsideRange(order.createdAt, filter));
  const scopedEvents = events.filter((event) => isInsideRange(event.timestamp, filter));
  const filteredEvents = scopedEvents.filter(isRealEvent);
  const leads = buildCustomerLeads(filteredOrders, scopedEvents);
  const paidOrders = filteredOrders.filter(isPaidOrder);
  const productViews = filteredEvents.filter((event) => event.type === "product_view").length;
  const checkoutEvents = filteredEvents.filter((event) => event.type === "checkout_start").length;
  return {
    store,
    metrics: {
      products: store.products.length,
      publishedProducts: store.products.filter((product) => product.status === "published").length,
      posts: store.posts.length,
      orders: filteredOrders.length,
      pendingPayment: filteredOrders.filter((order) => order.status === "pending_payment").length,
      paidOrders: paidOrders.length,
      leads: leads.length,
      revenue: paidOrders.reduce((sum, order) => sum + order.total, 0),
      visitors: new Set(filteredEvents.filter(isPageView).map((event) => event.visitorId)).size,
      pageViews: filteredEvents.filter(isPageView).length,
      productViews,
      checkoutEvents,
      inquiryCount: scopedEvents.filter((event) => event.type === "contact_inquiry" && (event.id.startsWith("IN-") || isRealEvent(event))).length,
      conversionRate: (() => {
        const visitors = new Set(filteredEvents.filter(isPageView).map((event) => event.visitorId));
        const orders = new Set(filteredEvents.filter((event) => event.type === "order_created" && visitors.has(event.visitorId)).map((event) => event.visitorId));
        return visitors.size ? Math.round(orders.size / visitors.size * 1000) / 10 : 0;
      })(),
    },
    orders: filteredOrders.slice(-12).reverse(),
    events: filteredEvents.slice(-24).reverse(),
    syncState: { orders: filteredOrders.length, events: filteredEvents.length, excludedEvents: scopedEvents.length - filteredEvents.length, leads: leads.length,
      latestOrder: filteredOrders.map((order) => order.updatedAt || order.createdAt).sort().at(-1) || "",
      latestEvent: filteredEvents.at(-1)?.timestamp || "",
      latestLead: leads[0]?.lastActiveTime || "" },
    allEvents: scopedEvents,
    leads,
    funnel: buildFunnel(filteredEvents, filteredOrders),
    popularProducts: countBy([...filteredOrders.flatMap((order) => order.items?.map((item) => item.productName) || [order.productName]), ...filteredEvents.map((event) => String(event.payload?.productSlug || event.payload?.product || "")).filter(Boolean)]),
    trafficSources: groupCounts(filteredEvents.map((event) => channelForEvent(event))),
    countries: groupCounts([...filteredOrders.map((order) => order.customer.country), ...filteredEvents.map((event) => event.country || "未知")]),
    traffic: {
      profiles: buildVisitorProfiles(events).filter((profile) => isInsideRange(profile.lastSeen, filter)),
      trend: trafficTrend(filteredEvents),
      excluded: scopedEvents.filter((event) => !isRealEvent(event)).map(enrichEvent),
      channels: groupCounts(filteredEvents.map((event) => channelForEvent(event))),
      landingPages: groupCounts(filteredEvents.map((event) => event.landingPage || event.page || "/")),
    },
  };
}

export function buildCustomerLeads(orders: StoreOrder[], events: AnalyticsEvent[]): CustomerLead[] {
  const orderLeads = orders.map((order) => ({
    id: order.id,
    name: order.customer.name || `${order.checkout.firstName} ${order.checkout.lastName}`.trim() || "未知客户",
    email: order.customer.email || order.checkout.contact,
    phone: order.customer.phone,
    country: order.customer.country,
    company: order.customer.company,
    source: "checkout",
    status: order.status === "pending_payment" ? ("Payment Pending" as const) : isPaidOrder(order) ? ("Paid" as const) : ("Order Created" as const),
    interestedProducts: order.items?.map((item) => item.productName) || [order.productName],
    cartItems: orderItemLabels(order),
    lastActiveTime: order.updatedAt || order.createdAt,
    trafficSource: "网站结账",
    notes: order.customer.message || order.logisticsStatus,
    visitorIds: [],
  }));
  const eventLeads = events
    .filter((event) => event.type === "contact_inquiry" ? event.id.startsWith("IN-") || isRealEvent(event) : (event.type === "checkout_start" || event.type === "begin_checkout") && isRealEvent(event))
    .reverse()
    .map((event) => {
      const payload = event.payload || {};
      const product = String(payload.product || payload.productSlug || event.page || "").trim();
      return {
        id: event.id,
        name: String(payload.name || (event.type === "contact_inquiry" ? "Contact Inquiry" : "匿名访客")),
        email: String(payload.email || ""),
        phone: String(payload.phone || ""),
        country: String(payload.country || event.country || ""),
        company: String(payload.company || ""),
        source: event.type,
        status: event.type.includes("checkout") ? ("Abandoned" as const) : event.type === "contact_inquiry" ? ("Contact Captured" as const) : ("New Lead" as const),
        interestedProducts: [product].filter(Boolean),
        cartItems: [],
        lastActiveTime: event.timestamp,
        trafficSource: event.referrer || "直接访问",
        notes: String(payload.message || `最后访问页面：${event.page}`),
        visitorIds: [event.visitorId].filter(Boolean),
      };
    });
  const statusWeight: Record<CustomerLead["status"], number> = { "New Lead": 1, "Contact Captured": 2, Abandoned: 3, "Order Created": 4, "Payment Pending": 5, Paid: 6 };
  const grouped = new Map<string, CustomerLead>();
  [...orderLeads, ...eventLeads].forEach((lead) => {
    const email = lead.email.trim().toLowerCase();
    const phone = lead.phone.replace(/[^0-9+]/g, "");
    const key = email ? `email:${email}` : phone ? `phone:${phone}` : `visitor:${lead.visitorIds[0] || lead.id}`;
    const previous = grouped.get(key);
    if (!previous) {
      grouped.set(key, lead);
      return;
    }
    const newer = lead.lastActiveTime > previous.lastActiveTime ? lead : previous;
    const older = newer === lead ? previous : lead;
    grouped.set(key, {
      ...newer,
      name: newer.name || older.name,
      email: newer.email || older.email,
      phone: newer.phone || older.phone,
      company: newer.company || older.company,
      country: newer.country || older.country,
      status: statusWeight[lead.status] > statusWeight[previous.status] ? lead.status : previous.status,
      interestedProducts: [...new Set([...previous.interestedProducts, ...lead.interestedProducts])],
      cartItems: [...new Set([...previous.cartItems, ...lead.cartItems])],
      visitorIds: [...new Set([...previous.visitorIds, ...lead.visitorIds])],
      notes: newer.notes || older.notes,
    });
  });
  return [...grouped.values()].sort((a, b) => b.lastActiveTime.localeCompare(a.lastActiveTime));
}

function buildFunnel(events: AnalyticsEvent[], orders: StoreOrder[]) {
  const pageVisitors = new Set(events.filter(isPageView).map((event) => event.visitorId)).size;
  const productViewers = new Set(events.filter((event) => event.type === "product_view").map((event) => event.visitorId)).size;
  const bagUsers = new Set(events.filter((event) => event.type === "add_to_cart").map((event) => event.visitorId)).size;
  const checkoutStarters = new Set(events.filter((event) => event.type === "checkout_start" || event.type === "begin_checkout").map((event) => event.visitorId)).size;
  const rows = [
    { label: "访问网站", value: pageVisitors },
    { label: "浏览产品", value: productViewers },
    { label: "加入购物袋", value: bagUsers },
    { label: "进入结账（含直接入口）", value: checkoutStarters },
    { label: "创建订单", value: orders.length },
    { label: "确认付款", value: orders.filter(isPaidOrder).length },
  ];
  return rows;
}

function countBy(values: string[]) {
  const map = new Map<string, number>();
  values.filter(Boolean).forEach((value) => map.set(value, (map.get(value) || 0) + 1));
  return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 10);
}

function createSeedStore(): AdminStore {
  const createdAt = now();
  const categoryNames = [...new Set(productSlugs.map((slug) => products[slug].category))];
  const categories = categoryNames.map((name, index) => {
    const firstProduct = products[productSlugs.find((slug) => products[slug].category === name) || "xceed"];
    return {
      id: `cat-${index + 1}`,
      name,
      slug: slugify(name),
      description: `COWIN ${name} category for retail, dealer and service workflows.`,
      coverImage: firstProduct.image,
      seoTitle: `${name} | COWIN`,
      seoDescription: `Manage COWIN ${name} products, specs, price, stock and SEO fields.`,
      sortOrder: index + 1,
      status: "published" as const,
      parentId: "",
      updatedAt: createdAt,
    };
  });
  const adminProducts = productSlugs.map((slug, index) => {
    const product = products[slug];
    const category = categories.find((item) => item.name === product.category);
    const galleryImages = [product.image];
    return {
      id: `prod-${slug}`,
      slug,
      name: product.name,
      categorySlug: category?.slug || slugify(product.category),
      categoryName: product.category,
      coverImage: product.image,
      galleryImages,
      shortDescription: `${product.name} for COWIN retail, dealer and service sales.`,
      fullDescription: `${product.name} is connected to the COWIN admin system for product CMS, pricing, stock, SEO, media and order workflows.`,
      keyFeatures: product.specs,
      specifications: product.specs.map((value, specIndex) => ({ label: ["System", "Peak Power", "Speed", "Ownership"][specIndex] || `Spec ${specIndex + 1}`, value })),
      applicationScenarios: ["Retail", "Dealer sales", "Service parts", "Fleet support"],
      priceCents: cents(product.priceAmount),
      salePriceCents: 0,
      currency: "USD" as const,
      sku: `CW-${String(slug).toUpperCase()}`,
      stock: 20,
      moq: 1,
      weightDimension: "Confirm by model and export packaging.",
      shippingInfo: "Shipping method can be confirmed after order or dealer quote.",
      seoTitle: `${product.name} | COWIN`,
      seoDescription: `${product.name} for electric mobility retail, dealer and support programs.`,
      status: "published" as const,
      sortOrder: index + 1,
      showOnHome: index < 6,
      allowCart: true,
      allowDirectOrder: true,
      createdAt,
      updatedAt: createdAt,
    };
  });
  const media = adminProducts.flatMap((product) =>
    product.galleryImages.map((url, index) => ({
      id: `media-${product.slug}-${index + 1}`,
      fileName: path.basename(url),
      url,
      alt: `${product.name} image ${index + 1}`,
      mimeType: url.endsWith(".webp") ? "image/webp" : "image/png",
      sizeBytes: 0,
      usage: [product.name],
      createdAt,
    })),
  );
  const posts: ContentPost[] = [
    {
      id: "post-electric-dirt-bike-buying-guide",
      type: "blog",
      slug: "electric-dirt-bike-buying-guide",
      title: "Electric Dirt Bike Buying Guide for COWIN Customers",
      excerpt: "How to compare system voltage, peak power, range, service support and dealer fit.",
      coverImage: "/volt-lab/products/xceed_transparent.png",
      category: "Buying Guide",
      content: "## Compare the platform\n\nUse power, range, torque and ownership support together rather than one spec alone.",
      publishDate: createdAt.slice(0, 10),
      author: "COWIN Editorial Team",
      source: "",
      tags: ["Electric Dirt Bike", "Buying Guide"],
      seoTitle: "Electric Dirt Bike Buying Guide | COWIN",
      seoDescription: "Compare COWIN electric dirt bike platforms by real ownership factors.",
      status: "published",
      createdAt,
      updatedAt: createdAt,
    },
  ];
  return {
    categories,
    products: adminProducts,
    media,
    posts,
    settings: {
      companyName: "COWIN",
      adminNotificationEmail: CUSTOMER_NOTIFICATION_EMAIL,
      contactEmail: CUSTOMER_NOTIFICATION_EMAIL,
      whatsapp: "",
      address: "",
      paymentCurrency: "USD",
      gatewayStatus: process.env.CARD_GATEWAY_ENABLED ? "configured" : "manual quote ready",
      cookieConsentReady: false,
      updatedAt: createdAt,
    },
  };
}
