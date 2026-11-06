import { saveNewsletterSubscriber } from "@/lib/notifications";
import { customerRequestFailure, field, limitCustomerRequest, readCustomerRequest } from "@/lib/customerRequests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const isForm = request.headers.get("content-type")?.includes("application/x-www-form-urlencoded");
  try {
    const payload = await readCustomerRequest(request);
    await limitCustomerRequest(request, "newsletter", 12);
    const result = await saveNewsletterSubscriber(field(payload.email, 180), field(payload.source, 120) || "footer");
    if (isForm) return Response.redirect(new URL(result.ok ? "/?newsletter=1" : "/?newsletter=error", request.url), 303);
    return Response.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    const response = customerRequestFailure(error, "newsletter");
    if (isForm) return Response.redirect(new URL("/?newsletter=error", request.url), 303);
    return response;
  }
}
