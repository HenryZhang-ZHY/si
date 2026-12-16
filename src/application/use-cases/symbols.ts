import type { AnalysisSettings } from "../../domain/analysis-settings";
import type { Watchlists } from "../../domain/watchlist";
import type { MarketSnapshot, QuarterlySnapshot, SymbolSummary } from "../dto";
import type { MarketGateway, SummaryRepository } from "../ports";
import { mergeQuarter, summarise } from "../summarise";
import type { WatchlistUseCases } from "./watchlists";

export interface SymbolUpdate {
  code: string;
  snapshot: MarketSnapshot;
  summary: SymbolSummary;
  /** 名字同步改到清单里时带回来；没改动就是 null。 */
  watchlists: Watchlists | null;
}

export interface QuarterlyUpdate {
  code: string;
  snapshot: QuarterlySnapshot;
  summary: SymbolSummary;
}

/** 个股行情用例：拉日线/月线、算摘要、落盘，并把名字同步回清单。 */
export interface SymbolUseCases {
  refreshSymbol(code: string, settings: AnalysisSettings): Promise<SymbolUpdate>;
  refreshQuarterly(code: string): Promise<QuarterlyUpdate>;
}

/**
 * 同一只股票的日线、月线请求串行处理。
 *
 * 两边都会写同一份摘要：月线只换季线和价格，日线换整份均线和 K 线。
 * 如果同时跑，后回来的那一份会拿着开始前的旧摘要把另一边的新数据盖掉。
 */
function createCodeLocks() {
  const locks = new Map<string, Promise<void>>();
  return function runForCode<T>(code: string, task: () => Promise<T>): Promise<T> {
    const previous = locks.get(code) ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.then(
      () => undefined,
      () => undefined,
    );
    locks.set(code, settled);
    void settled.then(() => {
      if (locks.get(code) === settled) locks.delete(code);
    });
    return run;
  };
}

export function createSymbolUseCases(deps: {
  market: MarketGateway;
  summaries: SummaryRepository;
  watchlists: WatchlistUseCases;
}): SymbolUseCases {
  const runForCode = createCodeLocks();

  async function previousSummary(code: string): Promise<SymbolSummary | undefined> {
    const found = await deps.summaries.readMany([code]);
    return found[code];
  }

  return {
    refreshSymbol(code, settings) {
      return runForCode(code, async () => {
        const snapshot = await deps.market.fetchDaily(code);
        const summary = summarise(snapshot, settings, await previousSummary(code));
        await deps.summaries.write(summary);
        const watchlists =
          summary.name === "" ? null : await deps.watchlists.renameSymbol(code, summary.name);
        return { code, snapshot, summary, watchlists };
      });
    },

    refreshQuarterly(code) {
      return runForCode(code, async () => {
        const snapshot = await deps.market.fetchQuarterly(code);
        const summary = mergeQuarter(await previousSummary(code), snapshot);
        await deps.summaries.write(summary);
        return { code, snapshot, summary };
      });
    },
  };
}
