import type { WatchlistEntry } from "../../domain/watchlist";

/** 股票池的持久化端口：读写只有一份名单。 */
export interface PoolRepository {
  read(): Promise<WatchlistEntry[]>;
  write(list: readonly WatchlistEntry[]): Promise<void>;
}
