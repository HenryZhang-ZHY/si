import type { MarketSnapshot, QuarterlySnapshot, Settings, SymbolSummary } from "./dto";
import type { MarketGateway, SummaryStore } from "./ports";
import { mergeQuarter, summarise } from "./summarise";

/**
 * 用例：拉一只股票的行情、压成摘要、存下来。
 *
 * 这一层不碰信号也不碰界面：给代码和设置，回快照和摘要；出错就抛，让上层决定
 * 屏幕上怎么显示。
 */

export interface SymbolLoad {
  snapshot: MarketSnapshot;
  summary: SymbolSummary;
}

export interface SymbolService {
  /** 把存过的摘要读回来，按代码归位。 */
  restore(codes: readonly string[]): Promise<Record<string, SymbolSummary>>;
  /** 拉日线 → 摘要 → 落盘。`previous` 用来兜住接口这次没给的字段。 */
  load(code: string, settings: Settings, previous?: SymbolSummary): Promise<SymbolLoad>;
}

export interface DividendLoad {
  snapshot: QuarterlySnapshot;
  summary: SymbolSummary;
}

export interface DividendService {
  /** 拉月线 → 季线摘要 → 并进原来那份摘要。 */
  load(code: string, previous?: SymbolSummary): Promise<DividendLoad>;
}

export function createSymbolService(deps: { market: MarketGateway; summaries: SummaryStore }): SymbolService {
  return {
    restore(codes) {
      return deps.summaries.readMany(codes);
    },
    async load(code, settings, previous) {
      const snapshot = await deps.market.fetchDaily(code);
      const summary = summarise(snapshot, settings, previous);
      await deps.summaries.write(summary);
      return { snapshot, summary };
    },
  };
}

export function createDividendService(deps: { market: MarketGateway; summaries: SummaryStore }): DividendService {
  return {
    async load(code, previous) {
      const snapshot = await deps.market.fetchQuarterly(code);
      const summary = mergeQuarter(previous, snapshot);
      await deps.summaries.write(summary);
      return { snapshot, summary };
    },
  };
}

export interface AppServices {
  symbol: SymbolService;
  dividend: DividendService;
}

export function createServices(deps: { market: MarketGateway; summaries: SummaryStore }): AppServices {
  return {
    symbol: createSymbolService(deps),
    dividend: createDividendService(deps),
  };
}
