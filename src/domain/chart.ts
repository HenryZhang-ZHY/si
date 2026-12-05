import type { Bar } from "./bar";
import type { MaAnalysis } from "./divergence";

/**
 * 图要画的东西：窗口里的蜡烛、几条均线、每次背离事件的虚线和标记。
 *
 * 这里只说「哪条线、哪些点」，颜色和线宽归界面管——领域不该知道屏幕长什么样。
 */

/** 一条均线在窗口里的样子，和 `ChartModel.bars` 对齐。 */
export interface ChartSeries {
  ma: number;
  values: (number | null)[];
}

/**
 * 一条要画成虚线的水平位：收盘第一次跌破均线那天的盘中低点，从那天画到被跌破
 * 的那天（还挂着就画到窗口末尾）。
 */
export interface ChartArm {
  ma: number;
  /** 关键位：预警日的盘中低点。 */
  low: number;
  /** 预警日在窗口里的下标。 */
  from: number;
  /** 确认它的那根 bar，或者还挂着时的最后一根。 */
  to: number;
  confirmed: boolean;
}

/** 图上的一个点：预警日的低点，或者确认那天的收盘。 */
export interface ChartMarker {
  index: number;
  price: number;
  ma: number;
  kind: "arm" | "trigger";
}

export interface ChartModel {
  /** 窗口里的 bar，旧的在前。 */
  bars: Bar[];
  /** `bars[0]` 在整段序列里的下标。 */
  start: number;
  /** 窗口前一根的收盘，用来算窗口第一根的涨跌。 */
  firstPrevClose: number | null;
  series: ChartSeries[];
  arms: ChartArm[];
  markers: ChartMarker[];
  /** 纵轴的范围，已经留了边。 */
  min: number;
  max: number;
}

/**
 * 图里画什么：最后 `count` 根 bar、这几条均线在窗口里的点，以及窗口内每次背离
 * 事件的虚线和标记。
 */
export function buildChartModel(bars: readonly Bar[], analyses: readonly MaAnalysis[], count: number): ChartModel {
  const total = bars.length;
  const shown = Math.max(2, Math.min(Math.round(count), Math.max(total, 2)));
  const start = Math.max(0, total - shown);
  const window = bars.slice(start);

  const series: ChartSeries[] = analyses.map((analysis) => ({
    ma: analysis.ma,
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
  for (const analysis of analyses) {
    for (const signal of analysis.signals) {
      const trigger = indexOf.get(signal.triggerDate);
      if (trigger === undefined) continue;
      markers.push({ index: trigger, price: signal.triggerClose, ma: analysis.ma, kind: "trigger" });
      const arm = indexOf.get(signal.armDate);
      if (arm === undefined) continue;
      arms.push({ ma: analysis.ma, low: signal.armLow, from: arm, to: trigger, confirmed: true });
      markers.push({ index: arm, price: signal.armLow, ma: analysis.ma, kind: "arm" });
    }
    if (analysis.phase === "armed" && analysis.armed !== null) {
      const arm = indexOf.get(analysis.armed.date);
      if (arm === undefined) continue;
      arms.push({
        ma: analysis.ma,
        low: analysis.armed.low,
        from: arm,
        to: window.length - 1,
        confirmed: false,
      });
      markers.push({ index: arm, price: analysis.armed.low, ma: analysis.ma, kind: "arm" });
    }
  }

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
 * 坐标轴上的整数刻度：1、2、2.5 或 5 乘以 10 的幂，`min` 到 `max` 之间大约
 * `target` 个。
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
