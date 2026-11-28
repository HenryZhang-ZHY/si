/** `7.86` */
export function fmtPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toFixed(2);
}

/** `+1.23%` / `-0.45%` */
export function fmtPercent(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

/** `2026-11-27` -> `11-27` */
export function fmtDay(date: string | null | undefined): string {
  if (!date) return "—";
  return date.length >= 10 ? date.slice(5) : date;
}

/** `HH:mm:ss` of a local clock time. */
export function fmtClock(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Up is red on the A-share market, down is green. */
export function changeColor(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return "#5c6672";
  return value > 0 ? "#e5484d" : "#2f9e77";
}

/** `-3.53 亿` from an amount in 万元. */
export function fmtYi(wan: number | null | undefined): string {
  if (wan === null || wan === undefined || !Number.isFinite(wan)) return "—";
  const yi = wan / 10000;
  const sign = yi > 0 ? "+" : "";
  return `${sign}${yi.toFixed(2)} 亿`;
}
