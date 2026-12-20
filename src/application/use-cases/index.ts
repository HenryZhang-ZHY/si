import type {
  MarketGateway,
  PoolRepository,
  SettingsRepository,
  SummaryRepository,
} from "../ports";
import { createImportUseCases, type ImportUseCases } from "./imports";
import { createSettingsUseCases, type SettingsUseCases } from "./settings";
import { createSymbolUseCases, type SymbolUseCases } from "./symbols";
import { createPoolUseCases, type PoolUseCases } from "./pool";
import { createWorkspaceUseCases, type WorkspaceUseCases } from "./workspace";

/** 应用层对外的用例门面：组合根造它，界面层只依赖它。 */
export interface AppUseCases {
  workspace: WorkspaceUseCases;
  symbols: SymbolUseCases;
  imports: ImportUseCases;
  pool: PoolUseCases;
  settings: SettingsUseCases;
}

/** 组合根接到应用层上的端口实现。 */
export interface AppDependencies {
  market: MarketGateway;
  summaries: SummaryRepository;
  pool: PoolRepository;
  settings: SettingsRepository;
}

export function createAppUseCases(deps: AppDependencies): AppUseCases {
  const settings = createSettingsUseCases({ repository: deps.settings });
  const pool = createPoolUseCases({
    repository: deps.pool,
    summaries: deps.summaries,
  });
  const symbols = createSymbolUseCases({
    market: deps.market,
    summaries: deps.summaries,
    pool,
  });
  const workspace = createWorkspaceUseCases({
    settings,
    pool,
    summaries: deps.summaries,
  });
  const imports = createImportUseCases({ symbols, pool });
  return { workspace, symbols, imports, pool, settings };
}

export type { ImportUseCases, PoolImportResult } from "./imports";
export type { SettingsUseCases } from "./settings";
export type { SymbolUseCases, SymbolUpdate, QuarterlyUpdate } from "./symbols";
export type { PoolUseCases } from "./pool";
export type { WorkspaceUseCases, RestoredWorkspace } from "./workspace";
