import { requireAdminApiSession } from "@/lib/adminAuth";
import { readAdminStore, writeAdminStore } from "@/lib/backendStore";
import { CUSTOMER_NOTIFICATION_EMAIL } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function text(formData: FormData, key: string, limit = 600) {
  return String(formData.get(key) || "").trim().slice(0, limit);
}

export async function GET() {
  const { response } = await requireAdminApiSession();
  if (response) return response;
  const store = await readAdminStore();
  return Response.json({ settings: store.settings });
}

export async function POST(request: Request) {
  const { response } = await requireAdminApiSession();
  if (response) return response;
  const formData = await request.formData();
  const companyName = text(formData, "companyName", 160);
  if (!companyName) return Response.redirect(new URL("/admin/settings?error=invalid", request.url), 303);
  try {
    await writeAdminStore((store) => ({ ...store, settings: { ...store.settings, companyName, contactEmail: CUSTOMER_NOTIFICATION_EMAIL, adminNotificationEmail: CUSTOMER_NOTIFICATION_EMAIL, whatsapp: text(formData, "whatsapp", 80), address: text(formData, "address", 600), updatedAt: new Date().toISOString() } }));
    return Response.redirect(new URL("/admin/settings?saved=1", request.url), 303);
  } catch {
    console.error("admin_settings_write_unavailable");
    return Response.redirect(new URL("/admin/settings?error=save", request.url), 303);
  }
}
