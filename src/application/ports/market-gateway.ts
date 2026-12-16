import type { MarketSnapshot, QuarterlySnapshot } from "../dto";

/** 行情端口：日线和月线各要一次。实现放在 infrastructure/。 */
export interface MarketGateway {
  fetchDaily(code: string): Promise<MarketSnapshot>;
  fetchQuarterly(code: string): Promise<QuarterlySnapshot>;
}
