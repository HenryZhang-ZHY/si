import { signal } from "nsh";
import type { SymbolSummary, Settings, HomeTab, MarketSnapshot, QuarterlySnapshot } from "../../application/dto";
import { runPool, type ImportProgress, type ImportReport } from "../../application/import";
import type { AppUseCases, QuarterlyUpdate, SymbolUpdate } from "../../application/use-cases";
import type { WatchlistEntry, Watchlists } from "../../domain/watchlist";
import { trackedCodesOf } from "../../domain/watchlist";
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

export const favorites = signal<WatchlistEntry[]>([]);
export const dividendList = signal<WatchlistEntry[]>([]);
export const periods = signal<number[]>([10, 20, 50, 200]);
export const cancelOnReclaim = signal(true);
export const homeTab = signal<HomeTab>("watch");

/** 这次运行里拉回来的日线，按代码归位。 */
export const snapshots = signal<Record<string, MarketSnapshot>>({});
/** 这次运行里拉回来的月线。 */
export const quarterly = signal<Record<string, QuarterlySnapshot>>({});
/** 上次存下来的摘要：打开时先画它。 */
export const summaries = signal<Record<string, SymbolSummary>>({});
/** 名字的来源集合：接口、收藏、缓存，最后才退回代码。 */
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

function applyWatchlists(lists: Watchlists): void {
  favorites.set(lists.favorites);
  dividendList.set(lists.dividends);
}

function applySymbolUpdate(update: SymbolUpdate): void {
  snapshots.update((map) => ({ ...map, [update.code]: update.snapshot }));
  summaries.update((map) => ({ ...map, [update.code]: update.summary }));
  if (update.summary.name !== "") rememberName(update.code, update.summary.name);
  if (update.watchlists !== null) applyWatchlists(update.watchlists);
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
  favorites.set(restored.favorites);
  dividendList.set(restored.dividends);
  applySettings(restored.settings);
  for (const entry of [...restored.favorites, ...restored.dividends]) {
    rememberName(entry.code, entry.name);
  }
  summaries.set(restored.summaries);
  for (const code of Object.keys(restored.summaries)) {
    const summary = restored.summaries[code];
    if (summary !== undefined) rememberName(code, summary.name);
  }

  hydrated.set(true);
  // 两份清单都是「在跟的股票」：日线全部更新，季 K 清单再把月线也更新一遍。
  // 不再只看 favorites——没收藏的股票，数据同样要更新。
  const codes = trackedCodesOf(restored.favorites, restored.dividends);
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

/** 季 K 清单里的每一只拉月线；有缓存也照样重拉，并发受限。 */
export async function loadDividends(force = false): Promise<void> {
  await runPool(
    dividendList().map((entry) => entry.code),
    async (code) => {
      await loadQuarterly(code, force);
    },
    SYMBOL_CONCURRENCY,
  );
}

/** 刷新整个自选。 */
export async function refreshWatchlist(): Promise<void> {
  await loadSymbols(
    favorites().map((item) => item.code),
    true,
  );
}

/** 刷新季 K 清单：月线和日线一起更新，名字、价格、买点都不会只更新一半。 */
export async function refreshDividends(): Promise<void> {
  const codes = dividendList().map((entry) => entry.code);
  await Promise.all([loadDividends(true), loadSymbols(codes, true)]);
}

/* ------------------------------------------------------------------ */
/* 批量导入                                                            */
/* ------------------------------------------------------------------ */

/**
 * 粘贴一批代码，一次导进去。
 *
 * 已经有的跳过；每只都先拉一次数据，拉不到的记进 `failed` 不阻塞别人；
 * 全部跑完才写一次清单，所以中途不会写半份。
 */
export async function importFavorites(
  text: string,
  onProgress?: (progress: ImportProgress) => void,
): Promise<ImportReport> {
  const result = await app().imports.importFavorites(text, currentSettings(), onProgress);
  for (const update of result.updates) applySymbolUpdate(update);
  applyWatchlists({ favorites: result.favorites, dividends: result.dividends });
  return { added: result.added, failed: result.failed, skipped: result.skipped };
}

/** 同一套，导进季 K 买点清单；加进来的股票随后补拉日线，不依赖收藏。 */
export async function importDividends(
  text: string,
  onProgress?: (progress: ImportProgress) => void,
): Promise<ImportReport> {
  const result = await app().imports.importDividends(text, onProgress);
  for (const update of result.updates) applyQuarterlyUpdate(update);
  applyWatchlists({ favorites: result.favorites, dividends: result.dividends });
  if (result.added.length > 0) void loadSymbols(result.added);
  return { added: result.added, failed: result.failed, skipped: result.skipped };
}

/* ------------------------------------------------------------------ */
/* 清单                                                                */
/* ------------------------------------------------------------------ */

export function isFavorite(code: string): boolean {
  return favorites().some((item) => item.code === code);
}

export function removeFavorite(code: string): void {
  void (async () => {
    applyWatchlists(await app().watchlists.removeFavorite(code));
  })();
}

export function removeDividend(code: string): void {
  void (async () => {
    applyWatchlists(await app().watchlists.removeDividend(code));
  })();
}

/** 收藏切一下：在就删，不在就加；加上的同时补拉日线。 */
export function toggleFavorite(code: string): void {
  void (async () => {
    const result = await app().watchlists.toggleFavorite(code);
    applyWatchlists(result.watchlists);
    if (result.added) void loadSymbol(code);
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
