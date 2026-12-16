import type { AnalysisSettings } from "../domain/analysis-settings";
import type { Bar } from "../domain/bar";
import { analyzeAll, recentSignals } from "../domain/divergence";
import { analyseQuarterly, analyseQuarters } from "../domain/quarterly";
import type {
  MarketSnapshot,
  MaSummary,
  QuarterSummary,
  QuarterlySnapshot,
  SignalSummary,
  SymbolSummary,
} from "./dto";

/**
 * 把一次拉取压成一份摘要。纯函数：同样的输入给同样的输出，不碰网络、不碰存储。
 */

/** 缓存留多少根日线：图最多看 250 天，均线要一点预热。 */
const TAIL = 320;

/** 摘要里带几条最近的信号。 */
const SIGNAL_WINDOW = 24;

/** 只留最后 `keep` 根。 */
export function tailBars(bars: readonly Bar[], keep = TAIL): Bar[] {
  return bars.length > keep ? bars.slice(bars.length - keep) : [...bars];
}

/** 摘要按这组均线算的才算数。 */
export function matchesPeriods(summary: SymbolSummary, periods: readonly number[]): boolean {
  if (summary.periods.length !== periods.length) return false;
  return summary.periods.every((value, index) => value === periods[index]);
}

/** 用最后两根 bar 算当天涨跌：报价没回来时拿它顶上。 */
export function changeFromBars(bars: readonly Bar[]): number | null {
  if (bars.length < 2) return null;
  const last = bars[bars.length - 1]!;
  const before = bars[bars.length - 2]!;
  if (before.close <= 0) return null;
  return ((last.close - before.close) / before.close) * 100;
}

function toMaSummary(analysis: ReturnType<typeof analyzeAll>[number]): MaSummary {
  return {
    ma: analysis.ma,
    phase: analysis.phase,
    maValue: analysis.maValue,
    close: analysis.close,
    distancePercent: analysis.distancePercent,
    keyLevel: analysis.armed?.low ?? null,
    armedDate: analysis.armed?.date ?? null,
    lastSignalDate: analysis.lastSignal?.triggerDate ?? null,
    lastBreachPercent: analysis.lastSignal?.breachPercent ?? null,
    signalCount: analysis.signals.length,
  };
}

function toSignalSummary(signal: ReturnType<typeof recentSignals>[number]): SignalSummary {
  return {
    ma: signal.ma,
    armDate: signal.armDate,
    armLow: signal.armLow,
    triggerDate: signal.triggerDate,
    triggerClose: signal.triggerClose,
    breachPercent: signal.breachPercent,
    barsBetween: signal.barsBetween,
  };
}

/**
 * 一次日线拉取 → 一份摘要。
 *
 * `previous` 是上一次的摘要：接口这次没给的字段（名字、涨跌幅、资金流）沿用旧值，
 * 一次接口抖动不该把屏幕上的数字擦成「—」。
 */
export function summarise(snapshot: MarketSnapshot, settings: AnalysisSettings, previous?: SymbolSummary): SymbolSummary {
  const analyses = analyzeAll(snapshot.bars, settings.periods, { cancelOnReclaim: settings.cancelOnReclaim });
  const quarter = analyseQuarterly(snapshot.bars, 10);
  const signals = recentSignals(analyses, SIGNAL_WINDOW);
  const last = snapshot.bars[snapshot.bars.length - 1];

  const changePercent =
    snapshot.quote?.changePercent ?? changeFromBars(snapshot.bars) ?? previous?.changePercent ?? null;

  return {
    code: snapshot.code,
    name: snapshot.name !== "" ? snapshot.name : (previous?.name ?? ""),
    price: snapshot.quote?.price ?? last?.close ?? previous?.price ?? null,
    changePercent,
    mainNet: snapshot.quote?.mainNet ?? previous?.mainNet ?? null,
    mainNetRatio: snapshot.quote?.mainNetRatio ?? previous?.mainNetRatio ?? null,
    firstDate: snapshot.firstDate,
    lastDate: snapshot.lastDate,
    loadedAt: snapshot.loadedAt,
    fetchedAt: Date.now(),
    periods: [...settings.periods],
    ma: analyses.map(toMaSummary),
    quarter: { ma: quarter.ma, deviation: quarter.deviation, lastQuarter: quarter.lastQuarter },
    signals: signals.map(toSignalSummary),
    signalTotal: analyses.reduce((total, analysis) => total + analysis.signals.length, 0),
    bars: tailBars(snapshot.bars),
  };
}

/** 季线那一次的结果并进摘要：只换季线和价格，别的原样留着。 */
export function mergeQuarter(previous: SymbolSummary | undefined, snapshot: QuarterlySnapshot): SymbolSummary {
  const analysis = analyseQuarters(snapshot.quarters, 10);
  const quarter: QuarterSummary = {
    ma: analysis.ma,
    deviation: analysis.deviation,
    lastQuarter: analysis.lastQuarter,
  };
  const base: SymbolSummary = previous ?? {
    code: snapshot.code,
    name: "",
    price: null,
    changePercent: null,
    mainNet: null,
    mainNetRatio: null,
    firstDate: "",
    lastDate: "",
    loadedAt: "",
    fetchedAt: Date.now(),
    periods: [],
    ma: [],
    quarter: null,
    signals: [],
    signalTotal: 0,
    bars: [],
  };
  return {
    ...base,
    quarter,
    price: analysis.close ?? base.price,
    lastDate: snapshot.lastDate !== "" ? snapshot.lastDate : base.lastDate,
    loadedAt: snapshot.loadedAt !== "" ? snapshot.loadedAt : base.loadedAt,
    fetchedAt: Date.now(),
  };
}
