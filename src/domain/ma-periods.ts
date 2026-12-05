/**
 * 均线天数：一条均线看多少根 bar。
 *
 * 规则只有一条：2–500 之间的整数，最多 6 条，从小到大。解析、增删都走这里，
 * 免得「能加几条」「重复算不算」散在几个文件里各写一遍。
 */

export const MA_PERIOD_MIN = 2;
export const MA_PERIOD_MAX = 500;
export const MA_PERIOD_LIMIT = 6;

/** 新装 app 时看的四条线。 */
export const DEFAULT_MA_PERIODS: readonly number[] = [10, 20, 50, 200];

/** 一个天数算不算合法。 */
export function isValidPeriod(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MA_PERIOD_MIN && value <= MA_PERIOD_MAX;
}

/** 过滤、去重、排序、截断；空结果回落到兜底那一组。 */
export function normalisePeriods(values: readonly unknown[], fallback: readonly number[] = DEFAULT_MA_PERIODS): number[] {
  const seen = new Set<number>();
  for (const value of values) {
    if (isValidPeriod(value)) seen.add(value);
  }
  if (seen.size === 0) return [...fallback];
  return [...seen].sort((a, b) => a - b).slice(0, MA_PERIOD_LIMIT);
}

/**
 * 读用户输入的几个天数：逗号、空格、斜杠、`|` 都算分隔。越界和重复丢掉，
 * 一个都没有就用兜底那一组。
 */
export function parsePeriods(text: string, fallback: readonly number[] = DEFAULT_MA_PERIODS): number[] {
  const pieces: number[] = [];
  for (const piece of text.split(/[^0-9]+/)) {
    if (piece === "") continue;
    const value = Number.parseInt(piece, 10);
    if (Number.isFinite(value)) pieces.push(value);
  }
  return normalisePeriods(pieces, fallback);
}

/** 加一条；已经满了就原样返回。 */
export function withPeriod(current: readonly number[], next: number): number[] {
  if (!isValidPeriod(next)) return [...current];
  return normalisePeriods([...current, next], current);
}

/** 去掉一条；只剩一条时不动（页面总得有一条均线）。 */
export function withoutPeriod(current: readonly number[], remove: number): number[] {
  if (current.length <= 1) return [...current];
  return current.filter((value) => value !== remove);
}
