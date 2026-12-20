import type { Settings, SymbolSummary } from "../dto";
import type { Pool } from "../../domain/watchlist";
import type { SummaryRepository } from "../ports";
import type { SettingsUseCases } from "./settings";
import type { PoolUseCases } from "./pool";

export interface RestoredWorkspace {
  pool: Pool;
  settings: Settings;
  summaries: Record<string, SymbolSummary>;
}

/** 启动用例：读设置、股票池和池子里每只股票的摘要缓存。 */
export interface WorkspaceUseCases {
  restore(): Promise<RestoredWorkspace>;
}

export function createWorkspaceUseCases(deps: {
  settings: SettingsUseCases;
  pool: PoolUseCases;
  summaries: SummaryRepository;
}): WorkspaceUseCases {
  return {
    async restore() {
      const [settings, pool] = await Promise.all([deps.settings.read(), deps.pool.read()]);
      const codes = pool.map((entry) => entry.code);
      const summaries = codes.length > 0 ? await deps.summaries.readMany(codes) : {};
      return { pool, settings, summaries };
    },
  };
}
