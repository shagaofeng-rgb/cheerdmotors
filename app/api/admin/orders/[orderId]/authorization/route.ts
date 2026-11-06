import { requireAdminApiSession } from "@/lib/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireAdminApiSession();
  if (auth.response) return auth.response;
  return Response.json({ message: "未连接支付预授权通道，未执行支付操作。" }, { status: 409 });
}
