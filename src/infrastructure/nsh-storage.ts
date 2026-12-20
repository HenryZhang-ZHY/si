import { Storage } from "nsh";
import type { Settings, SymbolSummary } from "../application/dto";
import type {
  PoolRepository,
  SettingsRepository,
  SummaryRepository,
} from "../application/ports";
import type { WatchlistEntry } from "../domain/watchlist";
import { mergeLegacyLists } from "../domain/watchlist";
import { DEFAULT_MA_PERIODS, normalisePeriods } from "../domain/ma-periods";

/**
 * NSH `Storage` 的适配器：键名、JSON、版本和「存的东西坏了怎么办」都只在这里。
 *
 * 值只能是字符串，单应用上限 5 MB；一只股票的摘要约 15 KB，十几只很宽松。
 */

const POOL_KEY = "ma.pool.v1";
/** 0.7.0 的两张旧清单：升级时并进池子，然后删掉。 */
const FAVORITES_KEY = "ma.favorites.v1";
const DIVIDEND_KEY = "ma.dividend.v1";
const PERIODS_KEY = "ma.periods.v1";
const CANCEL_KEY = "ma.cancelReclaim.v1";
const TAB_KEY = "ma.homeTab.v1";
const SUMMARY_PREFIX = "ma.cache.v2.";
const SUMMARY_VERSION = 2;

async function readJson(key: string): Promise<unknown> {
  try {
    const raw = await Storage.getItem(key);
    if (typeof raw !== "string" || raw === "") return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<boolean> {
  try {
    await Storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // 配额满或存储被拒：页面继续用内存里的数据
    return false;
  }
}

/** 删掉一个旧键；本来就没有就不动它。 */
async function dropKey(key: string): Promise<void> {
  try {
    if ((await Storage.getItem(key)) !== null) await Storage.removeItem(key);
  } catch {
    // 删不掉就留着，下次读到池子仍以池子为准
  }
}

/** 开关和 tab 存的是裸字符串，不是 JSON。 */
async function readRaw(key: string): Promise<string | null> {
  try {
    const raw = await Storage.getItem(key);
    return typeof raw === "string" && raw !== "" ? raw : null;
  } catch {
    return null;
  }
}

async function writeRaw(key: string, value: string): Promise<void> {
  try {
    await Storage.setItem(key, value);
  } catch {
    // 同上
  }
}

function toEntryList(value: unknown): WatchlistEntry[] {
  if (!Array.isArray(value)) return [];
  const list: WatchlistEntry[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const entry = item as Partial<WatchlistEntry>;
    if (typeof entry.code !== "string" || entry.code === "") continue;
    if (list.some((known) => known.code === entry.code)) continue;
    list.push({ code: entry.code, name: typeof entry.name === "string" ? entry.name : entry.code });
  }
  return list;
}

/** 存下来的摘要：版本对、代码对、字段齐，才算数。 */
function parseSummary(raw: unknown, code: string): SymbolSummary | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Partial<SymbolSummary> & { version?: number };
  if (record.version !== SUMMARY_VERSION) return null;
  if (record.code !== code) return null;
  if (typeof record.lastDate !== "string" || !Array.isArray(record.ma) || !Array.isArray(record.bars)) return null;
  return record as SymbolSummary;
}

/** 摘要缓存：一个代码一个键，落了盘的下次打开先画出来。 */
export function createSummaryRepository(): SummaryRepository {
  return {
    async readMany(codes) {
      const out: Record<string, SymbolSummary> = {};
      for (const code of codes) {
        const parsed = parseSummary(await readJson(SUMMARY_PREFIX + code), code);
        if (parsed !== null) out[code] = parsed;
      }
      return out;
    },
    async write(summary) {
      await writeJson(SUMMARY_PREFIX + summary.code, { ...summary, version: SUMMARY_VERSION });
    },
  };
}

/**
 * 股票池。
 *
 * 读到 `ma.pool.v1` 就用它；没有就合并 0.7.0 的两张旧清单（自选在前，按代码去重，
 * 名字保留），写进池子后再删旧键。写池子失败时旧键留着，下次再迁。
 */
export function createPoolRepository(): PoolRepository {
  async function load(): Promise<WatchlistEntry[]> {
    const stored = await readJson(POOL_KEY);
    if (Array.isArray(stored)) {
      const pool = toEntryList(stored);
      await dropKey(FAVORITES_KEY);
      await dropKey(DIVIDEND_KEY);
      return pool;
    }
    const favorites = toEntryList(await readJson(FAVORITES_KEY));
    const dividends = toEntryList(await readJson(DIVIDEND_KEY));
    const pool = mergeLegacyLists(favorites, dividends);
    if (await writeJson(POOL_KEY, pool)) {
      await dropKey(FAVORITES_KEY);
      await dropKey(DIVIDEND_KEY);
    }
    return pool;
  }

  return {
    read() {
      return load();
    },
    async write(list) {
      await writeJson(POOL_KEY, list);
    },
  };
}

/** 设置与界面偏好。 */
export function createSettingsRepository(): SettingsRepository {
  return {
    async read(): Promise<Settings> {
      const [periods, cancel, tab] = await Promise.all([
        readJson(PERIODS_KEY),
        readRaw(CANCEL_KEY),
        readRaw(TAB_KEY),
      ]);
      const storedPeriods = Array.isArray(periods)
        ? normalisePeriods(periods.filter((value): value is number => typeof value === "number"), [])
        : [];
      return {
        periods: storedPeriods.length > 0 ? storedPeriods : [...DEFAULT_MA_PERIODS],
        cancelOnReclaim: cancel === null ? true : cancel !== "0",
        homeTab: tab === "dividend" ? "dividend" : "watch",
      };
    },
    async write(settings) {
      await Promise.all([
        writeJson(PERIODS_KEY, settings.periods),
        writeRaw(CANCEL_KEY, settings.cancelOnReclaim ? "1" : "0"),
        writeRaw(TAB_KEY, settings.homeTab),
      ]);
    },
  };
}
