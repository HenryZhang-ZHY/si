import { createAppUseCases, type AppUseCases } from "../application/use-cases";
import {
  createSettingsRepository,
  createSummaryRepository,
  createWatchlistRepository,
} from "../infrastructure/nsh-storage";
import { createStockMarketGateway } from "../infrastructure/stock-market-gateway";

/**
 * 组合根：整个 app 只在这里把实现接到端口上。
 *
 * 只有这一处知道「行情用 stock-sdk、存储用 NSH Storage」；应用层拿到的是接口，
 * 界面层拿到的是用例门面。
 */
export function createAppContainer(): AppUseCases {
  return createAppUseCases({
    market: createStockMarketGateway(),
    summaries: createSummaryRepository(),
    watchlists: createWatchlistRepository(),
    settings: createSettingsRepository(),
  });
}
