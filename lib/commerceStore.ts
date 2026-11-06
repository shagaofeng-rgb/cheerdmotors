import { randomBytes, randomUUID } from "node:crypto";
import { appendStoreLine, appendStoreLineOnce, findStoreRequest, readStoreLines, requireCustomerStorage, updateStoreLine } from "@/lib/durableStore";
import { listStorefrontProducts } from "@/lib/storefrontCatalog";
import { checkoutSubtotal, validCheckoutQuantity, type CheckoutLine, type CheckoutSelection } from "@/lib/checkout";
import { CustomerRequestError, requestDigest } from "@/lib/customerRequests";
import { readInquiryEvents } from "@/lib/inquiries";
import { isPageView, isRealEvent, normalizePageView } from "@/lib/trafficAnalytics";

const ORDERS_FILE = "orders.jsonl";
const EVENTS_FILE = "analytics-events.jsonl";
const REFUNDS_FILE = "refunds.jsonl";
const SHIPMENTS_FILE = "shipments.jsonl";
const AUTHORIZATIONS_FILE = "payment-authorizations.jsonl";

export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "processing"
  | "shipped"
  | "delivered"
  | "completed"
  | "cancelled"
  | "refunded"
  | "partial_refunded"
  | "failed";

export type GatewayStatus = "not_submitted" | "pending" | "processing" | "success" | "failed" | "refunded" | "partial_refunded";
export type ShipmentStatus = "unshipped" | "shipped" | "in_transit" | "delivered" | "returned";
export type PaymentMethod = "card" | "bank_transfer" | "manual_quote";

export type StoreOrder = {
  id: string;
  productSlug: string;
  productName: string;
  variantId?: string;
  variantLabel?: string;
  variantSku?: string;
  quantity: number;
  unitPrice: number;
  currency: "USD";
  subtotal: number;
  shippingEstimate: number;
  total: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentGateway: string;
  gatewayStatus: GatewayStatus;
  paymentId: string;
  transactionId: string;
  refundStatus: string;
  trackingNumber: string;
  logisticsStatus: string;
  shipmentStatus: ShipmentStatus;
  logisticsProvider: string;
  trackingUrl: string;
  shippedAt: string;
  estimatedDeliveryAt: string;
  deliveredAt: string;
  customerVisibleNote: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    company: string;
    country: string;
    address: string;
    message: string;
  };
  checkout: {
    contact: string;
    firstName: string;
    lastName: string;
    city: string;
    state: string;
    zip: string;
    shippingMethod: string;
    marketingOptIn: boolean;
  };
  createdAt: string;
  updatedAt: string;
  idempotencyKey?: string;
  requestDigest?: string;
  receiptToken?: string;
  items?: CheckoutLine[];
};

export function isPaidOrder(order: StoreOrder) {
  return (order.gatewayStatus === "success" && !["refunded", "cancelled", "failed"].includes(order.status)) || order.status === "paid";
}

export function orderItemLabels(order: StoreOrder) {
  return order.items?.length ? order.items.map((item) => `${item.productName} × ${item.quantity}`) : [`${order.productName} × ${order.quantity}`];
}

export type AnalyticsEvent = {
  id: string;
  type: string;
  visitorId: string;
  sessionId: string;
  page: string;
  pageTitle: string;
  referrer: string;
  country: string;
  city: string;
  device: string;
  browser: string;
  os: string;
  timestamp: string;
  payload: Record<string, unknown>;
  ipHash?: string;
  maskedIp?: string;
  region?: string;
  landingPage?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  trafficQuality?: "real" | "internal_test" | "bot" | "excluded";
  exclusionReason?: string;
  channel?: string;
};

export type RefundRecord = {
  id: string;
  orderId: string;
  amount: number;
  currency: "USD";
  status: "pending" | "submitted" | "success" | "failed";
  reason: string;
  createdAt: string;
  updatedAt: string;
};

export type ShipmentRecord = {
  id: string;
  orderId: string;
  logisticsProvider: string;
  trackingNumber: string;
  trackingUrl: string;
  shipmentStatus: ShipmentStatus;
  shippedAt: string;
  estimatedDeliveryAt: string;
  customerVisibleNote: string;
  internalNote: string;
  createdAt: string;
  updatedAt: string;
};

export type AuthorizationRecord = {
  id: string;
  orderId: string;
  amount: number;
  currency: "USD";
  status: "created" | "captured" | "cancelled" | "failed";
  action: string;
  createdAt: string;
  updatedAt: string;
};

function compactTimestamp(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [date.getUTCFullYear(), pad(date.getUTCMonth() + 1), pad(date.getUTCDate()), pad(date.getUTCHours()), pad(date.getUTCMinutes()), pad(date.getUTCSeconds())].join("");
}

function generateStoreOrderId() {
  return `CM${compactTimestamp(new Date())}${randomBytes(8).toString("hex").toUpperCase()}`;
}

function withOrderDefaults(order: StoreOrder): StoreOrder {
  return {
    ...order,
    refundStatus: order.refundStatus || "",
    shipmentStatus: order.shipmentStatus || "unshipped",
    logisticsProvider: order.logisticsProvider || "",
    trackingUrl: order.trackingUrl || "",
    shippedAt: order.shippedAt || "",
    estimatedDeliveryAt: order.estimatedDeliveryAt || "",
    deliveredAt: order.deliveredAt || "",
    customerVisibleNote: order.customerVisibleNote || "",
  };
}

export async function resolveCheckoutItems(selections: CheckoutSelection[], fresh = false): Promise<CheckoutLine[]> {
  const catalog = new Map((await listStorefrontProducts(fresh)).map((item) => [item.slug, item]));
  const lines = new Map<string, CheckoutLine>();
  const productQuantities = new Map<string, number>();
  for (const selection of selections) {
    const product = catalog.get(selection.productSlug);
    if (!product || product.allowDirectOrder === false) throw new CustomerRequestError("A product in your selection is not available to order.");
    const variant = selection.variantId ? product.variants?.find((item) => item.id === selection.variantId) : product.variants?.[0];
    if (selection.variantId && !variant) throw new CustomerRequestError(`${product.name}: the selected option is not available.`);
    const lineKey = `${product.slug}:${variant?.id || ""}`;
    const quantity = (lines.get(lineKey)?.quantity || 0) + selection.quantity;
    const totalQuantity = (productQuantities.get(product.slug) || 0) + selection.quantity;
    const inventory = product.stockStatus === "out_of_stock" ? 0 : product.inventory ?? 0;
    if (!validCheckoutQuantity(quantity) || quantity > (variant?.inventory ?? inventory) || totalQuantity > inventory) {
      throw new CustomerRequestError(`${product.name}: the requested quantity is not available. Update your selection and try again.`);
    }
    const unitPrice = variant?.priceAmount ?? product.priceAmount;
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw new CustomerRequestError(`${product.name}: request a quote for current pricing.`);
    productQuantities.set(product.slug, totalQuantity);
    lines.set(lineKey, { productSlug: product.slug, variantId: variant?.id, variantLabel: variant?.label || "Standard", quantity, productName: product.name, sku: variant?.sku || product.sku, image: variant?.image || product.image, unitPrice, subtotal: Math.round(unitPrice * 100) * quantity / 100 });
  }
  return [...lines.values()];
}

export async function createStoreOrder(input: {
  selections: CheckoutSelection[];
  expectedSubtotalCents?: number;
  customer: StoreOrder["customer"];
  idempotencyKey: string;
}) {
  requireCustomerStorage();
  const digest = requestDigest([input.customer, input.selections, input.expectedSubtotalCents]);
  const verify = (order: StoreOrder) => {
    if (order.requestDigest !== digest) throw new CustomerRequestError("This request has already been used. Refresh before creating a new order.", 409);
    return order;
  };
  const existing = await findStoreRequest<StoreOrder>(ORDERS_FILE, input.idempotencyKey);
  if (existing) return { order: verify(existing), created: false };
  const items = await resolveCheckoutItems(input.selections, true);
  const first = items[0];
  if (!first) throw new CustomerRequestError("Choose at least one product.");
  const subtotal = checkoutSubtotal(items);
  if (input.expectedSubtotalCents !== undefined && input.expectedSubtotalCents !== Math.round(subtotal * 100)) {
    throw new CustomerRequestError("Prices changed since this page opened. Reload the order summary and review it before submitting.", 409);
  }
  const now = new Date().toISOString();
  const order = {
    id: generateStoreOrderId(),
    productSlug: first.productSlug,
    productName: first.productName,
    variantId: first.variantId,
    variantLabel: first.variantLabel,
    variantSku: first.sku,
    quantity: items.reduce((total, item) => total + item.quantity, 0),
    unitPrice: first.unitPrice,
    items,
    currency: "USD",
    subtotal,
    shippingEstimate: 0,
    total: subtotal,
    status: "pending_payment",
    paymentMethod: "manual_quote",
    paymentGateway: "manual",
    gatewayStatus: "not_submitted",
    paymentId: "",
    transactionId: "",
    refundStatus: "",
    trackingNumber: "",
    logisticsStatus: "Order request received. Awaiting review; no payment collected.",
    shipmentStatus: "unshipped",
    logisticsProvider: "",
    trackingUrl: "",
    shippedAt: "",
    estimatedDeliveryAt: "",
    deliveredAt: "",
    customerVisibleNote: "",
    customer: input.customer,
    checkout: {
      contact: input.customer.email,
      firstName: "", lastName: "", city: "", state: "", zip: "",
      shippingMethod: "quote_after_order",
      marketingOptIn: false,
    },
    createdAt: now,
    updatedAt: now,
    idempotencyKey: input.idempotencyKey,
    requestDigest: digest,
    receiptToken: randomUUID(),
  } satisfies StoreOrder;
  const result = await appendStoreLineOnce(ORDERS_FILE, order);
  return { order: verify(result.row), created: result.created };
}

export async function readStoreOrders() {
  return (await readStoreLines<StoreOrder>(ORDERS_FILE)).map(withOrderDefaults);
}

export async function findStoreOrder(orderId: string) {
  return (await readStoreOrders()).find((order) => order.id === orderId) || null;
}

export async function updateStoreOrder(orderId: string, updater: (order: StoreOrder) => StoreOrder) {
  return updateStoreLine<StoreOrder>(ORDERS_FILE, orderId, (order) => updater({ ...withOrderDefaults(order), updatedAt: new Date().toISOString() }));
}

export async function appendAnalyticsEvent(event: AnalyticsEvent) {
  await appendStoreLine(EVENTS_FILE, event);
}

export async function readAnalyticsEvents() {
  const [events, inquiries] = await Promise.all([readStoreLines<AnalyticsEvent>(EVENTS_FILE), readInquiryEvents()]);
  return [...events.map(normalizePageView), ...inquiries].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

export async function readRefundRecords() {
  return readStoreLines<RefundRecord>(REFUNDS_FILE);
}

export async function appendRefundRecord(record: RefundRecord) {
  await appendStoreLine(REFUNDS_FILE, record);
}

export async function readShipmentRecords() {
  return readStoreLines<ShipmentRecord>(SHIPMENTS_FILE);
}

export async function appendShipmentRecord(record: ShipmentRecord) {
  await appendStoreLine(SHIPMENTS_FILE, record);
}

export async function readAuthorizationRecords() {
  return readStoreLines<AuthorizationRecord>(AUTHORIZATIONS_FILE);
}

export async function appendAuthorizationRecord(record: AuthorizationRecord) {
  await appendStoreLine(AUTHORIZATIONS_FILE, record);
}

export async function getCommerceSnapshot(filter?: { from?: Date; to?: Date }) {
  const [orders, events] = await Promise.all([readStoreOrders(), readAnalyticsEvents()]);
  const inside = (timestamp: string) => {
    const time = new Date(timestamp).getTime();
    if (Number.isNaN(time)) return false;
    if (filter?.from && time < filter.from.getTime()) return false;
    if (filter?.to && time > filter.to.getTime()) return false;
    return true;
  };
  const scopedOrders = orders.filter((order) => inside(order.createdAt));
  const scopedEvents = events.filter((event) => inside(event.timestamp) && isRealEvent(event));
  const paidOrders = scopedOrders.filter(isPaidOrder);
  return {
    metrics: {
      orders: scopedOrders.length,
      pendingPayment: scopedOrders.filter((order) => order.status === "pending_payment").length,
      paidOrders: paidOrders.length,
      revenue: paidOrders.reduce((sum, order) => sum + order.total, 0),
      visitors: new Set(scopedEvents.map((event) => event.visitorId)).size,
      pageViews: scopedEvents.filter(isPageView).length,
    },
    recentOrders: scopedOrders.slice(-12).reverse(),
    recentEvents: scopedEvents.slice(-24).reverse(),
    paymentGateway: {
      provider: "Manual Quote / Card Gateway",
      status: process.env.CARD_GATEWAY_ENABLED ? "configured" : "manual quote ready",
      createEndpoint: "/api/checkout/create-order",
      notifyEndpoint: "pending gateway integration",
    },
  };
}
