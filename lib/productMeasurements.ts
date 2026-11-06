const conversions: Record<string, { factor: number; unit: string; precision: number }> = {
  mph: { factor: 1.609344, unit: "km/h", precision: 0 },
  mi: { factor: 1.609344, unit: "km", precision: 0 },
  lb: { factor: 0.45359237, unit: "kg", precision: 1 },
};

export function dualUnit(value: string) {
  const match = /^([\d,.]+)\s+(mph|mi|lb)$/i.exec(value.trim());
  if (!match) return value;
  const amount = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(amount)) return value;
  const { factor, unit, precision } = conversions[match[2].toLowerCase()];
  const result = new Intl.NumberFormat("en-US", { maximumFractionDigits: precision }).format(amount * factor);
  return `${value} (${result} ${unit})`;
}
