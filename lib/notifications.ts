import { appendStoreLine, readStoreLines } from "@/lib/durableStore";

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

export type InquiryNotificationPayload = CustomerNotificationPayload;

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

async function sendResendEmail(kind: CustomerSubmissionKind, payload: CustomerNotificationPayload) {
  const status = notificationStatus();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${value("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: status.from,
      to: [status.to],
      subject: `New COWIN ${submissionLabel(kind)}: ${payload.product || payload.name || payload.email}`,
      html: submissionHtml(kind, payload),
      text: submissionText(kind, payload),
      reply_to: payload.email || undefined,
    }),
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(result.message || result.error || `Resend failed: ${response.status}`));
  return result;
}

export async function notifyCustomerSubmission(kind: CustomerSubmissionKind, payload: CustomerNotificationPayload) {
  const status = notificationStatus();
  const startedAt = new Date().toISOString();
  if (!status.deliveryConfigured) {
    const reason = !status.resendConfigured ? "RESEND_API_KEY missing" : "RESEND_FROM missing";
    await appendStoreLine(NOTIFICATION_LOG_FILE, { type: kind, status: "skipped", provider: "resend", reason, startedAt, to: status.to });
    return { ok: false, skipped: true, reason };
  }
  try {
    const result = await sendResendEmail(kind, payload);
    await appendStoreLine(NOTIFICATION_LOG_FILE, { type: kind, status: "sent", provider: "resend", startedAt, completedAt: new Date().toISOString(), to: status.to });
    return { ok: true, skipped: false, result };
  } catch (error) {
    await appendStoreLine(NOTIFICATION_LOG_FILE, { type: kind, status: "failed", provider: "resend", startedAt, completedAt: new Date().toISOString(), to: status.to, error: error instanceof Error ? error.message : "Unknown error" });
    return { ok: false, skipped: false, reason: error instanceof Error ? error.message : "Unknown error" };
  }
}

export function notifyInquiry(payload: InquiryNotificationPayload) {
  return notifyCustomerSubmission("inquiry", payload);
}

export function notifyOrder(payload: CustomerNotificationPayload) {
  return notifyCustomerSubmission("order", payload);
}

export async function saveNewsletterSubscriber(email: string, source = "footer") {
  const cleanEmail = email.trim().toLowerCase().slice(0, 180);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { ok: false, error: "Invalid email" };
  const existing = await readStoreLines<{ email?: string }>(NEWSLETTER_FILE);
  if (existing.some((subscriber) => subscriber.email?.trim().toLowerCase() === cleanEmail)) return { ok: true, alreadySubscribed: true };
  await appendStoreLine(NEWSLETTER_FILE, { id: `newsletter-${Date.now()}`, email: cleanEmail, source, createdAt: new Date().toISOString(), consent: true });
  const notification = await notifyCustomerSubmission("newsletter", { name: "Newsletter subscriber", email: cleanEmail, phone: "", company: "", country: "", product: "Product updates", message: `Subscription source: ${source}`, page: source, createdAt: new Date().toISOString() });
  return { ok: true, notification: notification.ok ? "sent" : "saved" };
}
