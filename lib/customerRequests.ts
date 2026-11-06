import { createHash } from "node:crypto";
import { allowStoreRequest, requireCustomerStorage } from "@/lib/durableStore";
import { hashIp } from "@/lib/trafficAnalytics";

export class CustomerRequestError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function field(value: unknown, max = 240) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function requestKey(value: unknown) {
  const key = field(value, 121);
  if (!/^[a-zA-Z0-9_-]{16,120}$/.test(key)) throw new CustomerRequestError("Refresh this page and try again.");
  return key;
}

export function requestDigest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export async function readCustomerRequest(request: Request): Promise<Record<string, unknown>> {
  const limit = 24_000;
  const origin = request.headers.get("origin");
  if (origin) {
    const url = new URL(request.url);
    const expectedHost = request.headers.get("host") || url.host;
    const expectedProtocol = process.env.VERCEL === "1" ? "https:" : url.protocol;
    const expectedOrigin = `${expectedProtocol}//${expectedHost}`;
    if (origin !== expectedOrigin) throw new CustomerRequestError("Invalid request origin.", 403);
  }
  if (Number(request.headers.get("content-length")) > limit) throw new CustomerRequestError("Submission is too large.", 413);
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json" && type !== "application/x-www-form-urlencoded") throw new CustomerRequestError("Unsupported submission format.", 415);
  const reader = request.body?.getReader();
  if (!reader) throw new CustomerRequestError("Submission is empty.");
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel();
      throw new CustomerRequestError("Submission is too large.", 413);
    }
    body += decoder.decode(value, { stream: true });
  }
  body += decoder.decode();
  if (type === "application/x-www-form-urlencoded") return Object.fromEntries(new URLSearchParams(body));
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Invalid JSON gets the same public validation error as an invalid payload shape.
  }
  throw new CustomerRequestError("Invalid submission.");
}

export async function limitCustomerRequest(request: Request, kind: string, limit: number) {
  requireCustomerStorage();
  const ip = (request.headers.get("x-vercel-forwarded-for") || request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "").split(",")[0].trim();
  if (!await allowStoreRequest(`${kind}-${hashIp(ip) || "unknown"}`, limit, 600)) {
    throw new CustomerRequestError("Too many attempts. Please wait and try again.", 429);
  }
}

export function customerRequestFailure(error: unknown, kind: string) {
  if (error instanceof CustomerRequestError) {
    return Response.json({ ok: false, message: error.message }, { status: error.status, headers: error.status === 429 ? { "Retry-After": "600" } : undefined });
  }
  console.error(`${kind}_submission_unavailable`);
  return Response.json({ ok: false, message: "We could not save your request. Please try again." }, { status: 503 });
}
