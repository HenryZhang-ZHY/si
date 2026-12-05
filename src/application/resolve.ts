import { analyzeAll, recentSignals } from "../domain/divergence";
import { analyseQuarterly, analyseQuarters } from "../domain/quarterly";
import type { DividendState, MaSummary, MarketSnapshot, QuarterlySnapshot, Settings, SymbolState, SymbolSummary } from "./dto";
import { changeFromBars, matchesPeriods } from "./summarise";

/**
 * 「现在屏幕上该显示什么」：把缓存、刚回来的数据、请求状态揉成一个只读模型。
 *
 * 全是纯函数，所以「接口挂了显示什么」「设置改了缓存还能不能用」这些判断都能单测，
 * 不用起界面。
 */

/** 名字按可信度取：接口 > 收藏 > 缓存 > 季 K 清单，最后才退回代码。 */
export function resolveName(input: {
  code: string;
  known?: string;
  favoriteName?: string;
  cachedName?: string;
  dividendName?: string;
}): string {
  const candidates = [input.known, input.favoriteName, input.cachedName, input.dividendName];
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== "" && candidate !== input.code) return candidate;
  }
  return input.code;
}

/** 缓存里的均线够不够用：设置没变就直接用。 */
function fromCache(summary: SymbolSummary, settings: Settings): { ma: MaSummary[]; signals: SymbolSummary["signals"]; total: number; quarter: SymbolSummary["quarter"] } | null {
  if (!matchesPeriods(summary, settings.periods)) return null;
  return { ma: summary.ma, signals: summary.signals, total: summary.signalTotal, quarter: summary.quarter };
}

/** 缓存过期了但只有它：拿存下来的日线尾巴重算一遍，数会旧一点，但不会空。 */
function recompute(bars: SymbolSummary["bars"], settings: Settings) {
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
  settings: Settings;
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
    loading: cached === undefined && input.pending,
  };
}
