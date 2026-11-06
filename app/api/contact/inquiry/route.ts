import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { notifyCustomerSubmission } from "@/lib/notifications";
import { customerRequestFailure, CustomerRequestError, field, limitCustomerRequest, readCustomerRequest, requestKey, validEmail } from "@/lib/customerRequests";
import { inquiryMessage, saveInquiry } from "@/lib/inquiries";
import { hashIp } from "@/lib/trafficAnalytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const isForm = request.headers.get("content-type")?.includes("application/x-www-form-urlencoded");
  try {
    const payload = await readCustomerRequest(request);
    if (field(payload.website)) throw new CustomerRequestError("Invalid submission.");
    const name = field(payload.name, 120);
    const email = field(payload.email, 180).toLowerCase();
    const message = field(payload.message, 2000);
    if (!name || !message || !validEmail(email)) throw new CustomerRequestError("Name, valid email and message are required.");
    const idempotencyKey = requestKey(payload.idempotencyKey || (isForm ? randomUUID() : ""));
    await limitCustomerRequest(request, "inquiry", 12);
    const inquiry = await saveInquiry({ name, email, message, phone: field(payload.phone, 80), company: field(payload.company, 120), country: field(payload.country, 100), product: field(payload.product, 180), topic: field(payload.topic, 40), units: field(payload.units, 24), deliveryTiming: field(payload.deliveryTiming, 120), page: "/contact", createdAt: new Date().toISOString() }, idempotencyKey, {
      visitorId: field(payload.visitorId, 160) || `contact-${hashIp(email)}`,
      sessionId: field(payload.sessionId, 160) || `contact-${idempotencyKey}`,
      referrer: field(payload.referrer, 240),
      device: field(payload.device, 40) || "Unknown",
      browser: field(request.headers.get("user-agent"), 260) || "Contact Form",
      os: field(payload.os, 80) || "Unknown",
    });
    const notification = await notifyCustomerSubmission("inquiry", inquiry.id, { ...inquiry.data, message: inquiryMessage(inquiry.data) });
    if (isForm) {
      const response = NextResponse.redirect(new URL(`/contact?sent=${encodeURIComponent(inquiry.id)}`, request.url), 303);
      response.cookies.set("cowin_inquiry_receipt", inquiry.id, { httpOnly: true, secure: process.env.VERCEL === "1", sameSite: "lax", path: "/contact", maxAge: 60 * 5 });
      return response;
    }
    return Response.json({ ok: true, reference: inquiry.id, notification }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const response = customerRequestFailure(error, "inquiry");
    if (isForm) return Response.redirect(new URL(`/contact?error=${response.status === 400 ? "invalid" : "save"}`, request.url), 303);
    return response;
  }
}
