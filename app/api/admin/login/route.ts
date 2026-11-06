import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME, adminCookieOptions, createAdminSession, verifyAdminCredentials } from "@/lib/adminAuth";
import { CustomerRequestError, field, limitCustomerRequest, readCustomerRequest } from "@/lib/customerRequests";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const payload = await readCustomerRequest(request);
    await limitCustomerRequest(request, "admin-login", 10);
    const email = field(payload.email, 240).toLowerCase();
    const password = typeof payload.password === "string" && payload.password.length <= 512 ? payload.password : "";
    if (!verifyAdminCredentials(email, password)) return Response.redirect(new URL("/admin/login?error=1", request.url), 303);
    const cookieStore = await cookies();
    cookieStore.set(ADMIN_COOKIE_NAME, createAdminSession(email), adminCookieOptions());
    return Response.redirect(new URL("/admin", request.url), 303);
  } catch (error) {
    if (error instanceof CustomerRequestError && error.status === 429) return Response.redirect(new URL("/admin/login?error=rate", request.url), 303);
    return Response.redirect(new URL("/admin/login?error=1", request.url), 303);
  }
}
