/**
 * 批量导入用的纯辅助：并发跑一批任务，以及从粘贴的列表里挑出新的。
 *
 * 循环本身放在应用层而不是组件里，是因为「已经有的跳过」「一只失败不影响别的」
 * 这类规则值得被测住。
 */

import type { WatchlistEntry } from "../domain/watchlist";

export interface ImportProgress {
  done: number;
  total: number;
}

export interface ImportFailure {
  code: string;
  reason: string;
}

/** 一次导入的结果：新加入的、粘贴里本来就在池子里的、没取到日线的。 */
export interface ImportReport {
  added: WatchlistEntry[];
  existing: WatchlistEntry[];
  failed: ImportFailure[];
}

/**
 * 同时跑 `limit` 个，结果按输入顺序回来。
 *
 * 一个 worker 抛错不会把别的丢掉：等所有任务收尾，再把第一个错误抛出去。
 * 批量导入里 worker 自己接住错误、换成一条失败记录，所以整批不会因为一只票停下。
 */
export async function runPool<T, R>(
  items: readonly T[],
  worker: (item: T, index: number) => Promise<R>,
  limit = 3,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let firstError: unknown = null;
  let cursor = 0;
  const runners = Math.max(1, Math.min(limit, items.length));

  await Promise.all(
    Array.from({ length: runners }, async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        try {
          results[index] = await worker(items[index]!, index);
        } catch (error) {
          if (firstError === null) firstError = error;
        }
      }
    }),
  );

  if (firstError !== null) throw firstError;
  return results;
}

/** 粘贴进来的代码里，去掉池子里已经有的那些。 */
export function onlyNewCodes(codes: readonly string[], existing: readonly string[]): string[] {
  const known = new Set(existing);
  return codes.filter((code) => !known.has(code));
}
