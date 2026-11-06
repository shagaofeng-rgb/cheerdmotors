import InnerPage from "@/components/InnerPage";
import CheckoutClient from "@/components/CheckoutClient";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { absoluteUrl } from "@/lib/content";
import { findStoreOrder, resolveCheckoutItems } from "@/lib/commerceStore";
import { parseCheckoutSelections, selectionsFromQuery, type CheckoutLine } from "@/lib/checkout";
import { CustomerRequestError } from "@/lib/customerRequests";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout | COWIN",
  description: "Review COWIN products and submit an order request.",
  alternates: { canonical: absoluteUrl("/checkout") },
  robots: { index: false, follow: false },
};

type Props = {
  searchParams: Promise<{ productSlug?: string; quantity?: string; variantId?: string; orderId?: string; item?: string | string[] }>;
};

export default async function CheckoutPage({ searchParams }: Props) {
  const params = await searchParams;
  let items: CheckoutLine[] = [];
  let notice = "";
  let receipt = "";
  if (params.orderId) {
    const token = (await cookies()).get("cowin_order_receipt")?.value || "";
    if (/^CM[0-9A-F]{20,30}$/.test(params.orderId) && /^[a-f0-9-]{36}$/.test(token)) {
      const order = await findStoreOrder(params.orderId);
      if (order?.receiptToken && token.length === order.receiptToken.length && timingSafeEqual(Buffer.from(token), Buffer.from(order.receiptToken))) receipt = order.id;
    }
    if (!receipt) notice = "We could not verify this order request in this browser. Contact support if you need help.";
  } else if (params.item || params.productSlug) {
    const selections = params.item ? selectionsFromQuery(params.item) : parseCheckoutSelections([{ productSlug: params.productSlug, variantId: params.variantId, quantity: params.quantity === undefined ? 1 : /^\d+$/.test(params.quantity) ? Number(params.quantity) : 0 }]);
    try {
      if (!selections) throw new CustomerRequestError("Your selection is invalid. Update it and try again.");
      items = await resolveCheckoutItems(selections);
    } catch (error) {
      if (!(error instanceof CustomerRequestError)) console.error("checkout_catalog_unavailable");
      notice = error instanceof CustomerRequestError ? error.message : "We could not load your selection. Please try again.";
    }
  }
  return (
    <InnerPage>
      <CheckoutClient items={items} notice={notice} receipt={receipt} fromBag={Boolean(params.item)} />
    </InnerPage>
  );
}
