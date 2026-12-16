import type { SymbolSummary } from "../dto";

/** 摘要缓存仓储：按代码读写，读不出来的当没有。 */
export interface SummaryRepository {
  readMany(codes: readonly string[]): Promise<Record<string, SymbolSummary>>;
  write(summary: SymbolSummary): Promise<void>;
}
