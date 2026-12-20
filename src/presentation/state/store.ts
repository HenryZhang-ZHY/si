import { computed, signal } from "nsh";
import type { SymbolSummary, Settings, HomeTab, MarketSnapshot, QuarterlySnapshot } from "../../application/dto";
import { runPool, type ImportProgress, type ImportReport } from "../../application/import";
import type { AppUseCases, QuarterlyUpdate, SymbolUpdate } from "../../application/use-cases";
import type { Pool, WatchlistEntry } from "../../domain/watchlist";
import { parseSymbolCode } from "../../domain/symbol-code";

/**
 * 界面状态：只保存信号，把用户的动作交给应用层用例，再把结果放回信号里。
 *
 * 这里不拉网络、不算业务规则、不碰存储；组合根在启动时通过 `configureStore`
 * 把应用层用例门面接进来。
 */

/** 导入的进度：已经处理完几只，总共几只。 */
export type { ImportProgress } from "../../application/import";

/** 同时拉几只：接口别打满，也别一只一只排队。 */
const SYMBOL_CONCURRENCY = 3;

/* ------------------------------------------------------------------ */
/* 用例门面                                                            */
/* ------------------------------------------------------------------ */

let configured: AppUseCases | null = null;

/** 组合根把应用层用例接进来；界面层不直接碰基础设施。 */
export function configureStore(useCases: AppUseCases): void {
  configured = useCases;
}

function app(): AppUseCases {
  if (configured === null) {
    throw new Error("store 还没有配置用例：先在组合根调用 configureStore");
  }
  return configured;
}

/* ------------------------------------------------------------------ */
/* 状态                                                                */
/* ------------------------------------------------------------------ */

/** 股票池：两张屏共用的那一份成员名单。 */
export const pool = signal<Pool>([]);
export const periods = signal<number[]>([10, 20, 50, 200]);
export const cancelOnReclaim = signal(true);
export const homeTab = signal<HomeTab>("watch");

/** 池子管理：两张屏共用的编辑态与勾选。 */
export const editMode = signal(false);
export const selected = signal<Record<string, boolean>>({});
export const selectedCodes = computed<string[]>(() => {
  const flags = selected();
  return Object.keys(flags).filter((code) => flags[code] === true);
});

/** 这次运行里拉回来的日线，按代码归位。 */
export const snapshots = signal<Record<string, MarketSnapshot>>({});
/** 这次运行里拉回来的月线。 */
export const quarterly = signal<Record<string, QuarterlySnapshot>>({});
/** 上次存下来的摘要：打开时先画它。 */
export const summaries = signal<Record<string, SymbolSummary>>({});
/** 名字的来源集合：接口、池子、缓存，最后才退回代码。 */
export const names = signal<Record<string, string>>({});

export const pending = signal<Record<string, boolean>>({});
export const failures = signal<Record<string, string>>({});
export const quarterlyPending = signal<Record<string, boolean>>({});
export const quarterlyFailures = signal<Record<string, string>>({});

export const hydrated = signal(false);

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function currentSettings(): Settings {
  return { periods: periods(), cancelOnReclaim: cancelOnReclaim(), homeTab: homeTab() };
}

function rememberName(code: string, name: string): void {
  if (name === "" || name === code) return;
  names.update((map) => (map[code] === name ? map : { ...map, [code]: name }));
}

function applySettings(settings: Settings): void {
  periods.set(settings.periods);
  cancelOnReclaim.set(settings.cancelOnReclaim);
  homeTab.set(settings.homeTab);
}

function applyPool(next: Pool): void {
  pool.set(next);
  // 已经不在池子里的勾选跟着清掉
  const codes = new Set(next.map((entry) => entry.code));
  selected.update((flags) => {
    const kept: Record<string, boolean> = {};
    let changed = false;
    for (const code of Object.keys(flags)) {
      if (flags[code] === true && codes.has(code)) kept[code] = true;
      else changed = true;
    }
    return changed ? kept : flags;
  });
}

function applySymbolUpdate(update: SymbolUpdate): void {
  snapshots.update((map) => ({ ...map, [update.code]: update.snapshot }));
  summaries.update((map) => ({ ...map, [update.code]: update.summary }));
  if (update.summary.name !== "") rememberName(update.code, update.summary.name);
  if (update.pool !== null) applyPool(update.pool);
}

function applyQuarterlyUpdate(update: QuarterlyUpdate): void {
  quarterly.update((map) => ({ ...map, [update.code]: update.snapshot }));
  summaries.update((map) => ({ ...map, [update.code]: update.summary }));
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */

/** 先读设置和缓存铺到屏幕上，再让网络把新的盖上去。 */
export async function hydrate(): Promise<void> {
  if (hydrated()) return;

  const restored = await app().workspace.restore();
  pool.set(restored.pool);
  applySettings(restored.settings);
  for (const entry of restored.pool) rememberName(entry.code, entry.name);
  summaries.set(restored.summaries);
  for (const code of Object.keys(restored.summaries)) {
    const summary = restored.summaries[code];
    if (summary !== undefined) rememberName(code, summary.name);
  }

  hydrated.set(true);
  // 池子里每只票都同时更新日线和月线：两张屏各自看自己的规则，数据是同一份。
  const codes = restored.pool.map((entry) => entry.code);
  void loadSymbols(codes);
  void loadDividends();
}

/* ------------------------------------------------------------------ */
/* 拉数据                                                              */
/* ------------------------------------------------------------------ */

/** 拉一只股票的日线；`force` 忽略「这次已经拉过」。 */
export async function loadSymbol(code: string, force = false): Promise<void> {
  const parsed = parseSymbolCode(code);
  if (parsed === null) return;
  const symbol = parsed.value;
  if (pending()[symbol] === true) return;
  if (!force && snapshots()[symbol] !== undefined) return;

  pending.update((map) => ({ ...map, [symbol]: true }));
  failures.update((map) => ({ ...map, [symbol]: "" }));
  try {
    applySymbolUpdate(await app().symbols.refreshSymbol(symbol, currentSettings()));
  } catch (error) {
    // 失败不清屏：缓存还在，屏幕上继续显示上次的数，只把原因记下来。
    failures.update((map) => ({ ...map, [symbol]: messageOf(error) }));
  } finally {
    pending.update((map) => ({ ...map, [symbol]: false }));
  }
}

/** 一批股票一起拉日线，并发受限；`force` 忽略「这次已经拉过」。 */
export async function loadSymbols(codes: readonly string[], force = false): Promise<void> {
  const unique = [...new Set(codes)];
  await runPool(
    unique,
    async (code) => {
      await loadSymbol(code, force);
    },
    SYMBOL_CONCURRENCY,
  );
}

/** 拉一只股票的季线。 */
export async function loadQuarterly(code: string, force = false): Promise<void> {
  const parsed = parseSymbolCode(code);
  if (parsed === null) return;
  const symbol = parsed.value;
  if (quarterlyPending()[symbol] === true) return;
  if (!force && quarterly()[symbol] !== undefined) return;

  quarterlyPending.update((map) => ({ ...map, [symbol]: true }));
  quarterlyFailures.update((map) => ({ ...map, [symbol]: "" }));
  try {
    applyQuarterlyUpdate(await app().symbols.refreshQuarterly(symbol));
  } catch (error) {
    quarterlyFailures.update((map) => ({ ...map, [symbol]: messageOf(error) }));
  } finally {
    quarterlyPending.update((map) => ({ ...map, [symbol]: false }));
  }
}

/** 池子里每一只拉月线；有缓存也照样重拉，并发受限。 */
export async function loadDividends(force = false): Promise<void> {
  await runPool(
    pool().map((entry) => entry.code),
    async (code) => {
      await loadQuarterly(code, force);
    },
    SYMBOL_CONCURRENCY,
  );
}

/** 刷新自选屏：重拉池子的日线。 */
export async function refreshWatchlist(): Promise<void> {
  await loadSymbols(
    pool().map((item) => item.code),
    true,
  );
}

/** 刷新季 K 屏：重拉池子的月线和日线，名字、价格、买点都不会只更新一半。 */
export async function refreshDividends(): Promise<void> {
  const codes = pool().map((entry) => entry.code);
  await Promise.all([loadDividends(true), loadSymbols(codes, true)]);
}

/* ------------------------------------------------------------------ */
/* 批量导入                                                            */
/* ------------------------------------------------------------------ */

/**
 * 粘贴一批代码，一次导进池子。
 *
 * 池子里已经有的跳过并单列；每只先拉日线再拉月线，拉不到日线的记进 `failed` 不阻塞别人；
 * 全部跑完才写一次池子，所以中途不会写半份。
 */
export async function importPool(
  text: string,
  onProgress?: (progress: ImportProgress) => void,
): Promise<ImportReport> {
  const result = await app().imports.importPool(text, currentSettings(), onProgress);
  for (const update of result.updates) applySymbolUpdate(update);
  for (const update of result.quarterUpdates) applyQuarterlyUpdate(update);
  if (result.quarterFailures.length > 0) {
    quarterlyFailures.update((map) => {
      const next = { ...map };
      for (const failure of result.quarterFailures) next[failure.code] = failure.reason;
      return next;
    });
  }
  applyPool(result.pool);
  return { added: result.added, existing: result.existing, failed: result.failed };
}

/* ------------------------------------------------------------------ */
/* 池子管理                                                            */
/* ------------------------------------------------------------------ */

export function isInPool(code: string): boolean {
  return pool().some((item) => item.code === code);
}

export function setEditMode(next: boolean): void {
  editMode.set(next);
  selected.set({});
}

export function toggleEditMode(): void {
  setEditMode(!editMode());
}

export function toggleSelected(code: string): void {
  selected.update((flags) => {
    const next = { ...flags };
    if (next[code] === true) delete next[code];
    else next[code] = true;
    return next;
  });
}

/** 重新拉一只股票的季线（季 K 屏失败行的「重试」）。 */
export async function retryQuarterly(code: string): Promise<void> {
  await loadQuarterly(code, true);
}

/** 把代码从池子里删掉：立即写盘，两张屏读同一份池子所以同时消失。 */
export async function deleteFromPool(codes: readonly string[]): Promise<void> {
  if (codes.length === 0) return;
  applyPool(await app().pool.removeMany(codes));
}

/** 删除编辑态下勾选的股票。 */
export async function deleteSelected(): Promise<void> {
  const codes = selectedCodes();
  if (codes.length === 0) return;
  await deleteFromPool(codes);
  selected.set({});
}

/** 从池子里去掉一只（旧名 removeFavorite / removeDividend 合并成这一个）。 */
export async function removeFromPool(code: string): Promise<void> {
  applyPool(await app().pool.remove(code));
}

/** 收藏切一下：在池子里就移出，不在就加入；加入的同时补拉日线和月线。 */
export function toggleFavorite(code: string): void {
  void (async () => {
    const result = await app().pool.toggle(code);
    applyPool(result.pool);
    if (result.added) {
      void loadSymbol(code);
      void loadQuarterly(code);
    }
  })();
}

/* ------------------------------------------------------------------ */
/* 设置                                                                */
/* ------------------------------------------------------------------ */

export function setPeriods(next: number[]): void {
  void (async () => {
    applySettings(await app().settings.setPeriods(next));
  })();
}

/** 加一条均线。 */
export function addPeriod(value: number): void {
  void (async () => {
    applySettings(await app().settings.addPeriod(value));
  })();
}

/** 去掉一条均线；只剩一条时不动。 */
export function removePeriod(value: number): void {
  void (async () => {
    applySettings(await app().settings.removePeriod(value));
  })();
}

export function setCancelOnReclaim(next: boolean): void {
  void (async () => {
    applySettings(await app().settings.setCancelOnReclaim(next));
  })();
}

export function setHomeTab(tab: HomeTab): void {
  void (async () => {
    applySettings(await app().settings.setHomeTab(tab));
  })();
}
