import type { AnalysisSettings } from "../../domain/analysis-settings";
import { extractSymbolCodes } from "../../domain/symbol-code";
import type { WatchlistEntry } from "../../domain/watchlist";
import { onlyNewCodes, runPool, type ImportProgress, type ImportReport } from "../import";
import { resolveName } from "../../domain/symbol-name";
import type { SymbolUpdate, SymbolUseCases, QuarterlyUpdate } from "./symbols";
import type { WatchlistUseCases } from "./watchlists";

const IMPORT_CONCURRENCY = 3;

export interface FavoritesImportResult extends ImportReport {
  favorites: WatchlistEntry[];
  dividends: WatchlistEntry[];
  updates: SymbolUpdate[];
}

export interface DividendsImportResult extends ImportReport {
  favorites: WatchlistEntry[];
  dividends: WatchlistEntry[];
  updates: QuarterlyUpdate[];
}

/** 批量导入用例：解析代码、并发拉数据、失败的逐条返回，成功后写清单。 */
export interface ImportUseCases {
  importFavorites(
    text: string,
    settings: AnalysisSettings,
    onProgress?: (progress: ImportProgress) => void,
  ): Promise<FavoritesImportResult>;
  importDividends(
    text: string,
    onProgress?: (progress: ImportProgress) => void,
  ): Promise<DividendsImportResult>;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function entryName(code: string, summaryName: string, lists: { favorites: WatchlistEntry[]; dividends: WatchlistEntry[] }): string {
  return resolveName({
    code,
    known: summaryName !== "" ? summaryName : undefined,
    favoriteName: lists.favorites.find((item) => item.code === code)?.name,
    cachedName: summaryName !== "" ? summaryName : undefined,
    dividendName: lists.dividends.find((item) => item.code === code)?.name,
  });
}

export function createImportUseCases(deps: {
  symbols: SymbolUseCases;
  watchlists: WatchlistUseCases;
}): ImportUseCases {
  return {
    async importFavorites(text, settings, onProgress) {
      const codes = extractSymbolCodes(text);
      const current = await deps.watchlists.read();
      const fresh = onlyNewCodes(
        codes,
        current.favorites.map((item) => item.code),
      );
      let done = 0;

      const results = await runPool(
        fresh,
        async (code) => {
          try {
            const update = await deps.symbols.refreshSymbol(code, settings);
            return { code, update, reason: "" };
          } catch (error) {
            return { code, update: null, reason: messageOf(error) };
          } finally {
            done += 1;
            onProgress?.({ done, total: fresh.length });
          }
        },
        IMPORT_CONCURRENCY,
      );

      const succeeded = results.filter(
        (item): item is { code: string; update: SymbolUpdate; reason: string } => item.update !== null,
      );
      const added = succeeded.map((item) => item.code);
      const failed = results
        .filter((item) => item.update === null)
        .map((item) => ({ code: item.code, reason: item.reason }));

      let watchlists = current;
      if (succeeded.length > 0) {
        const entries = succeeded.map(({ code, update }) => ({
          code,
          name: entryName(code, update.summary.name, current),
        }));
        watchlists = await deps.watchlists.addFavorites(entries);
      }

      return {
        added,
        failed,
        skipped: codes.length - fresh.length,
        favorites: watchlists.favorites,
        dividends: watchlists.dividends,
        updates: succeeded.map((item) => item.update),
      };
    },

    async importDividends(text, onProgress) {
      const codes = extractSymbolCodes(text);
      const current = await deps.watchlists.read();
      const fresh = onlyNewCodes(
        codes,
        current.dividends.map((item) => item.code),
      );
      let done = 0;

      const results = await runPool(
        fresh,
        async (code) => {
          try {
            const update = await deps.symbols.refreshQuarterly(code);
            return { code, update, reason: "" };
          } catch (error) {
            return { code, update: null, reason: messageOf(error) };
          } finally {
            done += 1;
            onProgress?.({ done, total: fresh.length });
          }
        },
        IMPORT_CONCURRENCY,
      );

      const succeeded = results.filter(
        (item): item is { code: string; update: QuarterlyUpdate; reason: string } => item.update !== null,
      );
      const added = succeeded.map((item) => item.code);
      const failed = results
        .filter((item) => item.update === null)
        .map((item) => ({ code: item.code, reason: item.reason }));

      let watchlists = current;
      if (succeeded.length > 0) {
        const entries = succeeded.map(({ code, update }) => ({
          code,
          name: entryName(code, update.summary.name, current),
        }));
        watchlists = await deps.watchlists.addDividends(entries);
      }

      return {
        added,
        failed,
        skipped: codes.length - fresh.length,
        favorites: watchlists.favorites,
        dividends: watchlists.dividends,
        updates: succeeded.map((item) => item.update),
      };
    },
  };
}
