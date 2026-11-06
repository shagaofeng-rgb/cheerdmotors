import crypto from "node:crypto";
import type { AnalyticsEvent } from "@/lib/commerceStore";

export type TrafficQuality = "real" | "internal_test" | "bot" | "excluded";
export type TrafficChannel = "Direct" | "Google" | "Bing" | "Other Search" | "Social" | "Referral" | "Email" | "Internal";

export type EnrichedAnalyticsEvent = AnalyticsEvent & {
  ipHash?: string;
  maskedIp?: string;
  region?: string;
  landingPage?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  trafficQuality?: TrafficQuality;
  exclusionReason?: string;
  channel?: TrafficChannel;
};

export type VisitorProfile = {
  visitorId: string;
  firstSeen: string;
  lastSeen: string;
  visitCount: number;
  pageViews: number;
  lastPage: string;
  country: string;
  city: string;
  maskedIp: string;
  channel: TrafficChannel;
  device: string;
  quality: TrafficQuality;
  classification: "新访客" | "回访客" | "高意向" | "已留资";
  interestedProducts: string[];
  customerName: string;
  email: string;
  phone: string;
  company: string;
};

export type VisitorJourney = {
  profile: VisitorProfile | null;
  linkedVisitorIds: string[];
  events: EnrichedAnalyticsEvent[];
  sessions: Array<{ id: string; startedAt: string; endedAt: string; events: EnrichedAnalyticsEvent[] }>;
};

const BOT_PATTERN = /(?:bot\b|crawler|spider|headless|lighthouse|pagespeed|prerender|puppeteer|playwright|cypress|selenium|phantomjs|curl\/|wget\/)/i;
const INTERNAL_PATTERN = /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\.vercel\.app|cmd_sco|analytics_test|codex|collects?)/i;
const SOCIAL_HOSTS = ["facebook.com", "instagram.com", "linkedin.com", "tiktok.com", "x.com", "twitter.com", "youtube.com", "pinterest.com"];

function host(value: string) {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function channelForEvent(event: AnalyticsEvent): TrafficChannel {
  const source = `${event.referrer} ${event.utmSource || event.payload?.utm_source || ""} ${event.utmMedium || event.payload?.utm_medium || ""}`.toLowerCase();
  if (!source.trim()) return "Direct";
  if (/(?:google\.|\bgoogle\b)/.test(source)) return "Google";
  if (/(?:bing\.|\bbing\b)/.test(source)) return "Bing";
  if (/duckduckgo|yahoo\.|baidu\.|yandex\./.test(source)) return "Other Search";
  if (SOCIAL_HOSTS.some((item) => source.includes(item))) return "Social";
  if (/email|newsletter|edm/.test(source)) return "Email";
  if (/cheerdmotors\.com/.test(source)) return "Internal";
  return "Referral";
}

export function classifyTraffic(event: AnalyticsEvent): { quality: TrafficQuality; reason: string } {
  const evidence = [event.page, event.referrer, event.browser, event.os, event.utmSource, event.utmMedium, event.utmCampaign, String(event.payload?.environment || "")].join(" ");
  if (event.payload?.testTraffic === true || INTERNAL_PATTERN.test(evidence)) return { quality: "internal_test", reason: "内部、本地、预览或 Collects/Codex 测试流量" };
  if (BOT_PATTERN.test(evidence)) return { quality: "bot", reason: "自动化浏览器或搜索爬虫" };
  if (event.page.startsWith("/admin") || event.visitorId === "admin") return { quality: "excluded", reason: "后台运营操作" };
  if (event.trafficQuality === "excluded") return { quality: "excluded", reason: event.exclusionReason || "已由数据质量规则排除" };
  return { quality: "real", reason: "" };
}

export function pageViewType(pathname: string) {
  return /^\/products\/[a-z0-9_-]+\/?$/.test(pathname) ? "product_view" : "page_view";
}

export function normalizePageView(event: AnalyticsEvent): AnalyticsEvent {
  if (event.type !== "page_view" && event.type !== "product_view") return event;
  const path = event.page.split(/[?#]/, 1)[0];
  const type = pageViewType(path);
  return { ...event, type, payload: type === "product_view" ? { ...event.payload, productSlug: path.split("/")[2] } : event.payload };
}

export function isPageView(event: AnalyticsEvent) {
  return event.type === "page_view" || event.type === "product_view" || event.type === "checkout_start";
}

export function enrichEvent(event: AnalyticsEvent): EnrichedAnalyticsEvent {
  const classification = classifyTraffic(event);
  return { ...event, channel: channelForEvent(event), trafficQuality: classification.quality, exclusionReason: classification.reason };
}

export function isRealEvent(event: AnalyticsEvent) {
  return enrichEvent(event).trafficQuality === "real";
}

export function maskedIp(value: string) {
  if (!value) return "";
  if (value.includes(":")) return `${value.split(":").slice(0, 3).join(":")}::*`;
  const parts = value.split(".");
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.*` : "";
}

export function hashIp(value: string) {
  if (!value) return "";
  const secret = process.env.ANALYTICS_IP_HASH_SALT || process.env.ADMIN_JWT_SECRET || "cheerdmotors-analytics-ip";
  return crypto.createHmac("sha256", secret).update(value).digest("hex").slice(0, 24);
}

function sortedEvents(events: AnalyticsEvent[]) {
  return [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

function contactIdentity(event: AnalyticsEvent) {
  const payload = event.payload || {};
  const email = String(payload.email || "").trim().toLowerCase();
  const phone = String(payload.phone || "").replace(/[^0-9+]/g, "");
  return {
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
    phone: phone.length >= 6 ? phone : "",
    name: String(payload.name || "").trim().slice(0, 120),
    company: String(payload.company || "").trim().slice(0, 120),
  };
}

function identitiesFor(events: AnalyticsEvent[]) {
  const identities = events.map(contactIdentity);
  return {
    email: identities.map((item) => item.email).find(Boolean) || "",
    phone: identities.map((item) => item.phone).find(Boolean) || "",
    name: identities.map((item) => item.name).find(Boolean) || "",
    company: identities.map((item) => item.company).find(Boolean) || "",
  };
}

export function buildVisitorProfiles(events: AnalyticsEvent[]): VisitorProfile[] {
  const groups = new Map<string, AnalyticsEvent[]>();
  events.filter(isRealEvent).forEach((event) => groups.set(event.visitorId, [...(groups.get(event.visitorId) || []), event]));
  return [...groups.entries()].map(([visitorId, rawEvents]) => {
    const rows = sortedEvents(rawEvents);
    const latest = rows.at(-1)!;
    const sessions = new Set(rows.map((event) => event.sessionId).filter(Boolean));
    const productInterest = [...new Set(rows.map((event) => String(event.payload?.productSlug || event.payload?.product || "")).filter(Boolean))];
    const hasLead = rows.some((event) => event.type === "contact_inquiry" || event.type === "order_created");
    const classification: VisitorProfile["classification"] = hasLead ? "已留资" : sessions.size > 1 ? "回访客" : productInterest.length || rows.some((event) => event.page.includes("/checkout")) ? "高意向" : "新访客";
    const enriched = enrichEvent(latest);
    const identity = identitiesFor(rows);
    return {
      visitorId,
      firstSeen: rows[0].timestamp,
      lastSeen: latest.timestamp,
      visitCount: sessions.size,
      pageViews: rows.filter(isPageView).length,
      lastPage: latest.page,
      country: latest.country || "未知",
      city: latest.city || "",
      maskedIp: latest.maskedIp || "",
      channel: enriched.channel!,
      device: latest.device || "Unknown",
      quality: enriched.trafficQuality!,
      classification,
      interestedProducts: productInterest,
      customerName: identity.name,
      email: identity.email,
      phone: identity.phone,
      company: identity.company,
    };
  }).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

export function buildVisitorJourney(events: AnalyticsEvent[], visitorId: string): VisitorJourney {
  const realEvents = events.filter(isRealEvent);
  const directEvents = realEvents.filter((event) => event.visitorId === visitorId);
  const initialIdentity = identitiesFor(directEvents);
  const identityMatches = (event: AnalyticsEvent) => {
    const identity = contactIdentity(event);
    return Boolean((initialIdentity.email && identity.email === initialIdentity.email) || (initialIdentity.phone && identity.phone === initialIdentity.phone));
  };
  const linkedVisitorIds = new Set(directEvents.map((event) => event.visitorId));
  if (initialIdentity.email || initialIdentity.phone) {
    realEvents.filter(identityMatches).forEach((event) => linkedVisitorIds.add(event.visitorId));
  }
  const rows = sortedEvents(realEvents.filter((event) => linkedVisitorIds.has(event.visitorId))).map(enrichEvent);
  const sessionGroups = new Map<string, EnrichedAnalyticsEvent[]>();
  rows.forEach((event) => {
    const key = event.sessionId || `session-${event.id}`;
    sessionGroups.set(key, [...(sessionGroups.get(key) || []), event]);
  });
  const sessions = [...sessionGroups.entries()]
    .map(([id, sessionEvents]) => ({ id, startedAt: sessionEvents[0].timestamp, endedAt: sessionEvents.at(-1)!.timestamp, events: [...sessionEvents].reverse() }))
    .sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  return {
    profile: buildVisitorProfiles(events).find((profile) => profile.visitorId === visitorId) || null,
    linkedVisitorIds: [...linkedVisitorIds].sort(),
    events: [...rows].reverse(),
    sessions,
  };
}

export function groupCounts(values: string[]) {
  const groups = new Map<string, number>();
  values.filter(Boolean).forEach((value) => groups.set(value, (groups.get(value) || 0) + 1));
  return [...groups.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

export function trafficTrend(events: AnalyticsEvent[]) {
  const groups = new Map<string, { date: string; visitors: Set<string>; pageViews: number; leads: number }>();
  events.filter(isRealEvent).forEach((event) => {
    const time = Date.parse(event.timestamp);
    if (!Number.isFinite(time)) return;
    const date = new Date(time + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const current = groups.get(date) || { date, visitors: new Set<string>(), pageViews: 0, leads: 0 };
    current.visitors.add(event.visitorId);
    if (isPageView(event)) current.pageViews += 1;
    if (event.type === "contact_inquiry" || event.type === "order_created") current.leads += 1;
    groups.set(date, current);
  });
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date)).map((row) => ({ date: row.date, visitors: row.visitors.size, pageViews: row.pageViews, leads: row.leads }));
}
