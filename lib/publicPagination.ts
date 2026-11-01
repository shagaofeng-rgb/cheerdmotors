import { notFound } from "next/navigation";

export function publicPageNumber(value: string | string[] | undefined) {
  if (value === undefined) return 1;
  const raw = Array.isArray(value) ? value[0] : value;
  if (!/^[1-9]\d*$/.test(raw || "")) notFound();
  const page = Number(raw);
  if (!Number.isSafeInteger(page)) notFound();
  return page;
}
