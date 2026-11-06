export type AdminTimeRange = "all" | "day" | "yesterday" | "week" | "last_week" | "month" | "last_month" | "last_7_days" | "last_30_days" | "year" | "custom";

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const rangeLabels: Record<AdminTimeRange, string> = {
  all: "全部历史",
  day: "今天",
  yesterday: "昨天",
  week: "本周",
  last_week: "上周",
  month: "本月",
  last_month: "上月",
  last_7_days: "最近 7 天",
  last_30_days: "最近 30 天",
  year: "今年",
  custom: "自定义",
};

function shanghaiNow() {
  return new Date(Date.now() + SHANGHAI_OFFSET_MS);
}

function toUtcFromShanghai(year: number, month: number, day: number, hour = 0, minute = 0, second = 0, ms = 0) {
  return new Date(Date.UTC(year, month, day, hour, minute, second, ms) - SHANGHAI_OFFSET_MS);
}

function dateInputValue(date: Date) {
  return new Date(date.getTime() + SHANGHAI_OFFSET_MS).toISOString().slice(0, 10);
}

function parseDateParts(value: string | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!match) return null;
  const parts = { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) };
  const date = new Date(Date.UTC(parts.year, parts.month, parts.day));
  return date.getUTCFullYear() === parts.year && date.getUTCMonth() === parts.month && date.getUTCDate() === parts.day ? parts : null;
}

function startOfShanghaiDate(value: string | undefined, fallback: Date) {
  const parts = parseDateParts(value);
  return parts ? toUtcFromShanghai(parts.year, parts.month, parts.day) : fallback;
}

function endOfShanghaiDate(value: string | undefined, fallback: Date) {
  const parts = parseDateParts(value);
  return parts ? toUtcFromShanghai(parts.year, parts.month, parts.day, 23, 59, 59, 999) : fallback;
}

export function parseAdminTimeFilter(searchParams: Record<string, string | string[] | undefined>, defaultRange: AdminTimeRange = "month") {
  const now = shanghaiNow();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  const dayOfWeek = now.getUTCDay() || 7;
  const rangeParam = Array.isArray(searchParams.range) ? searchParams.range[0] : searchParams.range;
  const range = (["all", "day", "yesterday", "week", "last_week", "month", "last_month", "last_7_days", "last_30_days", "year", "custom"].includes(rangeParam || "") ? rangeParam : defaultRange) as AdminTimeRange;
  let from = toUtcFromShanghai(year, month, day);
  let to = toUtcFromShanghai(year, month, day, 23, 59, 59, 999);
  if (range === "all") from = new Date(0);
  if (range === "week") from = toUtcFromShanghai(year, month, day - dayOfWeek + 1);
  if (range === "yesterday") {
    from = toUtcFromShanghai(year, month, day - 1);
    to = toUtcFromShanghai(year, month, day - 1, 23, 59, 59, 999);
  }
  if (range === "last_week") {
    from = toUtcFromShanghai(year, month, day - dayOfWeek - 6);
    to = toUtcFromShanghai(year, month, day - dayOfWeek, 23, 59, 59, 999);
  }
  if (range === "month") from = toUtcFromShanghai(year, month, 1);
  if (range === "last_month") {
    from = toUtcFromShanghai(year, month - 1, 1);
    to = toUtcFromShanghai(year, month, 0, 23, 59, 59, 999);
  }
  if (range === "last_7_days") from = toUtcFromShanghai(year, month, day - 6);
  if (range === "last_30_days") from = toUtcFromShanghai(year, month, day - 29);
  if (range === "year") from = toUtcFromShanghai(year, 0, 1);
  if (range === "custom") {
    const startParam = Array.isArray(searchParams.start) ? searchParams.start[0] : searchParams.start;
    const endParam = Array.isArray(searchParams.end) ? searchParams.end[0] : searchParams.end;
    const start = startOfShanghaiDate(startParam, from);
    const end = endOfShanghaiDate(endParam, to);
    if (start > end) {
      from = toUtcFromShanghai(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() + 1);
      to = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
    } else {
      from = start;
      to = end;
    }
  }
  const start = range === "all" ? "" : dateInputValue(from);
  const end = range === "all" ? "" : dateInputValue(to);
  const summary = range === "all" ? "全部历史数据 | 北京时间" : `${rangeLabels[range]} | ${start} 至 ${end} | 北京时间`;
  return { range, start, end, from, to, timezone: "Asia/Shanghai", summary };
}

export function isInsideAdminTimeRange(timestamp: string, filter: Pick<ReturnType<typeof parseAdminTimeFilter>, "from" | "to">) {
  const time = new Date(timestamp).getTime();
  return !Number.isNaN(time) && time >= filter.from.getTime() && time <= filter.to.getTime();
}
