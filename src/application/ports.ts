import type {
  DividendEntry,
  Favorite,
  MarketSnapshot,
  QuarterlySnapshot,
  Settings,
  SymbolSummary,
} from "./dto";

/**
 * 应用层需要的两扇门：外面那扇拿行情，里面那扇存东西。
 *
 * 端口只写「要什么」，实现放在 `infrastructure/`：换接口、换存储都不用动这一层。
 */

/** 行情：日线和月线各要一次。 */
export interface MarketGateway {
  fetchDaily(code: string): Promise<MarketSnapshot>;
  fetchQuarterly(code: string): Promise<QuarterlySnapshot>;
}

/** 摘要缓存：按代码读写，读不出来的当没有。 */
export interface SummaryStore {
  readMany(codes: readonly string[]): Promise<Record<string, SymbolSummary>>;
  write(summary: SymbolSummary): Promise<void>;
}

/** 存下来的那几样东西，没有存过的就是 null。 */
export interface StoredSettings {
  favorites: Favorite[] | null;
  dividendList: DividendEntry[] | null;
  settings: Settings | null;
}

/** 设置与清单的持久化。 */
export interface SettingsStore {
  read(): Promise<StoredSettings>;
  writeFavorites(list: readonly Favorite[]): Promise<void>;
  writeDividends(list: readonly DividendEntry[]): Promise<void>;
  writeSettings(settings: Settings): Promise<void>;
}
