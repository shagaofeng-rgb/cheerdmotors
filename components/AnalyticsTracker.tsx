"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function getVisitorId() {
  const key = "cheerdmotors_visitor_id";
  const existing = window.localStorage.getItem(key);
  if (existing) return existing;
  const created = `v_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  window.localStorage.setItem(key, created);
  return created;
}

function getSessionId() {
  const key = "cheerdmotors_session_id";
  const existing = window.sessionStorage.getItem(key);
  if (existing) return existing;
  const created = `s_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  window.sessionStorage.setItem(key, created);
  return created;
}

function sessionLandingPage() {
  const key = "cheerdmotors_session_landing_page";
  const existing = window.sessionStorage.getItem(key);
  if (existing) return existing;
  const created = `${window.location.pathname}${window.location.search}`;
  window.sessionStorage.setItem(key, created);
  return created;
}

function deviceType() {
  const width = window.innerWidth;
  if (width < 720) return "Mobile";
  if (width < 1024) return "Tablet";
  return "Desktop";
}

export default function AnalyticsTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (pathname.startsWith("/admin") || searchParams.has("cmd_sco") || (pathname === "/checkout" && searchParams.has("orderId"))) return;
    const page = `${pathname}${searchParams.size ? `?${searchParams.toString()}` : ""}`;
    function track(type: string, payload: Record<string, unknown> = {}) {
      try { void fetch("/api/analytics/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        visitorId: getVisitorId(),
        sessionId: getSessionId(),
        page,
        pageTitle: document.title,
        referrer: document.referrer,
        device: deviceType(),
        browser: navigator.userAgent,
        os: navigator.platform,
        landingPage: sessionLandingPage(),
        environment: window.location.hostname,
        payload,
      }),
      keepalive: true,
      }).catch(() => undefined); }
      catch { /* Analytics must not interrupt browsing when storage is blocked. */ }
    }
    track("page_view");
    const added = (event: Event) => {
      if (event instanceof CustomEvent && event.detail) track("add_to_cart", { quantity: event.detail.quantity });
    };
    window.addEventListener("cheerdmoto:add_to_cart", added);
    return () => window.removeEventListener("cheerdmoto:add_to_cart", added);
  }, [pathname, searchParams]);

  return null;
}
