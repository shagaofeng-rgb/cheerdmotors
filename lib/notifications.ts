import { createHash } from "node:crypto";
import { appendStoreLine, appendStoreLineOnce, readStoreLines, requireCustomerStorage } from "@/lib/durableStore";

const NOTIFICATION_LOG_FILE = "notification-log.jsonl";
const NEWSLETTER_FILE = "newsletter-subscribers.jsonl";
export const CUSTOMER_NOTIFICATION_EMAIL = "info@cheerdmotos.com";

type CustomerSubmissionKind = "inquiry" | "order" | "newsletter";

export type CustomerNotificationPayload = {
  name: string;
  email: string;
  phone: string;
  company: string;
  country: string;
  product: string;
  message: string;
  page: string;
  createdAt: string;
  address?: string;
  orderId?: string;
};

type NotificationLog = {
  type: CustomerSubmissionKind;
  reference?: string;
  status: "started" | "accepted" | "sent" | "failed" | "skipped";
  reason?: string;
  startedAt: string;
  completedAt?: string;
  providerId?: string;
};

export function readNotificationHistory(limit = 30) {
  return readStoreLines<NotificationLog>(NOTIFICATION_LOG_FILE, limit);
}

function value(key: string) {
  return (process.env[key] || "").trim();
}

export function notificationStatus() {
  const from = value("RESEND_FROM") || value("SMTP_FROM");
  return {
    resendConfigured: Boolean(value("RESEND_API_KEY")),
    senderConfigured: Boolean(from),
    deliveryConfigured: Boolean(value("RESEND_API_KEY") && from),
    smtpConfigured: Boolean(value("SMTP_HOST") && value("SMTP_USER") && value("SMTP_PASSWORD")),
    to: CUSTOMER_NOTIFICATION_EMAIL,
    from,
  };
}

function escapeHtml(input: string) {
  return input.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}

function submissionLabel(kind: CustomerSubmissionKind) {
  if (kind === "order") return "order request";
  if (kind === "newsletter") return "newsletter subscription";
  return "inquiry";
}

function submissionHtml(kind: CustomerSubmissionKind, payload: CustomerNotificationPayload) {
  const address = payload.address ? `<p><strong>Shipping address:</strong><br>${escapeHtml(payload.address).replace(/\n/g, "<br>")}</p>` : "";
  const orderId = payload.orderId ? `<p><strong>Order ID:</strong> ${escapeHtml(payload.orderId)}</p>` : "";
  return `<h2>New COWIN ${submissionLabel(kind)}</h2>${orderId}<p><strong>Name:</strong> ${escapeHtml(payload.name)}</p><p><strong>Email:</strong> ${escapeHtml(payload.email)}</p><p><strong>Phone:</strong> ${escapeHtml(payload.phone)}</p><p><strong>Company:</strong> ${escapeHtml(payload.company)}</p><p><strong>Country:</strong> ${escapeHtml(payload.country)}</p><p><strong>Product:</strong> ${escapeHtml(payload.product)}</p><p><strong>Page:</strong> ${escapeHtml(payload.page)}</p>${address}<p><strong>Message:</strong><br>${escapeHtml(payload.message).replace(/\n/g, "<br>")}</p>`;
}

function submissionText(kind: CustomerSubmissionKind, payload: CustomerNotificationPayload) {
  return `New COWIN ${submissionLabel(kind)}\n${payload.orderId ? `Order ID: ${payload.orderId}\n` : ""}Name: ${payload.name}\nEmail: ${payload.email}\nPhone: ${payload.phone}\nCompany: ${payload.company}\nCountry: ${payload.country}\nProduct: ${payload.product}\nPage: ${payload.page}${payload.address ? `\nShipping address:\n${payload.address}` : ""}\nMessage:\n${payload.message}`;
}

async function sendResendEmail(kind: CustomerSubmissionKind, reference: string, payload: CustomerNotificationPayload) {
  const status = notificationStatus();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${value("RESEND_API_KEY")}`, "Content-Type": "application/json", "Idempotency-Key": `cowin/${kind}/${reference}` },
    body: JSON.stringify({
      from: status.from,
      to: [status.to],
      subject: `New COWIN ${submissionLabel(kind)}: ${payload.product || payload.name || payload.email}`,
      html: submissionHtml(kind, payload),
      text: submissionText(kind, payload),
      reply_to: payload.email || undefined,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(4_000),
  });
  const result = await response.json().catch(() => ({})) as { id?: unknown };
  return { status: response.status, providerId: response.ok && typeof result.id === "string" ? result.id : undefined };
}

export async function notifyCustomerSubmission(kind: CustomerSubmissionKind, reference: string, payload: CustomerNotificationPayload) {
  const startedAt = new Date().toISOString();
  const entry = { type: kind, reference, startedAt };
  const log = async (status: NotificationLog["status"], extra?: { providerId?: string; reason?: string }) => {
    const row = { ...entry, status, ...extra, ...(status === "started" ? {} : { completedAt: new Date().toISOString() }) };
    try { await appendStoreLine(NOTIFICATION_LOG_FILE, row); }
    catch { console.error("notification_status_not_saved", { kind, reference, status }); }
    if (status === "failed" || status === "skipped") console.error("notification_unavailable", { kind, reference, reason: extra?.reason });
  };
  try {
    const claim = await appendStoreLineOnce("notification-attempts.jsonl", { ...entry, idempotencyKey: `${kind}-${reference}` });
    if (!claim.created) return "already_processed";
    const config = notificationStatus();
    if (!config.deliveryConfigured) {
      await log("skipped", { reason: !config.resendConfigured ? "RESEND_API_KEY missing" : "RESEND_FROM missing" });
      return "saved";
    }
    await log("started");
    let reason = "transport_unavailable";
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await sendResendEmail(kind, reference, payload);
        if (result.providerId) {
          await log("accepted", { providerId: result.providerId });
          return "accepted";
        }
        reason = `provider_http_${result.status}`;
        if (result.status !== 429 && result.status < 500) break;
      } catch {
        reason = "transport_unavailable";
      }
      if (!attempt) await new Promise((resolve) => setTimeout(resolve, 400));
    }
    await log("failed", { reason });
  } catch {
    console.error("notification_claim_unavailable", { kind, reference });
  }
  return "saved";
}

export async function saveNewsletterSubscriber(email: string, source = "footer") {
  const cleanEmail = email.trim().toLowerCase().slice(0, 180);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { ok: false, error: "Invalid email" };
  requireCustomerStorage();
  const idempotencyKey = createHash("sha256").update(cleanEmail).digest("hex");
  const existing = await readStoreLines<{ email?: string; idempotencyKey?: string }>(NEWSLETTER_FILE);
  if (existing.some((subscriber) => subscriber.email?.trim().toLowerCase() === cleanEmail)) return { ok: true, alreadySubscribed: true };
  const createdAt = new Date().toISOString();
  const { row } = await appendStoreLineOnce(NEWSLETTER_FILE, { id: `newsletter-${idempotencyKey.slice(0, 24)}`, idempotencyKey, email: cleanEmail, source, createdAt, consent: true });
  const notification = await notifyCustomerSubmission("newsletter", row.id, { name: "Newsletter subscriber", email: cleanEmail, phone: "", company: "", country: "", product: "Product updates", message: `Subscription source: ${row.source}`, page: row.source, createdAt: row.createdAt });
  return { ok: true, notification };
}
