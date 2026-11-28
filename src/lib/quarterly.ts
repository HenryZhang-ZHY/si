import { sma } from "./ma";
import type { Bar } from "./divergence";

/** One quarter of a symbol, folded from its months. */
export interface QuarterBar {
  /** `2026Q4` */
  label: string;
  year: number;
  quarter: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

/** Which quarter a `YYYY-MM-DD` date falls in. */
export function quarterOf(date: string): { year: number; quarter: number; label: string } | null {
  const match = /^(\d{4})-(\d{2})/.exec(date);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || month < 1 || month > 12) return null;
  const quarter = Math.floor((month - 1) / 3) + 1;
  return { year, quarter, label: `${year}Q${quarter}` };
}

/**
 * Folds bars of any period into quarters: a quarter opens with its first bar,
 * closes with its last, and spans their highs and lows. The current quarter is
 * the running one — its close is the latest bar's close.
 */
export function toQuarterly(bars: readonly Bar[]): QuarterBar[] {
  const quarters: QuarterBar[] = [];
  let current: QuarterBar | null = null;
  for (const bar of bars) {
    const quarter = quarterOf(bar.date);
    if (quarter === null) continue;
    if (current === null || current.label !== quarter.label) {
      current = {
        label: quarter.label,
        year: quarter.year,
        quarter: quarter.quarter,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
      };
      quarters.push(current);
      continue;
    }
    current.high = Math.max(current.high, bar.high);
    current.low = Math.min(current.low, bar.low);
    current.close = bar.close;
  }
  return quarters;
}

export interface QuarterlyAnalysis {
  quarters: readonly QuarterBar[];
  /** The MA of the quarter closes, aligned with `quarters`. */
  line: (number | null)[];
  /** The MA on the latest quarter. */
  ma: number | null;
  /** The latest quarter's close: the current price while it runs. */
  close: number | null;
  /** `(close - ma) / ma * 100`: positive above the MA, negative below it. */
  deviation: number | null;
  /** The label of the latest quarter. */
  lastQuarter: string | null;
  /** How many quarters the bars cover. */
  count: number;
}

/**
 * The quarterly MA of a symbol: its latest value, and how far the latest close
 * sits from it, in percent of the MA.
 */
export function analyseQuarterly(bars: readonly Bar[], period = 10): QuarterlyAnalysis {
  return analyseQuarters(toQuarterly(bars), period);
}

/** The same, over quarters that were folded (and fetched) already. */
export function analyseQuarters(quarters: readonly QuarterBar[], period = 10): QuarterlyAnalysis {
  const line = sma(
    quarters.map((quarter) => quarter.close),
    period,
  );
  const last = quarters.length - 1;
  const ma = last >= 0 ? line[last] : null;
  const close = last >= 0 ? quarters[last].close : null;
  return {
    quarters,
    line,
    ma,
    close,
    deviation: ma !== null && ma !== 0 && close !== null ? ((close - ma) / ma) * 100 : null,
    lastQuarter: last >= 0 ? quarters[last].label : null,
    count: quarters.length,
  };
}
