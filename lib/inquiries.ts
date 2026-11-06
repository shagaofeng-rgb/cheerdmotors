import { randomUUID } from "node:crypto";
import type { AnalyticsEvent } from "@/lib/commerceStore";
import type { CustomerNotificationPayload } from "@/lib/notifications";
import { appendStoreLineOnce, readStoreLines, requireCustomerStorage } from "@/lib/durableStore";
import { CustomerRequestError, requestDigest } from "@/lib/customerRequests";

type Inquiry = CustomerNotificationPayload & { topic: string; units: string; deliveryTiming: string };
type InquiryRecord = {
  idempotencyKey: string;
  digest: string;
  id: string;
  data: Inquiry;
  journey: Pick<AnalyticsEvent, "visitorId" | "sessionId" | "referrer" | "device" | "browser" | "os">;
};

const INQUIRIES = "inquiries.jsonl";

export async function saveInquiry(data: Inquiry, idempotencyKey: string, journey: InquiryRecord["journey"]) {
  requireCustomerStorage();
  const { createdAt: _createdAt, ...fields } = data;
  const digest = requestDigest(fields);
  const { row } = await appendStoreLineOnce<InquiryRecord>(INQUIRIES, { idempotencyKey, digest, id: `IN-${randomUUID()}`, data, journey });
  if (row.digest !== digest) throw new CustomerRequestError("This request has already been used. Refresh before sending a different inquiry.", 409);
  return row;
}

export async function readInquiryEvents(): Promise<AnalyticsEvent[]> {
  return (await readStoreLines<InquiryRecord>(INQUIRIES)).map(({ id, data, journey }) => ({
    ...journey,
    id,
    type: "contact_inquiry",
    page: data.page,
    pageTitle: "Contact Inquiry",
    country: data.country,
    city: "",
    timestamp: data.createdAt,
    payload: { ...data, message: inquiryMessage(data) },
  }));
}

export function inquiryMessage(data: Inquiry) {
  return [data.topic && `Inquiry type: ${data.topic}`, data.units && `Quantity: ${data.units}`, data.deliveryTiming && `Delivery timing: ${data.deliveryTiming}`, data.message].filter(Boolean).join("\n");
}
