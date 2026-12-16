/**
 * 盯盘清单：自选和季 K 买点由用户维护，但「哪些代码在跟」「名字怎么改」「怎么加/删」
 * 是领域规则，不依赖界面和存储。
 */

export interface WatchlistEntry {
  code: string;
  name: string;
}

export interface Watchlists {
  favorites: WatchlistEntry[];
  dividends: WatchlistEntry[];
}

/**
 * 把几份带 `code` 的清单合成一份不重复的代码清单，顺序按第一次出现。
 *
 * 自选和季 K 买点只是两份视图清单，行情更新看的是合起来的全部代码；
 * 一只股票在不在自选里，不影响它该不该更新数据。
 */
export function trackedCodesOf(...groups: readonly (readonly { code: string }[])[]): string[] {
  const seen = new Set<string>();
  const codes: string[] = [];
  for (const group of groups) {
    for (const item of group) {
      if (seen.has(item.code)) continue;
      seen.add(item.code);
      codes.push(item.code);
    }
  }
  return codes;
}

/** 追加一条；已经存在同一个代码时保持原样（返回 null）。 */
export function withEntry(
  list: readonly WatchlistEntry[],
  entry: WatchlistEntry,
): WatchlistEntry[] | null {
  if (list.some((item) => item.code === entry.code)) return null;
  return [...list, entry];
}

/** 去掉一个代码；本来就没有时返回 null。 */
export function withoutCode(list: readonly WatchlistEntry[], code: string): WatchlistEntry[] | null {
  const next = list.filter((item) => item.code !== code);
  return next.length === list.length ? null : next;
}

/** 更新一只股票的中文名；没有变化时返回 null。 */
export function renameCode(
  list: readonly WatchlistEntry[],
  code: string,
  name: string,
): WatchlistEntry[] | null {
  if (name === "" || name === code) return null;
  let changed = false;
  const next = list.map((item) => {
    if (item.code !== code || item.name === name) return item;
    changed = true;
    return { ...item, name };
  });
  return changed ? next : null;
}
