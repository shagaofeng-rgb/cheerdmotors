import { requireAdminApiSession } from "@/lib/adminAuth";
import { readStoreOrders } from "@/lib/commerceStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { response } = await requireAdminApiSession();
  if (response) return response;
  const orders = (await readStoreOrders()).slice().reverse().map(({ receiptToken: _receiptToken, idempotencyKey: _idempotencyKey, requestDigest: _requestDigest, ...order }) => order);
  return Response.json({ orders }, { headers: { "Cache-Control": "no-store" } });
}
