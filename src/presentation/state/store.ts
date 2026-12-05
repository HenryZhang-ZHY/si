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
import { resolveDividendState, resolveName, resolveSymbolState } from "../../application/resolve";
import { SEED_DIVIDENDS, SEED_FAVORITES } from "../../application/seeds";
import type { AddResult } from "../../application/dto";
import { DEFAULT_MA_PERIODS, normalisePeriods, withPeriod, withoutPeriod } from "../../domain/ma-periods";
import { parseSymbolCode } from "../../domain/symbol-code";
import { services, settingsStore } from "../../app/container";

/**
 * 界面状态：信号 + 把用例的结果放进去。
 *
 * 这里只做三件事：读端口（`services` / `settingsStore`）、更新信号、把只读模型交给
 * 页面。规则、算数、存储格式都不在这。
 */

/* ------------------------------------------------------------------ */
/* 状态                                                                */
/* ------------------------------------------------------------------ */

export const favorites = signal<Favorite[]>([...SEED_FAVORITES]);
export const dividendList = signal<DividendEntry[]>([...SEED_DIVIDENDS]);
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

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function currentSettings(): Settings {
  return { periods: periods(), cancelOnReclaim: cancelOnReclaim(), homeTab: homeTab() };
}

function rememberName(code: string, name: string): void {
  if (name === "" || name === code) return;
  names.update((map) => (map[code] === name ? map : { ...map, [code]: name }));
}

/** 名字按可信度取：接口 > 收藏 > 缓存 > 红利清单，最后才退回代码。 */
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

/** 红利清单里的一行。 */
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
  if (stored.favorites !== null) favorites.set(stored.favorites);
  if (stored.dividendList !== null) dividendList.set(stored.dividendList);
  if (stored.settings !== null) {
    periods.set(normalisePeriods(stored.settings.periods, DEFAULT_MA_PERIODS));
    cancelOnReclaim.set(stored.settings.cancelOnReclaim);
    homeTab.set(stored.settings.homeTab);
  }
  for (const favorite of favorites()) rememberName(favorite.code, favorite.name);

  const codes = [...new Set([...favorites().map((item) => item.code), ...dividendList().map((item) => item.code)])];
  const restored = await services.symbol.restore(codes);
  summaries.set(restored);
  for (const code of Object.keys(restored)) {
    const summary = restored[code];
    if (summary !== undefined) rememberName(code, summary.name);
  }

  hydrated.set(true);
  for (const favorite of favorites()) void loadSymbol(favorite.code);
  loadDividends();
}

/* ------------------------------------------------------------------ */
/* 拉数据                                                              */
/* ------------------------------------------------------------------ */

/** 拉一只股票的日线；`force` 忽略「这次已经拉过」。 */
export async function loadSymbol(code: string, force = false): Promise<void> {
  const parsed = parseSymbolCode(code);
  if (parsed === null) return;
  const symbol = parsed.value;
  if (!force && (snapshots()[symbol] !== undefined || pending()[symbol] === true)) return;

  pending.update((map) => ({ ...map, [symbol]: true }));
  failures.update((map) => ({ ...map, [symbol]: "" }));
  try {
    const { snapshot, summary } = await services.symbol.load(symbol, currentSettings(), summaries()[symbol]);
    snapshots.update((map) => ({ ...map, [symbol]: snapshot }));
    summaries.update((map) => ({ ...map, [symbol]: summary }));

    if (summary.name !== "") {
      rememberName(symbol, summary.name);
      const before = favorites();
      const next = before.map((item) => (item.code === symbol && item.name !== summary.name ? { ...item, name: summary.name } : item));
      if (next.some((item, index) => item !== before[index])) {
        favorites.set(next);
        await settingsStore.writeFavorites(next);
      }
    }
  } catch (error) {
    // 失败不清屏：缓存还在，屏幕上继续显示上次的数，只把原因记下来。
    failures.update((map) => ({ ...map, [symbol]: error instanceof Error ? error.message : String(error) }));
  } finally {
    pending.update((map) => ({ ...map, [symbol]: false }));
  }
}

/** 三只一起拉，免得二十多只把接口打满。 */
const quarterlyQueue: string[] = [];
let quarterlyRunning = 0;

function pumpQuarterly(): void {
  while (quarterlyRunning < 3 && quarterlyQueue.length > 0) {
    const code = quarterlyQueue.shift()!;
    quarterlyRunning += 1;
    void loadQuarterly(code).finally(() => {
      quarterlyRunning -= 1;
      pumpQuarterly();
    });
  }
}

export function queueQuarterly(code: string): void {
  if (quarterly()[code] !== undefined || quarterlyPending()[code] === true) return;
  if (quarterlyQueue.includes(code)) return;
  quarterlyQueue.push(code);
  pumpQuarterly();
}

/** 拉一只股票的季线。 */
export async function loadQuarterly(code: string, force = false): Promise<void> {
  const parsed = parseSymbolCode(code);
  if (parsed === null) return;
  const symbol = parsed.value;
  if (!force && (quarterly()[symbol] !== undefined || quarterlyPending()[symbol] === true)) return;

  quarterlyPending.update((map) => ({ ...map, [symbol]: true }));
  quarterlyFailures.update((map) => ({ ...map, [symbol]: "" }));
  try {
    const { snapshot, summary } = await services.dividend.load(symbol, summaries()[symbol]);
    quarterly.update((map) => ({ ...map, [symbol]: snapshot }));
    summaries.update((map) => ({ ...map, [symbol]: summary }));
  } catch (error) {
    quarterlyFailures.update((map) => ({ ...map, [symbol]: error instanceof Error ? error.message : String(error) }));
  } finally {
    quarterlyPending.update((map) => ({ ...map, [symbol]: false }));
  }
}

/** 清单里的每一只：有缓存也照样重拉，缓存是用来先画出来的。 */
export function loadDividends(force = false): void {
  for (const entry of dividendList()) {
    if (force) {
      void loadQuarterly(entry.code, true);
      continue;
    }
    queueQuarterly(entry.code);
  }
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

/** 加进自选：先拉一次，拿到名字再用它。 */
export async function addFavorite(input: string): Promise<AddResult> {
  const parsed = parseSymbolCode(input);
  if (parsed === null) return { ok: false, code: "", reason: "先填一个代码，比如 600036" };
  const code = parsed.value;
  if (isFavorite(code)) return { ok: false, code, reason: `${code} 已经在收藏里了` };

  await loadSymbol(code);
  const failure = failures()[code] ?? "";
  if (failure !== "") return { ok: false, code, reason: failure };

  const next = [...favorites(), { code, name: nameOf(code) }];
  favorites.set(next);
  await settingsStore.writeFavorites(next);
  return { ok: true, code };
}

/** 加进红利清单：先拉季线，拿不到就不加。 */
export async function addDividend(input: string): Promise<AddResult> {
  const parsed = parseSymbolCode(input);
  if (parsed === null) return { ok: false, code: "", reason: "先填一个代码" };
  const code = parsed.value;
  if (dividendList().some((item) => item.code === code)) return { ok: false, code, reason: `${code} 已经在清单里了` };

  await loadQuarterly(code);
  const failure = quarterlyFailures()[code] ?? "";
  if (failure !== "") return { ok: false, code, reason: failure };

  const next = [...dividendList(), { code, name: nameOf(code) }];
  dividendList.set(next);
  await settingsStore.writeDividends(next);
  return { ok: true, code };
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
