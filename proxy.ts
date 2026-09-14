import { NextRequest, NextResponse } from "next/server";

const CANONICAL_HOST = "cheerdmotors.com";

export function proxy(request: NextRequest) {
  // Webhook clients may use either configured hostname. Keep root POSTs internal
  // so a canonical-host redirect cannot turn a publication request into a 308.
  if (request.method === "POST" && request.nextUrl.pathname === "/") {
    return NextResponse.rewrite(new URL("/api/webhook/send_article", request.url));
  }

  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase();
  if (host === `www.${CANONICAL_HOST}`) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.host = CANONICAL_HOST;
    url.port = "";
    return NextResponse.redirect(url, 308);
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/:path*",
};
