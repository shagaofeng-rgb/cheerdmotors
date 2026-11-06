import { appendAnalyticsEvent } from "@/lib/commerceStore";
import { hashIp, maskedIp, enrichEvent, pageViewType } from "@/lib/trafficAnalytics";
import { readCustomerRequest, CustomerRequestError, field } from "@/lib/customerRequests";
import { validCatalogIdentifier, validCheckoutQuantity } from "@/lib/checkout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function requestIp(request: Request) {
  return (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "").split(",")[0].trim();
}

function locationHeader(request: Request, name: string) {
  const value = request.headers.get(name) || "";
  try {
    return decodeURIComponent(value).slice(0, 120);
  } catch {
    return value.slice(0, 120);
  }
}

function cleanPath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  try {
    const url = new URL(value, "https://cheerdmotors.com");
    return url.origin === "https://cheerdmotors.com" ? url : null;
  }
  catch { return null; }
}

export async function POST(request: Request) {
  let payload: Record<string, unknown>;
  try { payload = await readCustomerRequest(request); }
  catch (error) { return Response.json({ ok: false }, { status: error instanceof CustomerRequestError ? error.status : 400 }); }
  const now = new Date().toISOString();
  const path = cleanPath(field(payload.page, 500));
  const eventPayload = payload.payload && typeof payload.payload === "object" ? payload.payload as Record<string, unknown> : {};
  const skipped = () => Response.json({ ok: true, recorded: false }, { headers: { "Cache-Control": "no-store" } });
  if (!path || path.pathname.startsWith("/admin") || path.searchParams.has("cmd_sco") || eventPayload.testTraffic === true || payload.type === "analytics_test") return skipped();
  if (!["page_view", "product_view", "add_to_cart", "checkout_start"].includes(field(payload.type))) return skipped();
  const type = payload.type === "add_to_cart" && pageViewType(path.pathname) === "product_view" && validCheckoutQuantity(eventPayload.quantity)
    ? "add_to_cart"
    : path.pathname === "/checkout" && (path.searchParams.has("productSlug") || path.searchParams.has("item")) ? "checkout_start" : pageViewType(path.pathname);
  const safeReferrer = field(payload.referrer, 500).split(/[?#]/, 1)[0];
  const landing = cleanPath(field(payload.landingPage, 500));
  const environment = new URL(request.url).hostname;
  const product = path.pathname.split("/")[2];
  const ip = requestIp(request);
  const search = path.searchParams;
  const event = enrichEvent({
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    type,
    visitorId: field(payload.visitorId, 160) || "anonymous",
    sessionId: field(payload.sessionId, 160) || "session",
    page: path.pathname,
    pageTitle: String(payload.pageTitle || "").slice(0, 240),
    referrer: safeReferrer,
    country: locationHeader(request, "x-vercel-ip-country") || locationHeader(request, "cf-ipcountry") || "",
    city: locationHeader(request, "x-vercel-ip-city"),
    device: String(payload.device || "Unknown").slice(0, 40),
    browser: String(request.headers.get("user-agent") || payload.browser || "Unknown").slice(0, 260),
    os: String(payload.os || "Unknown").slice(0, 80),
    timestamp: now,
    payload: { environment, ...(validCatalogIdentifier(product) && ["add_to_cart", "product_view"].includes(type) ? { productSlug: product } : {}), ...(type === "add_to_cart" ? { quantity: eventPayload.quantity } : {}) },
    ipHash: hashIp(ip),
    maskedIp: maskedIp(ip),
    region: locationHeader(request, "x-vercel-ip-country-region"),
    landingPage: landing?.pathname || path.pathname,
    utmSource: (search.get("utm_source") || landing?.searchParams.get("utm_source") || "").slice(0, 120),
    utmMedium: (search.get("utm_medium") || landing?.searchParams.get("utm_medium") || "").slice(0, 120),
    utmCampaign: (search.get("utm_campaign") || landing?.searchParams.get("utm_campaign") || "").slice(0, 120),
  });
  if (event.trafficQuality !== "real" || /collects?|codex/i.test(event.utmSource || "")) return skipped();
  await appendAnalyticsEvent(event);
  return Response.json({ ok: true, recorded: true }, { headers: { "Cache-Control": "no-store" } });
}
