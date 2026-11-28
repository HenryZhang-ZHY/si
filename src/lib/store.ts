import { signal, Storage } from "nsh";
import { fetchMarket, fetchQuarterly, type MarketSnapshot, type QuarterlySnapshot } from "./market";
import { DEFAULT_PERIODS } from "./params";

/** A symbol the user keeps on the home screen. */
export interface Favorite {
  code: string;
  name: string;
}

/** What the app is showing: the list, or one symbol. */
export type Route = { name: "home" } | { name: "symbol"; code: string };

const FAVORITES_KEY = "ma.favorites.v1";
const PERIODS_KEY = "ma.periods.v1";
const CANCEL_KEY = "ma.cancelReclaim.v1";

/** The app starts with one symbol so a fresh install is not empty. */
const SEED: Favorite[] = [{ code: "601288", name: "农业银行" }];

export const favorites = signal<Favorite[]>([...SEED]);
export const periods = signal<number[]>([...DEFAULT_PERIODS]);
export const cancelOnReclaim = signal(true);

/** Loaded snapshots by code: the home list and the symbol page share them. */
export const snapshots = signal<Record<string, MarketSnapshot>>({});
/** Codes with a request in flight. */
export const pending = signal<Record<string, boolean>>({});
/** The last failure of a code, empty when it loaded. */
export const failures = signal<Record<string, string>>({});
/** Favourites and settings have been read from storage. */
export const hydrated = signal(false);

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Reads the stored favourites and settings, then loads every favourite. */
export async function hydrate(): Promise<void> {
  if (hydrated()) return;
  try {
    const stored = await Storage.getItem(FAVORITES_KEY);
    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        const list = parsed.filter(
          (item): item is Favorite =>
            typeof item === "object" && item !== null && typeof (item as Favorite).code === "string",
        );
        favorites.set(list.length > 0 ? list : [...SEED]);
      }
    }
    const storedPeriods = await Storage.getItem(PERIODS_KEY);
    if (storedPeriods !== null) {
      const parsed: unknown = JSON.parse(storedPeriods);
      if (Array.isArray(parsed)) {
        const list = parsed.filter((value): value is number => typeof value === "number");
        if (list.length > 0) periods.set(list);
      }
    }
    const storedCancel = await Storage.getItem(CANCEL_KEY);
    if (storedCancel !== null) cancelOnReclaim.set(storedCancel !== "0");
    const storedDividends = await Storage.getItem(DIVIDEND_KEY);
    if (storedDividends !== null) {
      const parsed: unknown = JSON.parse(storedDividends);
      if (Array.isArray(parsed)) {
        const list = parsed.filter(
          (item): item is DividendEntry =>
            typeof item === "object" && item !== null && typeof (item as DividendEntry).code === "string",
        );
        if (list.length > 0) dividendList.set(list);
      }
    }
    const storedTab = await Storage.getItem(TAB_KEY);
    if (storedTab === "dividend" || storedTab === "watch") homeTab.set(storedTab);
  } catch {
    // a broken store is not worth failing the app over: the defaults stand
  }
  hydrated.set(true);
  for (const favorite of favorites()) void loadSymbol(favorite.code);
  loadDividends();
}

async function persist(key: string, value: string): Promise<void> {
  try {
    await Storage.setItem(key, value);
  } catch {
    // storage full or refused: the app keeps working in memory
  }
}

function saveFavorites(): void {
  void persist(FAVORITES_KEY, JSON.stringify(favorites()));
}

/** Fetches a symbol unless it is already loaded or loading. */
export async function loadSymbol(code: string, force = false): Promise<void> {
  const symbol = code.trim();
  if (symbol === "") return;
  if (!force && (snapshots()[symbol] !== undefined || pending()[symbol] === true)) return;

  pending.update((map) => ({ ...map, [symbol]: true }));
  failures.update((map) => ({ ...map, [symbol]: "" }));
  try {
    const snapshot = await fetchMarket(symbol);
    snapshots.update((map) => ({ ...map, [symbol]: snapshot }));
    if (snapshot.name !== "") {
      favorites.update((list) =>
        list.some((favorite) => favorite.code === symbol && favorite.name !== snapshot.name)
          ? list.map((favorite) => (favorite.code === symbol ? { ...favorite, name: snapshot.name } : favorite))
          : list,
      );
    }
  } catch (error) {
    failures.update((map) => ({ ...map, [symbol]: messageOf(error) }));
  } finally {
    pending.update((map) => ({ ...map, [symbol]: false }));
  }
}

/** Adds a symbol to the home list, loading it first for its name. */
export async function addFavorite(input: string): Promise<{ ok: boolean; code: string; reason?: string }> {
  const code = input.trim();
  if (code === "") return { ok: false, code, reason: "先填一个代码，比如 600036" };
  if (favorites().some((favorite) => favorite.code === code)) {
    return { ok: false, code, reason: `${code} 已经在收藏里了` };
  }
  await loadSymbol(code);
  const failure = failures()[code];
  if (failure !== undefined && failure !== "") return { ok: false, code, reason: failure };

  const name = snapshots()[code]?.name ?? code;
  favorites.update((list) => [...list, { code, name }]);
  saveFavorites();
  return { ok: true, code };
}

export function removeFavorite(code: string): void {
  favorites.update((list) => list.filter((favorite) => favorite.code !== code));
  saveFavorites();
}

export function isFavorite(code: string): boolean {
  return favorites().some((favorite) => favorite.code === code);
}

/** Adds the symbol when it is not a favourite yet, removes it otherwise. */
export function toggleFavorite(code: string): void {
  if (isFavorite(code)) {
    removeFavorite(code);
    return;
  }
  const name = snapshots()[code]?.name ?? code;
  favorites.update((list) => [...list, { code, name }]);
  saveFavorites();
}

export function setPeriods(next: number[]): void {
  periods.set(next);
  void persist(PERIODS_KEY, JSON.stringify(next));
}

export function setCancelOnReclaim(next: boolean): void {
  cancelOnReclaim.set(next);
  void persist(CANCEL_KEY, next ? "1" : "0");
}

/* ------------------------------------------------------------------ */
/* 季 K MA10：红利股买点                                                */
/* ------------------------------------------------------------------ */

/** One symbol on the dividend screen. */
export interface DividendEntry {
  code: string;
  name: string;
}

const DIVIDEND_KEY = "ma.dividend.v1";
const TAB_KEY = "ma.homeTab.v1";

/** Common A-share dividend payers; the list is the app's, not a rating. */
export const DIVIDEND_SEED: DividendEntry[] = [
  { code: "601288", name: "农业银行" },
  { code: "601398", name: "工商银行" },
  { code: "601939", name: "建设银行" },
  { code: "601988", name: "中国银行" },
  { code: "600036", name: "招商银行" },
  { code: "601166", name: "兴业银行" },
  { code: "600900", name: "长江电力" },
  { code: "600886", name: "国投电力" },
  { code: "601985", name: "中国核电" },
  { code: "601088", name: "中国神华" },
  { code: "601225", name: "陕西煤业" },
  { code: "600188", name: "兖矿能源" },
  { code: "600028", name: "中国石化" },
  { code: "601857", name: "中国石油" },
  { code: "600377", name: "宁沪高速" },
  { code: "601006", name: "大秦铁路" },
  { code: "600018", name: "上港集团" },
  { code: "000651", name: "格力电器" },
  { code: "000333", name: "美的集团" },
  { code: "600690", name: "海尔智家" },
  { code: "601318", name: "中国平安" },
  { code: "600519", name: "贵州茅台" },
];

export const dividendList = signal<DividendEntry[]>([...DIVIDEND_SEED]);
export const quarterly = signal<Record<string, QuarterlySnapshot>>({});
export const quarterlyPending = signal<Record<string, boolean>>({});
export const quarterlyFailures = signal<Record<string, string>>({});
/** Which list the home screen shows. */
export const homeTab = signal<"watch" | "dividend">("watch");

function saveDividends(): void {
  void persist(DIVIDEND_KEY, JSON.stringify(dividendList()));
}

/** Loads one symbol's quarters unless they are here or on their way. */
export async function loadQuarterly(code: string, force = false): Promise<void> {
  const symbol = code.trim();
  if (symbol === "") return;
  if (!force && (quarterly()[symbol] !== undefined || quarterlyPending()[symbol] === true)) return;
  quarterlyPending.update((map) => ({ ...map, [symbol]: true }));
  quarterlyFailures.update((map) => ({ ...map, [symbol]: "" }));
  try {
    const snapshot = await fetchQuarterly(symbol);
    quarterly.update((map) => ({ ...map, [symbol]: snapshot }));
  } catch (error) {
    quarterlyFailures.update((map) => ({ ...map, [symbol]: messageOf(error) }));
  } finally {
    quarterlyPending.update((map) => ({ ...map, [symbol]: false }));
  }
}

/** Three requests at a time, so a long list does not flood the provider. */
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

/** Asks for every symbol of the dividend list that is not loaded yet. */
export function loadDividends(force = false): void {
  for (const entry of dividendList()) {
    if (force) {
      void loadQuarterly(entry.code, true);
      continue;
    }
    queueQuarterly(entry.code);
  }
}

export async function addDividend(input: string): Promise<{ ok: boolean; code: string; reason?: string }> {
  const code = input.trim();
  if (code === "") return { ok: false, code, reason: "先填一个代码" };
  if (dividendList().some((entry) => entry.code === code)) {
    return { ok: false, code, reason: `${code} 已经在清单里了` };
  }
  await loadQuarterly(code);
  const failure = quarterlyFailures()[code];
  if (failure !== undefined && failure !== "") return { ok: false, code, reason: failure };
  const name = snapshots()[code]?.name ?? quarterly()[code]?.code ?? code;
  dividendList.update((list) => [...list, { code, name }]);
  saveDividends();
  return { ok: true, code };
}

export function removeDividend(code: string): void {
  dividendList.update((list) => list.filter((entry) => entry.code !== code));
  saveDividends();
}

export function setHomeTab(tab: "watch" | "dividend"): void {
  homeTab.set(tab);
  void persist(TAB_KEY, tab);
}