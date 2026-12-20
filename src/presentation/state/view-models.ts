import type { AnalysisSettings } from "../../domain/analysis-settings";
import type { Bar } from "../../domain/bar";
import { analyzeAll, recentSignals } from "../../domain/divergence";
import { analyseQuarterly, analyseQuarters } from "../../domain/quarterly";
import type {
  MaSummary,
  MarketSnapshot,
  QuarterSummary,
  QuarterlySnapshot,
  SignalSummary,
  SymbolSummary,
} from "../../application/dto";
import { changeFromBars, matchesPeriods } from "../../application/summarise";

/**
 * 展示层读模型：把缓存、刚回来的数据、请求状态揉成「屏幕现在该显示什么」。
 *
 * 全是纯函数，所以「接口挂了显示什么」「设置改了缓存还能不能用」都能单测，不用起界面。
 */

/** 一只股票现在该显示什么，和来源无关。 */
export interface SymbolState {
  code: string;
  name: string;
  price: number | null;
  changePercent: number | null;
  mainNet: number | null;
  mainNetRatio: number | null;
  lastDate: string;
  firstDate: string;
  loadedAt: string;
  /** 屏幕上这批数来自缓存，网络还没回来。 */
  fromCache: boolean;
  /** 这次刷新失败了，屏幕上还是上一次的数。 */
  failed: boolean;
  /** 没有缓存也没有数据，真的在等。 */
  loading: boolean;
  ma: MaSummary[];
  quarter: QuarterSummary | null;
  signals: SignalSummary[];
  signalTotal: number;
  bars: Bar[];
}

/** 季 K 屏的一行（池子里一只股票）现在该显示什么。 */
export interface DividendState {
  code: string;
  name: string;
  price: number | null;
  deviation: number | null;
  ma: number | null;
  quarter: string | null;
  fromCache: boolean;
  failed: boolean;
  loading: boolean;
}

/** 缓存里的均线够不够用：设置没变就直接用。 */
function fromCache(
  summary: SymbolSummary,
  settings: AnalysisSettings,
): { ma: MaSummary[]; signals: SymbolSummary["signals"]; total: number; quarter: SymbolSummary["quarter"] } | null {
  if (!matchesPeriods(summary, settings.periods)) return null;
  return { ma: summary.ma, signals: summary.signals, total: summary.signalTotal, quarter: summary.quarter };
}

/** 缓存过期了但只有它：拿存下来的日线尾巴重算一遍，数会旧一点，但不会空。 */
function recompute(bars: SymbolSummary["bars"], settings: AnalysisSettings) {
  const analyses = analyzeAll(bars, settings.periods, { cancelOnReclaim: settings.cancelOnReclaim });
  const quarter = analyseQuarterly(bars, 10);
  return {
    ma: analyses.map(
      (analysis): MaSummary => ({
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
      }),
    ),
    signals: recentSignals(analyses, 24).map((signal) => ({
      ma: signal.ma,
      armDate: signal.armDate,
      armLow: signal.armLow,
      triggerDate: signal.triggerDate,
      triggerClose: signal.triggerClose,
      breachPercent: signal.breachPercent,
      barsBetween: signal.barsBetween,
    })),
    total: analyses.reduce((sum, analysis) => sum + analysis.signals.length, 0),
    quarter: { ma: quarter.ma, deviation: quarter.deviation, lastQuarter: quarter.lastQuarter },
  };
}

/** 一只股票的只读模型。 */
export function resolveSymbolState(input: {
  code: string;
  name: string;
  cached?: SymbolSummary;
  live?: MarketSnapshot;
  settings: AnalysisSettings;
  pending: boolean;
  error: boolean;
}): SymbolState {
  const { cached, live, settings } = input;
  const fresh = live !== undefined;

  let ma: MaSummary[] = [];
  let signals: SymbolSummary["signals"] = [];
  let signalTotal = 0;
  let quarter: SymbolSummary["quarter"] = null;

  const restored = cached !== undefined ? fromCache(cached, settings) : null;
  if (restored !== null) {
    ma = restored.ma;
    signals = restored.signals;
    signalTotal = restored.total;
    quarter = restored.quarter;
  } else if (fresh) {
    const computed = recompute(live.bars, settings);
    ma = computed.ma;
    signals = computed.signals;
    signalTotal = computed.total;
    quarter = computed.quarter;
  } else if (cached !== undefined && cached.bars.length > 0) {
    const computed = recompute(cached.bars, settings);
    ma = computed.ma;
    signals = computed.signals;
    signalTotal = computed.total;
    quarter = computed.quarter;
  }

  const liveBars = live?.bars ?? [];
  const cachedBars = cached?.bars ?? [];
  const liveLast = liveBars[liveBars.length - 1];
  const cachedLast = cachedBars[cachedBars.length - 1];
  const bars = live ? liveBars : cachedBars;
  const price = live?.quote?.price ?? liveLast?.close ?? cached?.price ?? cachedLast?.close ?? null;
  const changePercent =
    live?.quote?.changePercent ?? cached?.changePercent ?? changeFromBars(bars) ?? null;

  return {
    code: input.code,
    name: input.name,
    price,
    changePercent,
    mainNet: live?.quote?.mainNet ?? cached?.mainNet ?? null,
    mainNetRatio: live?.quote?.mainNetRatio ?? cached?.mainNetRatio ?? null,
    lastDate: live?.lastDate ?? cached?.lastDate ?? "",
    firstDate: live?.firstDate ?? cached?.firstDate ?? "",
    loadedAt: live?.loadedAt ?? cached?.loadedAt ?? "",
    fromCache: !fresh && cached !== undefined,
    failed: input.error,
    loading: !fresh && cached === undefined && input.pending,
    ma,
    quarter,
    signals,
    signalTotal,
    bars,
  };
}

/** 季 K 买点的一行。 */
export function resolveDividendState(input: {
  code: string;
  name: string;
  cached?: SymbolSummary;
  live?: QuarterlySnapshot;
  pending: boolean;
  error: boolean;
}): DividendState {
  const { cached, live } = input;

  if (live !== undefined) {
    const analysis = analyseQuarters(live.quarters, 10);
    return {
      code: input.code,
      name: input.name,
      price: analysis.close,
      deviation: analysis.deviation,
      ma: analysis.ma,
      quarter: analysis.lastQuarter,
      fromCache: false,
      failed: input.error,
      loading: false,
    };
  }

  // 有缓存季线就先用它铺屏：刷新中、刷新失败都不清屏，failed 照旧反映这次的结果。
  // 只有 cached?.quarter 为空时才是真的拿不到季线数据，进「未取到季线」，
  // 只留名称和现价，不计入「在季线上方」。
  const quarter = cached?.quarter ?? null;
  return {
    code: input.code,
    name: input.name,
    price: cached?.price ?? null,
    deviation: quarter?.deviation ?? null,
    ma: quarter?.ma ?? null,
    quarter: quarter?.lastQuarter ?? null,
    fromCache: cached !== undefined,
    failed: input.error,
    loading: quarter === null && input.pending,
  };
}
