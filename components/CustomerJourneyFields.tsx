"use client";

import { useEffect, useState } from "react";

type JourneyFields = {
  visitorId: string;
  sessionId: string;
  referrer: string;
  device: string;
  browser: string;
  os: string;
};

function storedId(storage: Storage, key: string, prefix: string) {
  const existing = storage.getItem(key);
  if (existing) return existing;
  const value = `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  storage.setItem(key, value);
  return value;
}

export default function CustomerJourneyFields() {
  const [fields, setFields] = useState<JourneyFields | null>(null);

  useEffect(() => {
    setFields({
      visitorId: storedId(window.localStorage, "cheerdmotors_visitor_id", "v"),
      sessionId: storedId(window.sessionStorage, "cheerdmotors_session_id", "s"),
      referrer: document.referrer,
      device: window.innerWidth < 720 ? "Mobile" : window.innerWidth < 1024 ? "Tablet" : "Desktop",
      browser: navigator.userAgent,
      os: navigator.platform,
    });
  }, []);

  if (!fields) return null;
  return <>{Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}</>;
}
