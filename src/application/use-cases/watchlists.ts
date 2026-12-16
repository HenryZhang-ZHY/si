import type { WatchlistEntry, Watchlists } from "../../domain/watchlist";
import { renameCode, withEntry, withoutCode } from "../../domain/watchlist";
import type { SummaryRepository, WatchlistRepository } from "../ports";
import { resolveName } from "../../domain/symbol-name";

/** 自选 / 季 K 清单用例：所有读改写串行，避免并发刷新时丢更新。 */
export interface WatchlistUseCases {
  read(): Promise<Watchlists>;
  renameSymbol(code: string, name: string): Promise<Watchlists | null>;
  addFavorites(entries: readonly WatchlistEntry[]): Promise<Watchlists>;
  addDividends(entries: readonly WatchlistEntry[]): Promise<Watchlists>;
  removeFavorite(code: string): Promise<Watchlists>;
  removeDividend(code: string): Promise<Watchlists>;
  toggleFavorite(code: string): Promise<{ watchlists: Watchlists; added: boolean }>;
}

function createQueue() {
  let tail: Promise<void> = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(task, task);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

export function createWatchlistUseCases(deps: {
  repository: WatchlistRepository;
  summaries: SummaryRepository;
}): WatchlistUseCases {
  const enqueue = createQueue();

  async function readLists(): Promise<Watchlists> {
    const [favorites, dividends] = await Promise.all([
      deps.repository.readFavorites(),
      deps.repository.readDividends(),
    ]);
    return { favorites, dividends };
  }

  return {
    read() {
      return enqueue(readLists);
    },

    renameSymbol(code, name) {
      if (name === "" || name === code) return Promise.resolve(null);
      return enqueue(async () => {
        const lists = await readLists();
        const favorites = renameCode(lists.favorites, code, name);
        const dividends = renameCode(lists.dividends, code, name);
        if (favorites === null && dividends === null) return null;
        const next: Watchlists = {
          favorites: favorites ?? lists.favorites,
          dividends: dividends ?? lists.dividends,
        };
        if (favorites !== null) await deps.repository.writeFavorites(next.favorites);
        if (dividends !== null) await deps.repository.writeDividends(next.dividends);
        return next;
      });
    },

    addFavorites(entries) {
      return enqueue(async () => {
        const lists = await readLists();
        let favorites = lists.favorites;
        for (const entry of entries) {
          const next = withEntry(favorites, entry);
          if (next !== null) favorites = next;
        }
        if (favorites !== lists.favorites) await deps.repository.writeFavorites(favorites);
        return { favorites, dividends: lists.dividends };
      });
    },

    addDividends(entries) {
      return enqueue(async () => {
        const lists = await readLists();
        let dividends = lists.dividends;
        for (const entry of entries) {
          const next = withEntry(dividends, entry);
          if (next !== null) dividends = next;
        }
        if (dividends !== lists.dividends) await deps.repository.writeDividends(dividends);
        return { favorites: lists.favorites, dividends };
      });
    },

    removeFavorite(code) {
      return enqueue(async () => {
        const lists = await readLists();
        const favorites = withoutCode(lists.favorites, code);
        if (favorites !== null) await deps.repository.writeFavorites(favorites);
        return { favorites: favorites ?? lists.favorites, dividends: lists.dividends };
      });
    },

    removeDividend(code) {
      return enqueue(async () => {
        const lists = await readLists();
        const dividends = withoutCode(lists.dividends, code);
        if (dividends !== null) await deps.repository.writeDividends(dividends);
        return { favorites: lists.favorites, dividends: dividends ?? lists.dividends };
      });
    },

    toggleFavorite(code) {
      return enqueue(async () => {
        const lists = await readLists();
        const existing = lists.favorites.some((item) => item.code === code);
        if (existing) {
          const favorites = withoutCode(lists.favorites, code) ?? lists.favorites;
          if (favorites !== lists.favorites) await deps.repository.writeFavorites(favorites);
          return { watchlists: { favorites, dividends: lists.dividends }, added: false };
        }
        const summaries = await deps.summaries.readMany([code]);
        const name = resolveName({
          code,
          favoriteName: lists.favorites.find((item) => item.code === code)?.name,
          cachedName: summaries[code]?.name,
          dividendName: lists.dividends.find((item) => item.code === code)?.name,
        });
        const favorites = withEntry(lists.favorites, { code, name }) ?? lists.favorites;
        await deps.repository.writeFavorites(favorites);
        return { watchlists: { favorites, dividends: lists.dividends }, added: true };
      });
    },
  };
}
