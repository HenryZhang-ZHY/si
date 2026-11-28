import type { Bar, MaAnalysis } from "./divergence";

/** One colour per configured MA, in order. */
export const MA_COLORS = ["#c2410c", "#2563eb", "#7c3aed", "#0891b2", "#be185d", "#4d7c0f"];

/** The colours the common periods keep, so adding one never recolours another. */
const KNOWN_COLORS: Record<number, string> = {
  5: "#c2410c",
  10: "#da5b12",
  20: "#2563eb",
  30: "#7c3aed",
  50: "#0891b2",
  60: "#0f766e",
  120: "#be185d",
  200: "#4d7c0f",
  250: "#9333ea",
};

/** The colour of a MA line: stable for a period, whatever else is configured. */
export function maColor(period: number, index: number): string {
  return KNOWN_COLORS[period] ?? MA_COLORS[period % MA_COLORS.length] ?? MA_COLORS[index % MA_COLORS.length];
}

/** A MA line over the shown window, aligned with `ChartModel.bars`. */
export interface ChartSeries {
  ma: number;
  color: string;
  values: (number | null)[];
}

/**
 * A level to draw as a dashed line: the intraday low of the day the price first
 * closed under the MA, from that day to the day it gets broken (or the end of
 * the window while the setup is still waiting).
 */
export interface ChartArm {
  ma: number;
  color: string;
  /** The level, the arm day's low. */
  low: number;
  /** Index of the arm day in the window. */
  from: number;
  /** Index of the bar that confirmed it, or the last bar while it waits. */
  to: number;
  confirmed: boolean;
}

/** A point drawn on the chart: an arm day's level, or a confirmed trigger. */
export interface ChartMarker {
  index: number;
  price: number;
  ma: number;
  color: string;
  kind: "arm" | "trigger";
}

export interface ChartModel {
  /** The bars shown, oldest first. */
  bars: Bar[];
  /** Index of `bars[0]` in the whole series. */
  start: number;
  /** The close before the window, so the first bar's change can be measured. */
  firstPrevClose: number | null;
  series: ChartSeries[];
  arms: ChartArm[];
  markers: ChartMarker[];
  /** The price range the chart draws, padded. */
  min: number;
  max: number;
}

/**
 * What the chart draws: the last `count` bars, the MA lines over them, and the
 * levels and points of every divergence event inside that window.
 */
export function buildChartModel(
  bars: readonly Bar[],
  analyses: readonly MaAnalysis[],
  count: number,
): ChartModel {
  const total = bars.length;
  const shown = Math.max(2, Math.min(Math.round(count), Math.max(total, 2)));
  const start = Math.max(0, total - shown);
  const window = bars.slice(start);

  const series: ChartSeries[] = analyses.map((analysis, index) => ({
    ma: analysis.ma,
    color: maColor(analysis.ma, index),
    values: analysis.line.slice(start),
  }));

  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const bar of window) {
    low = Math.min(low, bar.low);
    high = Math.max(high, bar.high);
  }
  for (const line of series) {
    for (const value of line.values) {
      if (value === null) continue;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    low = 0;
    high = 1;
  }
  const padding = (high - low) * 0.04 || Math.max(high * 0.01, 0.01);

  const indexOf = new Map<string, number>();
  window.forEach((bar, index) => indexOf.set(bar.date, index));

  const arms: ChartArm[] = [];
  const markers: ChartMarker[] = [];
  analyses.forEach((analysis, index) => {
    const color = maColor(analysis.ma, index);
    for (const signal of analysis.signals) {
      const trigger = indexOf.get(signal.triggerDate);
      if (trigger === undefined) continue;
      markers.push({ index: trigger, price: signal.triggerClose, ma: analysis.ma, color, kind: "trigger" });
      const arm = indexOf.get(signal.armDate);
      if (arm === undefined) continue;
      arms.push({ ma: analysis.ma, color, low: signal.armLow, from: arm, to: trigger, confirmed: true });
      markers.push({ index: arm, price: signal.armLow, ma: analysis.ma, color, kind: "arm" });
    }
    if (analysis.phase === "armed" && analysis.armed !== null) {
      const arm = indexOf.get(analysis.armed.date);
      if (arm === undefined) return;
      arms.push({
        ma: analysis.ma,
        color,
        low: analysis.armed.low,
        from: arm,
        to: window.length - 1,
        confirmed: false,
      });
      markers.push({ index: arm, price: analysis.armed.low, ma: analysis.ma, color, kind: "arm" });
    }
  });

  return {
    bars: window,
    start,
    firstPrevClose: start > 0 ? bars[start - 1].close : null,
    series,
    arms,
    markers,
    min: low - padding,
    max: high + padding,
  };
}

/**
 * Round values to label an axis with: steps of 1, 2 or 5 times a power of ten,
 * `target` or so of them between `min` and `max`.
 */
export function niceTicks(min: number, max: number, target = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [min];
  const raw = (max - min) / Math.max(1, target);
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const scaled = raw / power;
  const step = (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10) * power;
  const ticks: number[] = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step * 0.001; value += step) {
    ticks.push(Math.abs(value) < step * 1e-6 ? 0 : Number(value.toFixed(10)));
  }
  return ticks;
}
