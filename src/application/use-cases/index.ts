import type {
  MarketGateway,
  SettingsRepository,
  SummaryRepository,
  WatchlistRepository,
} from "../ports";
import { createImportUseCases, type ImportUseCases } from "./imports";
import { createSettingsUseCases, type SettingsUseCases } from "./settings";
import { createSymbolUseCases, type SymbolUseCases } from "./symbols";
import { createWatchlistUseCases, type WatchlistUseCases } from "./watchlists";
import { createWorkspaceUseCases, type WorkspaceUseCases } from "./workspace";

/** 应用层对外的用例门面：组合根造它，界面层只依赖它。 */
export interface AppUseCases {
  workspace: WorkspaceUseCases;
  symbols: SymbolUseCases;
  imports: ImportUseCases;
  watchlists: WatchlistUseCases;
  settings: SettingsUseCases;
}

/** 组合根接到应用层上的端口实现。 */
export interface AppDependencies {
  market: MarketGateway;
  summaries: SummaryRepository;
  watchlists: WatchlistRepository;
  settings: SettingsRepository;
}

export function createAppUseCases(deps: AppDependencies): AppUseCases {
  const settings = createSettingsUseCases({ repository: deps.settings });
  const watchlists = createWatchlistUseCases({
    repository: deps.watchlists,
    summaries: deps.summaries,
  });
  const symbols = createSymbolUseCases({
    market: deps.market,
    summaries: deps.summaries,
    watchlists,
  });
  const workspace = createWorkspaceUseCases({
    settings,
    watchlists,
    summaries: deps.summaries,
  });
  const imports = createImportUseCases({ symbols, watchlists });
  return { workspace, symbols, imports, watchlists, settings };
}

export type {
  ImportUseCases,
  FavoritesImportResult,
  DividendsImportResult,
} from "./imports";
export type { SettingsUseCases } from "./settings";
export type { SymbolUseCases, SymbolUpdate, QuarterlyUpdate } from "./symbols";
export type { WatchlistUseCases } from "./watchlists";
export type { WorkspaceUseCases, RestoredWorkspace } from "./workspace";
