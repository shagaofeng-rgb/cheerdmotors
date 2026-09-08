"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

const quickRanges = [
  { value: "day", label: "今天" },
  { value: "week", label: "本周" },
  { value: "month", label: "本月" },
  { value: "last_30_days", label: "近 30 天" },
];

export default function AdminTimeFilter({ action, range, start, end, label, summary }: { action: string; range: string; start: string; end: string; label: string; summary: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const searchParams = useSearchParams();
  const [selectedRange, setSelectedRange] = useState(range);
  const [isSubmitting, setIsSubmitting] = useState(false);
  function applyQuickRange(value: string) {
    setSelectedRange(value);
    setIsSubmitting(true);
    const next = new URLSearchParams(searchParams.toString());
    next.set("range", value);
    next.delete("start");
    next.delete("end");
    next.delete("page");
    window.location.assign(`${action}?${next.toString()}`);
  }
  const preserved = [...searchParams.entries()].filter(([key]) => !["range", "start", "end", "page"].includes(key));
  return (
    <form ref={formRef} className="admin-time-filter" action={action} method="get" aria-label={`${label}时间筛选`}>
      {preserved.map(([key, value]) => <input key={`${key}-${value}`} type="hidden" name={key} value={value} />)}
      <div>
        <span>{label}</span>
        <small>{summary}</small>
      </div>
      <div className="admin-time-presets" role="group" aria-label="快捷时间范围">
        {quickRanges.map((item) => (
          <button className={selectedRange === item.value ? "active" : ""} key={item.value} type="button" onClick={() => applyQuickRange(item.value)}>
            {item.label}
          </button>
        ))}
      </div>
      <label>
        <span>周期</span>
        <select
          name="range"
          value={selectedRange}
          onChange={(event) => {
            setSelectedRange(event.target.value);
            if (event.target.value !== "custom") window.setTimeout(() => formRef.current?.requestSubmit(), 0);
          }}
        >
          <option value="day">今天</option>
          <option value="all">全部历史</option>
          <option value="yesterday">昨天</option>
          <option value="week">本周</option>
          <option value="last_week">上周</option>
          <option value="month">本月</option>
          <option value="last_month">上月</option>
          <option value="last_7_days">最近 7 天</option>
          <option value="last_30_days">最近 30 天</option>
          <option value="year">今年</option>
          <option value="custom">自定义</option>
        </select>
      </label>
      <label>
        <span>开始</span>
        <input type="date" name="start" defaultValue={start} onChange={() => setSelectedRange("custom")} />
      </label>
      <label>
        <span>结束</span>
        <input type="date" name="end" defaultValue={end} onChange={() => setSelectedRange("custom")} />
      </label>
      <button type="submit" onClick={() => setIsSubmitting(true)}>
        {isSubmitting ? "查询中" : "应用"}
      </button>
    </form>
  );
}
