"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type RealtimePayload = {
  generatedAt: string;
  version: string;
  changed: boolean;
  state?: { orders: number; events: number; excludedEvents: number; leads: number; latestOrder: string; latestEvent: string; latestLead: string };
  store?: { configured: boolean; provider: string };
};

function timeLabel(value: string) {
  if (!value) return "暂无同步";
  return new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

export default function AdminRealtimeSync() {
  const router = useRouter();
  const firstVersion = useRef("");
  const [payload, setPayload] = useState<RealtimePayload | null>(null);
  const [status, setStatus] = useState<"syncing" | "online" | "updated" | "offline">("syncing");

  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;
    let failures = 0;
    const controller = new AbortController();
    async function sync() {
      try {
        if (document.visibilityState === "hidden") return;
        const response = await fetch(`/api/admin/realtime?version=${encodeURIComponent(firstVersion.current)}`, { cache: "no-store", credentials: "include", signal: controller.signal });
        if (!response.ok) throw new Error("sync failed");
        const next = (await response.json()) as RealtimePayload;
        if (cancelled) return;
        failures = 0;
        setPayload((previous) => ({ ...next, state: next.state || previous?.state }));
        if (!firstVersion.current) {
          firstVersion.current = next.version;
          setStatus("online");
        } else if (firstVersion.current !== next.version) {
          firstVersion.current = next.version;
          setStatus("updated");
          router.refresh();
          window.setTimeout(() => !cancelled && setStatus("online"), 1600);
        } else {
          setStatus("online");
        }
      } catch {
        failures += 1;
        if (!cancelled) setStatus("offline");
      } finally {
        if (!cancelled) timer = window.setTimeout(sync, Math.min(90_000, 15_000 * 2 ** failures));
      }
    }
    sync();
    return () => {
      cancelled = true;
      controller.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, [router]);

  const storageReady = Boolean(payload?.store?.configured);
  const latestData = [payload?.state?.latestOrder, payload?.state?.latestEvent, payload?.state?.latestLead].filter(Boolean).sort().at(-1);

  return (
    <div className={`admin-realtime-sync ${status}`} aria-live="polite">
      <span className="admin-sync-dot" />
      <div>
        <strong>{status === "updated" ? "数据已同步" : status === "offline" ? "同步中断" : status === "syncing" ? "正在同步" : "实时同步中"}</strong>
        <small>
          订单 {payload?.state?.orders ?? "—"} · 线索 {payload?.state?.leads ?? "—"} · 真实事件 {payload?.state?.events ?? "—"} · 已隔离 {payload?.state?.excludedEvents ?? "—"} ·{" "}
          <span className={`admin-sync-storage ${storageReady ? "stable" : "temporary"}`}>{!payload ? "待检查" : storageReady ? "稳定存储" : "本地存储"}</span> · 检查 {timeLabel(payload?.generatedAt || "")} · 最新数据 {timeLabel(latestData || "")}
        </small>
      </div>
    </div>
  );
}
