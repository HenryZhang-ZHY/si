/**
 * 股票池：自选屏和季 K 买点屏共用的一份成员名单，由用户维护。
 *
 * 「哪些代码在池子里」「名字怎么改」「怎么加/删」是领域规则，不依赖界面和存储。
 * 两张屏各自看自己的规则，但成员关系只有这一份。
 */

export interface WatchlistEntry {
  code: string;
  name: string;
}

/** 池子是一份有序名单，顺序就是导入顺序。 */
export type Pool = WatchlistEntry[];

function isNamed(entry: WatchlistEntry): boolean {
  return entry.name !== "" && entry.name !== entry.code;
}

/**
 * 把 0.7.0 的两张旧清单（自选在前、季 K 买点在后）合成一份池子。
 *
 * 顺序按第一次出现；同一个代码只留一条，名字取第一个真名（不是空串、也不是代码本身）。
 */
export function mergeLegacyLists(
  favorites: readonly WatchlistEntry[],
  dividends: readonly WatchlistEntry[],
): Pool {
  const merged: Pool = [];
  const index = new Map<string, number>();
  for (const source of [favorites, dividends]) {
    for (const entry of source) {
      const found = index.get(entry.code);
      if (found === undefined) {
        index.set(entry.code, merged.length);
        merged.push({ code: entry.code, name: entry.name });
        continue;
      }
      const known = merged[found]!;
      if (!isNamed(known) && isNamed(entry)) {
        merged[found] = { code: entry.code, name: entry.name };
      }
    }
  }
  return merged;
}

/** 追加一条；池子里已经有同一个代码时保持原样（返回 null）。 */
export function withEntry(list: readonly WatchlistEntry[], entry: WatchlistEntry): Pool | null {
  if (list.some((item) => item.code === entry.code)) return null;
  return [...list, entry];
}

/** 去掉一个代码；本来就没有时返回 null。 */
export function withoutCode(list: readonly WatchlistEntry[], code: string): Pool | null {
  const next = list.filter((item) => item.code !== code);
  return next.length === list.length ? null : next;
}

/** 一次去掉多个代码；一个都没少时返回 null。 */
export function withoutCodes(list: readonly WatchlistEntry[], codes: readonly string[]): Pool | null {
  const drop = new Set(codes);
  if (drop.size === 0) return null;
  const next = list.filter((item) => !drop.has(item.code));
  return next.length === list.length ? null : next;
}

/** 更新一只股票的中文名；没有变化时返回 null。 */
export function renameCode(
  list: readonly WatchlistEntry[],
  code: string,
  name: string,
): Pool | null {
  if (name === "" || name === code) return null;
  let changed = false;
  const next = list.map((item) => {
    if (item.code !== code || item.name === name) return item;
    changed = true;
    return { ...item, name };
  });
  return changed ? next : null;
}
