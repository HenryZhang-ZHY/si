import type { AnalysisSettings } from "../../domain/analysis-settings";
import { extractSymbolCodes } from "../../domain/symbol-code";
import type { Pool, WatchlistEntry } from "../../domain/watchlist";
import {
  onlyNewCodes,
  runPool,
  type ImportFailure,
  type ImportProgress,
  type ImportReport,
} from "../import";
import { resolveName } from "../../domain/symbol-name";
import type { SymbolUpdate, SymbolUseCases, QuarterlyUpdate } from "./symbols";
import type { PoolUseCases } from "./pool";

const IMPORT_CONCURRENCY = 3;

export interface PoolImportResult extends ImportReport {
  pool: Pool;
  updates: SymbolUpdate[];
  quarterUpdates: QuarterlyUpdate[];
  /** 日线拿到了、月线没拿到的代码：留在池子里，季 K 屏显示在「未取到季线」。 */
  quarterFailures: ImportFailure[];
}

/** 批量导入用例：解析代码、并发拉日线和月线、失败的逐条返回，全部跑完写一次池子。 */
export interface ImportUseCases {
  importPool(
    text: string,
    settings: AnalysisSettings,
    onProgress?: (progress: ImportProgress) => void,
  ): Promise<PoolImportResult>;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createImportUseCases(deps: {
  symbols: SymbolUseCases;
  pool: PoolUseCases;
}): ImportUseCases {
  return {
    async importPool(text, settings, onProgress) {
      const codes = extractSymbolCodes(text);
      const current = await deps.pool.read();
      const known = new Map(current.map((entry) => [entry.code, entry]));
      const existing: WatchlistEntry[] = [];
      for (const code of codes) {
        const entry = known.get(code);
        if (entry !== undefined) existing.push({ ...entry });
      }
      const fresh = onlyNewCodes(
        codes,
        current.map((item) => item.code),
      );
      let done = 0;

      const results = await runPool(
        fresh,
        async (code) => {
          try {
            const update = await deps.symbols.refreshSymbol(code, settings);
            // 日线到手才算加入；月线失败不影响入池，季 K 屏会把它放在「未取到季线」。
            let quarter: QuarterlyUpdate | null = null;
            let quarterError = "";
            try {
              quarter = await deps.symbols.refreshQuarterly(code);
            } catch (error) {
              quarterError = messageOf(error);
            }
            return { code, update, quarter, quarterError, reason: "" };
          } catch (error) {
            return { code, update: null, quarter: null, quarterError: "", reason: messageOf(error) };
          } finally {
            done += 1;
            onProgress?.({ done, total: fresh.length });
          }
        },
        IMPORT_CONCURRENCY,
      );

      const succeeded = results.filter(
        (item): item is typeof item & { update: SymbolUpdate } => item.update !== null,
      );
      const entries: WatchlistEntry[] = succeeded.map(({ code, update }) => ({
        code,
        name: resolveName({
          code,
          known: update.summary.name !== "" ? update.summary.name : undefined,
          cachedName: update.summary.name !== "" ? update.summary.name : undefined,
          poolName: known.get(code)?.name,
        }),
      }));

      const failed: ImportFailure[] = results
        .filter((item) => item.update === null)
        .map((item) => ({ code: item.code, reason: item.reason }));
      const quarterFailures: ImportFailure[] = results
        .filter((item) => item.update !== null && item.quarterError !== "")
        .map((item) => ({ code: item.code, reason: item.quarterError }));

      const pool = entries.length > 0 ? await deps.pool.add(entries) : current;

      return {
        added: entries,
        existing,
        failed,
        pool,
        updates: succeeded.map((item) => item.update),
        quarterUpdates: results
          .map((item) => item.quarter)
          .filter((update): update is QuarterlyUpdate => update !== null),
        quarterFailures,
      };
    },
  };
}
