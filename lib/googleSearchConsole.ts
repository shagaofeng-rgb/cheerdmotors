import crypto from "node:crypto";
import { allowStoreRequest, appendStoreLine, readStoreLines, readStoreObject, writeStoreObject } from "@/lib/durableStore";
import { editorialSitemap, storefrontSitemap } from "@/lib/sitemaps";

const GSC_STORE_FILE = "google-search-console.json";
const GSC_SYNC_LOG_FILE = "google-search-sync-log.jsonl";
const GSC_SITEMAP_STORE_FILE = "google-search-sitemap-submission.json";
// Vercel can start a scheduled job a few minutes after its CRON expression.
// Keep a near-weekly guard so the Monday schedule is not double-submitted.
const GOOGLE_SYNC_MINIMUM_INTERVAL_MS = (6 * 24 + 23) * 60 * 60 * 1000;
const GSC_SCOPE = "https://www.googleapis.com/auth/webmasters";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export type GoogleSearchRow = {
  keys: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

export type GoogleSearchSnapshot = {
  configured: boolean;
  siteUrl: string;
  syncedAt: string;
  startDate: string;
  endDate: string;
  totals: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  };
  queryPages: GoogleSearchRow[];
  queries: GoogleSearchRow[];
  pages: GoogleSearchRow[];
  countries: GoogleSearchRow[];
  devices: GoogleSearchRow[];
  dates: GoogleSearchRow[];
  error: string;
};

type SearchAnalyticsResponse = {
  rows?: GoogleSearchRow[];
  responseAggregationType?: string;
};

function base64Url(value: string | Buffer) {
  return Buffer.from(value).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function envValue(key: string) {
  return (process.env[key] || "").trim();
}

function privateKey() {
  return envValue("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY").replace(/\\n/g, "\n");
}

export function googleSearchConsoleStatus() {
  const siteUrl = envValue("GOOGLE_SEARCH_CONSOLE_SITE_URL") || envValue("GOOGLE_SITE_URL") || "sc-domain:cheerdmotors.com";
  const clientEmail = envValue("GOOGLE_SERVICE_ACCOUNT_EMAIL") || envValue("GOOGLE_CLIENT_EMAIL");
  const hasPrivateKey = Boolean(privateKey());
  return {
    configured: Boolean(siteUrl && clientEmail && hasPrivateKey),
    siteUrl,
    clientEmailConfigured: Boolean(clientEmail),
    privateKeyConfigured: hasPrivateKey,
  };
}

function defaultDateWindow() {
  const end = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  const start = new Date(end.getTime() - 27 * 24 * 60 * 60 * 1000);
  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}

function normalizeDate(value: string | null, fallback: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value))) return fallback;
  return new Date(value).toISOString().slice(0, 10) === value ? value : fallback;
}

export function googleSearchDateRange(formData?: FormData) {
  const defaults = defaultDateWindow();
  const startDate = normalizeDate(formData ? String(formData.get("startDate") || "") : "", defaults.startDate);
  const endDate = normalizeDate(formData ? String(formData.get("endDate") || "") : "", defaults.endDate);
  return startDate <= endDate ? { startDate, endDate } : { startDate: endDate, endDate: startDate };
}

async function getGoogleAccessToken() {
  const status = googleSearchConsoleStatus();
  const email = envValue("GOOGLE_SERVICE_ACCOUNT_EMAIL") || envValue("GOOGLE_CLIENT_EMAIL");
  const key = privateKey();
  if (!status.configured) throw new Error("Google Search Console credentials are not configured.");
  const iat = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(JSON.stringify({ iss: email, scope: GSC_SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 }));
  const unsigned = `${header}.${claim}`;
  const signature = crypto.createSign("RSA-SHA256").update(unsigned).sign(key);
  const assertion = `${unsigned}.${base64Url(signature)}`;
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    cache: "no-store",
    signal: AbortSignal.timeout(7_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) throw new Error(String(payload.error_description || payload.error || `Google token request failed: ${response.status}`));
  return String(payload.access_token);
}

async function querySearchAnalytics(accessToken: string, dimensions: string[], startDate: string, endDate: string) {
  const { siteUrl } = googleSearchConsoleStatus();
  const rowLimit = Math.max(1, Math.min(25000, Number(process.env.GOOGLE_SEARCH_CONSOLE_ROW_LIMIT || 25000)));
  const response = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ startDate, endDate, dimensions, rowLimit, type: "web", dataState: "final" }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const payload = (await response.json().catch(() => ({}))) as SearchAnalyticsResponse & { error?: { message?: string } };
  if (!response.ok) throw new Error(payload.error?.message || `Google Search Console request failed: ${response.status}`);
  return (payload.rows || []).map((row) => ({ keys: row.keys || [], clicks: Number(row.clicks || 0), impressions: Number(row.impressions || 0), ctr: Number(row.ctr || 0), position: Number(row.position || 0) }));
}

function totalsFrom(rows: GoogleSearchRow[]) {
  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  const positionWeight = rows.reduce((sum, row) => sum + row.position * row.impressions, 0);
  return {
    clicks,
    impressions,
    ctr: impressions ? clicks / impressions : 0,
    position: impressions ? positionWeight / impressions : 0,
  };
}

function emptySnapshot(error = ""): GoogleSearchSnapshot {
  const status = googleSearchConsoleStatus();
  const range = defaultDateWindow();
  return {
    configured: status.configured,
    siteUrl: status.siteUrl,
    syncedAt: "",
    startDate: range.startDate,
    endDate: range.endDate,
    totals: { clicks: 0, impressions: 0, ctr: 0, position: 0 },
    queryPages: [],
    queries: [],
    pages: [],
    countries: [],
    devices: [],
    dates: [],
    error,
  };
}

export async function readGoogleSearchSnapshot() {
  const stored = await readStoreObject<GoogleSearchSnapshot>(GSC_STORE_FILE);
  if (!stored) return emptySnapshot();
  const status = googleSearchConsoleStatus();
  return { ...stored, configured: status.configured, siteUrl: status.siteUrl };
}

export async function syncGoogleSearchConsole(formData?: FormData) {
  const status = googleSearchConsoleStatus();
  if (!status.configured) {
    throw new Error("Google Search Console 环境变量未配置完整。");
  }
  const { startDate, endDate } = googleSearchDateRange(formData);
  const accessToken = await getGoogleAccessToken();
  const [queryPages, queries, pages, countries, devices, dates] = await Promise.all([
    querySearchAnalytics(accessToken, ["query", "page"], startDate, endDate),
    querySearchAnalytics(accessToken, ["query"], startDate, endDate),
    querySearchAnalytics(accessToken, ["page"], startDate, endDate),
    querySearchAnalytics(accessToken, ["country"], startDate, endDate),
    querySearchAnalytics(accessToken, ["device"], startDate, endDate),
    querySearchAnalytics(accessToken, ["date"], startDate, endDate),
  ]);
  const snapshot: GoogleSearchSnapshot = {
    configured: true,
    siteUrl: status.siteUrl,
    syncedAt: new Date().toISOString(),
    startDate,
    endDate,
    totals: totalsFrom(dates.length ? dates : queries),
    queryPages,
    queries,
    pages,
    countries,
    devices,
    dates,
    error: "",
  };
  await writeStoreObject(GSC_STORE_FILE, snapshot);
  return snapshot;
}

type GoogleSearchSyncLog = {
  at: string;
  ok: boolean;
  action: "synced" | "skipped" | "failed";
  reason: string;
  startDate?: string;
  endDate?: string;
  rowCount?: number;
  source?: "scheduled" | "manual";
};

type GoogleSitemapSubmission = {
  version: string;
  submittedAt: string;
  results: Array<{ sitemap: string; ok: boolean; status: number; error?: string; fingerprint?: string; submittedAt?: string }>;
};

export function readGoogleSearchActivity() {
  return Promise.all([readStoreLines<GoogleSearchSyncLog>(GSC_SYNC_LOG_FILE, 15), readStoreObject<GoogleSitemapSubmission>(GSC_SITEMAP_STORE_FILE)]);
}

function sitemapUrls() {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || "https://cheerdmotors.com").replace(/\/$/, "");
  return [`${site}/sitemap.xml`, `${site}/sitemap-news.xml`, `${site}/sitemap-blog.xml`];
}

async function submitGoogleSitemap(accessToken: string, sitemap: string) {
  const { siteUrl } = googleSearchConsoleStatus();
  const response = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(sitemap)}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(7_000),
  });
  if (response.ok) return { sitemap, ok: true, status: response.status };
  return { sitemap, ok: false, status: response.status, error: `Google HTTP ${response.status}` };
}

export async function ensureGoogleSitemapsSubmitted() {
  const [stored, main, news, blog] = await Promise.all([readStoreObject<GoogleSitemapSubmission>(GSC_SITEMAP_STORE_FILE, true), storefrontSitemap(), editorialSitemap("news"), editorialSitemap("blog")]);
  const maps = sitemapUrls().map((sitemap, i) => {
    const entries = [main, news, blog][i];
    if (!entries.length) throw new Error("An empty sitemap was not submitted.");
    const fingerprint = crypto.createHash("sha256").update(JSON.stringify([...entries].sort((a, b) => a.url.localeCompare(b.url)))).digest("hex");
    const previous = stored?.results.find((result) => result.sitemap === sitemap && result.ok && result.fingerprint === fingerprint);
    return { sitemap, fingerprint, previous };
  });
  if (stored && maps.every((map) => map.previous)) return { ...stored, skipped: true };
  const accessToken = await getGoogleAccessToken();
  const submittedAt = new Date().toISOString();
  const results = await Promise.all(maps.map(async ({ sitemap, fingerprint, previous }) => {
    if (previous) return previous;
    try { return { ...(await submitGoogleSitemap(accessToken, sitemap)), submittedAt, fingerprint }; }
    catch { return { sitemap, ok: false, status: 0, error: "Google sitemap request timed out or could not connect.", submittedAt, fingerprint }; }
  }));
  const submission: GoogleSitemapSubmission = { version: "content-fingerprints-v1", submittedAt, results };
  await writeStoreObject(GSC_SITEMAP_STORE_FILE, submission);
  return { ...submission, skipped: false };
}

export async function runScheduledGoogleSearchSync() {
  const at = new Date().toISOString();
  const logs = await readStoreLines<GoogleSearchSyncLog>(GSC_SYNC_LOG_FILE, 35);
  const previous = logs.filter((entry) => entry.ok && entry.action === "synced" && entry.source !== "manual").sort((a, b) => b.at.localeCompare(a.at))[0];
  if (previous && Date.parse(at) - Date.parse(previous.at) < GOOGLE_SYNC_MINIMUM_INTERVAL_MS) {
    const result = { ok: true, action: "skipped" as const, at, reason: "Last successful Google Search Console sync is less than one week old." };
    await appendStoreLine(GSC_SYNC_LOG_FILE, result);
    return result;
  }
  if (!await allowStoreRequest("google-search-cron", 1, 15 * 60)) {
    return { ok: true, action: "skipped" as const, at, reason: "A recent scheduled run holds the lock." };
  }
  const [ranking, sitemap] = await Promise.allSettled([syncGoogleSearchConsole(), ensureGoogleSitemapsSubmitted()]);
  const snapshot = ranking.status === "fulfilled" ? ranking.value : null;
  const submission = sitemap.status === "fulfilled" ? sitemap.value : null;
  const sitemapOk = Boolean(submission?.results.every((result) => result.ok));
  const ok = Boolean(snapshot && sitemapOk);
  const reason = [snapshot ? "Search Console data synchronized" : "Search Console data sync failed", submission?.skipped ? "XML sitemaps unchanged" : sitemapOk ? "XML sitemaps submitted" : "XML sitemap submission failed"].join("; ");
  const result: GoogleSearchSyncLog = { ok, action: ok ? "synced" : "failed", at, reason, source: "scheduled", startDate: snapshot?.startDate, endDate: snapshot?.endDate, rowCount: snapshot?.queryPages.length };
  if (!ok) console.error("google_search_scheduled_sync_failed", { ranking: ranking.status, sitemap: sitemap.status, sitemapStatuses: submission?.results.map((item) => item.status) });
  await appendStoreLine(GSC_SYNC_LOG_FILE, result);
  return result;
}
