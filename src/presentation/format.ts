/**
 * 数字的写法：价格、百分比、日期、时间、金额。
 *
 * 只负责「怎么显示」，不决定颜色——颜色在 `palette.ts`。
 */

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

/** `2026-11-27` → `11-27` */
export function fmtDay(date: string | null | undefined): string {
  if (!date) return "—";
  return date.length >= 10 ? date.slice(5) : date;
}

/** `HH:mm:ss` */
export function fmtClock(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** `-3.53 亿`：入参是万元。 */
export function fmtYi(wan: number | null | undefined): string {
  if (wan === null || wan === undefined || !Number.isFinite(wan)) return "—";
  const yi = wan / 10000;
  const sign = yi > 0 ? "+" : "";
  return `${sign}${yi.toFixed(2)} 亿`;
}
