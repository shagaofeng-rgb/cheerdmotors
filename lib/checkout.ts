export const MAX_CHECKOUT_LINES = 12;
export const MAX_CHECKOUT_QUANTITY = 99;
export const CART_STORAGE_KEY = "cheerdmoto_cart";

export type CheckoutSelection = { productSlug: string; variantId?: string; quantity: number };
export type CartItem = CheckoutSelection & { productName: string; variantLabel?: string; price: number };
export type CheckoutLine = CheckoutSelection & { productName: string; variantLabel: string; sku?: string; image: string; unitPrice: number; subtotal: number };

export function validCatalogIdentifier(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value);
}

export function validCheckoutQuantity(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_CHECKOUT_QUANTITY;
}

export function parseCheckoutSelections(value: unknown): CheckoutSelection[] | null {
  if (!Array.isArray(value) || !value.length || value.length > MAX_CHECKOUT_LINES) return null;
  const items: CheckoutSelection[] = [];
  for (const item of value) {
    if (!item || !validCatalogIdentifier(item.productSlug) || !validCheckoutQuantity(item.quantity)) return null;
    if (item.variantId !== undefined && item.variantId !== "" && !validCatalogIdentifier(item.variantId)) return null;
    items.push({ productSlug: item.productSlug, variantId: item.variantId || undefined, quantity: item.quantity });
  }
  return items;
}

export function checkoutHref(items: CheckoutSelection[]) {
  const params = new URLSearchParams();
  for (const item of items) params.append("item", `${item.productSlug}:${item.variantId || ""}:${item.quantity}`);
  return `/checkout?${params}`;
}

export function selectionsFromQuery(value: string | string[]) {
  return parseCheckoutSelections((Array.isArray(value) ? value : [value]).map((item) => {
    const [productSlug, variantId, quantity, ...rest] = item.split(":");
    return rest.length || !/^\d+$/.test(quantity ?? "") ? null : { productSlug, variantId, quantity: Number(quantity) };
  }));
}

export function checkoutSubtotal(lines: CheckoutLine[]) {
  return lines.reduce((cents, line) => cents + Math.round(line.subtotal * 100), 0) / 100;
}

export function checkoutMoney(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

export function readCartItems(): CartItem[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];
    return stored.filter((item): item is CartItem => Boolean(parseCheckoutSelections([item]) && typeof item.productName === "string" && Number.isFinite(item.price) && item.price > 0));
  } catch { return []; }
}
