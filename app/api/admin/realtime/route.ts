import crypto from "node:crypto";
import { requireAdminApiSession } from "@/lib/adminAuth";
import { getAdminDashboardData } from "@/lib/backendStore";
import { durableStoreStatus, readStoreRevision } from "@/lib/durableStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hash(value: unknown) {
  return crypto.createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex").slice(0, 16);
}

export async function GET(request: Request) {
  const { response } = await requireAdminApiSession();
  if (response) return response;
  const versions = await readStoreRevision(["orders.jsonl", "analytics-events.jsonl", "inquiries.jsonl", "notification-log.jsonl"], ["orders.jsonl", "admin-store.json"]);
  const version = hash(versions);
  const headers = { "Cache-Control": "no-store" };
  const base = { ok: true, generatedAt: new Date().toISOString(), version, store: durableStoreStatus() };
  if (new URL(request.url).searchParams.get("version") === version) return Response.json({ ...base, changed: false }, { headers });
  const backend = await getAdminDashboardData();
  return Response.json({ ...base, changed: true, state: backend.syncState, metrics: backend.metrics }, { headers });
}
