import type { WatchlistEntry } from "../../domain/watchlist";

/** 自选 / 季 K 两张清单的持久化端口。 */
export interface WatchlistRepository {
  readFavorites(): Promise<WatchlistEntry[]>;
  readDividends(): Promise<WatchlistEntry[]>;
  writeFavorites(list: readonly WatchlistEntry[]): Promise<void>;
  writeDividends(list: readonly WatchlistEntry[]): Promise<void>;
}
