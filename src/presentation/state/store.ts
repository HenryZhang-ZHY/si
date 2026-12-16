import { signal } from "nsh";
import type {
  DividendEntry,
  DividendState,
  Favorite,
  HomeTab,
  MarketSnapshot,
  QuarterlySnapshot,
  Settings,
  SymbolState,
  SymbolSummary,
} from "../../application/dto";
import { onlyNewCodes, runPool, trackedCodesOf, type ImportReport } from "../../application/import";
import { resolveDividendState, resolveName, resolveSymbolState } from "../../application/resolve";
import { DEFAULT_MA_PERIODS, normalisePeriods, withPeriod, withoutPeriod } from "../../domain/ma-periods";
import { extractSymbolCodes, parseSymbolCode } from "../../domain/symbol-code";
import { services, settingsStore } from "../../app/container";

/**
 * 界面状态：信号 + 把用例的结果放进去。
 *
 * 这里只做三件事：读端口（`services` / `settingsStore`）、更新信号、把只读模型交给
 * 页面。规则、算数、存储格式都不在这。
 *
 * 清单一开始是空的：装好之后要自己导入，应用不替用户选股票。
 */

/** 导入的进度：已经处理完几只，总共几只。 */
export interface ImportProgress {
  done: number;
  total: number;
}

/** 同时拉几只：接口别打满，也别一只一只排队。 */
const IMPORT_CONCURRENCY = 3;

/** 所有在跟的代码：自选和季 K 买点合起来去重。 */
export function trackedCodes(): string[] {
  return trackedCodesOf(favorites(), dividendList());
}

/* ------------------------------------------------------------------ */
/* 状态                                                                */
/* ------------------------------------------------------------------ */

export const favorites = signal<Favorite[]>([]);
export const dividendList = signal<DividendEntry[]>([]);
export const periods = signal<number[]>([...DEFAULT_MA_PERIODS]);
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

/**
 * 同一只股票的日线、月线请求串行处理。
 *
 * 两边都会写同一份摘要：月线只换季线和价格，日线换整份均线和 K 线。
 * 如果同时跑，后回来的那一份会拿着开始前的旧摘要把另一边的新数据盖掉。
 */
const codeLocks = new Map<string, Promise<void>>();

function runForCode(code: string, task: () => Promise<void>): Promise<void> {
  const previous = codeLocks.get(code) ?? Promise.resolve();
  const run = previous.then(task, task);
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  codeLocks.set(code, settled);
  void settled.then(() => {
    if (codeLocks.get(code) === settled) codeLocks.delete(code);
  });
  return run;
}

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

/** 名字按可信度取：接口 > 收藏 > 缓存 > 季 K 清单，最后才退回代码。 */
export function nameOf(code: string): string {
  return resolveName({
    code,
    known: names()[code],
    favoriteName: favorites().find((item) => item.code === code)?.name,
    cachedName: summaries()[code]?.name,
    dividendName: dividendList().find((item) => item.code === code)?.name,
  });
}

/** 最新一次数据到达的时刻，列表顶部显示它。 */
export function latestLoadedAt(codes: readonly string[]): string {
  let best = "";
  for (const code of codes) {
    const summary = summaries()[code];
    if (summary !== undefined && summary.loadedAt > best) best = summary.loadedAt;
  }
  return best;
}

/** 一只股票现在该显示什么。 */
export function symbolView(code: string): SymbolState {
  const error = failures()[code] ?? "";
  return resolveSymbolState({
    code,
    name: nameOf(code),
    cached: summaries()[code],
    live: snapshots()[code],
    settings: currentSettings(),
    pending: pending()[code] === true,
    error: error !== "",
  });
}

/** 季 K 清单里的一行。 */
export function dividendView(code: string): DividendState {
  const error = quarterlyFailures()[code] ?? "";
  return resolveDividendState({
    code,
    name: nameOf(code),
    cached: summaries()[code],
    live: quarterly()[code],
    pending: quarterlyPending()[code] === true,
    error: error !== "",
  });
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */

/** 先读设置和缓存铺到屏幕上，再让网络把新的盖上去。 */
export async function hydrate(): Promise<void> {
  if (hydrated()) return;

  const stored = await settingsStore.read();
  favorites.set(stored.favorites ?? []);
  dividendList.set(stored.dividendList ?? []);
  if (stored.settings !== null) {
    periods.set(normalisePeriods(stored.settings.periods, DEFAULT_MA_PERIODS));
    cancelOnReclaim.set(stored.settings.cancelOnReclaim);
    homeTab.set(stored.settings.homeTab);
  }
  for (const favorite of favorites()) rememberName(favorite.code, favorite.name);

  const codes = trackedCodes();
  if (codes.length > 0) {
    const restored = await services.symbol.restore(codes);
    summaries.set(restored);
    for (const code of Object.keys(restored)) {
      const summary = restored[code];
      if (summary !== undefined) rememberName(code, summary.name);
    }
  }

  hydrated.set(true);
  // 两份清单都是「在跟的股票」：日线全部更新，季 K 清单再把月线也更新一遍。
  // 不再只看 favorites——没收藏的股票，数据同样要更新。
  void loadSymbols(codes);
  void loadDividends();
}

/* ------------------------------------------------------------------ */
/* 拉数据                                                              */
/* ------------------------------------------------------------------ */

/** 拉一只股票的日线并落到信号里；失败就抛，让调用方决定怎么记。 */
async function pullSymbol(code: string): Promise<void> {
  const { snapshot, summary } = await services.symbol.load(code, currentSettings(), summaries()[code]);
  snapshots.update((map) => ({ ...map, [code]: snapshot }));
  summaries.update((map) => ({ ...map, [code]: summary }));
  if (summary.name === "") return;

  rememberName(code, summary.name);
  const favoriteBefore = favorites();
  const favoriteNext = favoriteBefore.map((item) =>
    item.code === code && item.name !== summary.name ? { ...item, name: summary.name } : item,
  );
  if (favoriteNext.some((item, index) => item !== favoriteBefore[index])) {
    favorites.set(favoriteNext);
    await settingsStore.writeFavorites(favoriteNext);
  }
  const dividendBefore = dividendList();
  const dividendNext = dividendBefore.map((item) =>
    item.code === code && item.name !== summary.name ? { ...item, name: summary.name } : item,
  );
  if (dividendNext.some((item, index) => item !== dividendBefore[index])) {
    dividendList.set(dividendNext);
    await settingsStore.writeDividends(dividendNext);
  }
}

/** 拉一只股票的月线并落到信号里；失败就抛。 */
async function pullQuarterly(code: string): Promise<void> {
  const { snapshot, summary } = await services.dividend.load(code, summaries()[code]);
  quarterly.update((map) => ({ ...map, [code]: snapshot }));
  summaries.update((map) => ({ ...map, [code]: summary }));
}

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
    await runForCode(symbol, () => pullSymbol(symbol));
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
    IMPORT_CONCURRENCY,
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
    await runForCode(symbol, () => pullQuarterly(symbol));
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
    IMPORT_CONCURRENCY,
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
  const codes = extractSymbolCodes(text);
  const fresh = onlyNewCodes(
    codes,
    favorites().map((item) => item.code),
  );
  let done = 0;

  const results = await runPool(
    fresh,
    async (code) => {
      try {
        await pullSymbol(code);
        return { code, reason: "" };
      } catch (error) {
        return { code, reason: messageOf(error) };
      } finally {
        done += 1;
        onProgress?.({ done, total: fresh.length });
      }
    },
    IMPORT_CONCURRENCY,
  );

  const added = results.filter((item) => item.reason === "").map((item) => item.code);
  const failed = results.filter((item) => item.reason !== "").map((item) => ({ code: item.code, reason: item.reason }));
  if (added.length > 0) {
    const next = [...favorites(), ...added.map((code) => ({ code, name: nameOf(code) }))];
    favorites.set(next);
    await settingsStore.writeFavorites(next);
  }
  return { added, failed, skipped: codes.length - fresh.length };
}

/** 同一套，导进季 K 买点清单。 */
export async function importDividends(
  text: string,
  onProgress?: (progress: ImportProgress) => void,
): Promise<ImportReport> {
  const codes = extractSymbolCodes(text);
  const fresh = onlyNewCodes(
    codes,
    dividendList().map((item) => item.code),
  );
  let done = 0;

  const results = await runPool(
    fresh,
    async (code) => {
      try {
        await pullQuarterly(code);
        return { code, reason: "" };
      } catch (error) {
        return { code, reason: messageOf(error) };
      } finally {
        done += 1;
        onProgress?.({ done, total: fresh.length });
      }
    },
    IMPORT_CONCURRENCY,
  );

  const added = results.filter((item) => item.reason === "").map((item) => item.code);
  const failed = results.filter((item) => item.reason !== "").map((item) => ({ code: item.code, reason: item.reason }));
  if (added.length > 0) {
    const next = [...dividendList(), ...added.map((code) => ({ code, name: nameOf(code) }))];
    dividendList.set(next);
    await settingsStore.writeDividends(next);
    // 加进季 K 清单的股票也要有日线数据；不依赖是否收藏。
    void loadSymbols(added);
  }
  return { added, failed, skipped: codes.length - fresh.length };
}

/* ------------------------------------------------------------------ */
/* 清单                                                                */
/* ------------------------------------------------------------------ */

export function isFavorite(code: string): boolean {
  return favorites().some((item) => item.code === code);
}

export function removeFavorite(code: string): void {
  const next = favorites().filter((item) => item.code !== code);
  favorites.set(next);
  void settingsStore.writeFavorites(next);
}

export function removeDividend(code: string): void {
  const next = dividendList().filter((item) => item.code !== code);
  dividendList.set(next);
  void settingsStore.writeDividends(next);
}

/** 收藏切一下：在就删，不在就加。 */
export function toggleFavorite(code: string): void {
  if (isFavorite(code)) {
    removeFavorite(code);
    return;
  }
  const next = [...favorites(), { code, name: nameOf(code) }];
  favorites.set(next);
  void settingsStore.writeFavorites(next);
  // 从详情页收藏一只还没拉过日线的股票时，立刻补上。
  void loadSymbol(code);
}

/* ------------------------------------------------------------------ */
/* 设置                                                                */
/* ------------------------------------------------------------------ */

export function setPeriods(next: number[]): void {
  const value = normalisePeriods(next, DEFAULT_MA_PERIODS);
  periods.set(value);
  void settingsStore.writeSettings({ ...currentSettings(), periods: value });
}

/** 加一条均线。 */
export function addPeriod(value: number): void {
  setPeriods(withPeriod(periods(), value));
}

/** 去掉一条均线；只剩一条时不动。 */
export function removePeriod(value: number): void {
  setPeriods(withoutPeriod(periods(), value));
}

export function setCancelOnReclaim(next: boolean): void {
  cancelOnReclaim.set(next);
  void settingsStore.writeSettings({ ...currentSettings(), cancelOnReclaim: next });
}

export function setHomeTab(tab: HomeTab): void {
  homeTab.set(tab);
  void settingsStore.writeSettings({ ...currentSettings(), homeTab: tab });
}
