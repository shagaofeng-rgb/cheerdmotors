import { requireAdminApiSession } from "@/lib/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireAdminApiSession();
  if (auth.response) return auth.response;
  return Response.json({ message: "未连接退款通道，未执行退款。" }, { status: 409 });
}
