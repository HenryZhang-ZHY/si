import type { WatchlistEntry } from "../../domain/watchlist";
import { trackedCodesOf } from "../../domain/watchlist";
import type { Settings, SymbolSummary } from "../dto";
import type { SummaryRepository } from "../ports";
import type { SettingsUseCases } from "./settings";
import type { WatchlistUseCases } from "./watchlists";

export interface RestoredWorkspace {
  favorites: WatchlistEntry[];
  dividends: WatchlistEntry[];
  settings: Settings;
  summaries: Record<string, SymbolSummary>;
}

/** 启动用例：读设置、两张清单和它们的摘要缓存。 */
export interface WorkspaceUseCases {
  restore(): Promise<RestoredWorkspace>;
}

export function createWorkspaceUseCases(deps: {
  settings: SettingsUseCases;
  watchlists: WatchlistUseCases;
  summaries: SummaryRepository;
}): WorkspaceUseCases {
  return {
    async restore() {
      const [settings, lists] = await Promise.all([deps.settings.read(), deps.watchlists.read()]);
      const codes = trackedCodesOf(lists.favorites, lists.dividends);
      const summaries = codes.length > 0 ? await deps.summaries.readMany(codes) : {};
      return {
        favorites: lists.favorites,
        dividends: lists.dividends,
        settings,
        summaries,
      };
    },
  };
}
