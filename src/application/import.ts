/**
 * 批量导入用的两个纯函数：并发跑一批任务，以及从粘贴的列表里挑出新的。
 *
 * 循环本身放在这里而不是组件里，是因为「已经有的跳过」「一只失败不影响别的」
 * 这类规则值得被测住。
 */

export interface ImportFailure {
  code: string;
  reason: string;
}

/** 一个都没导进去的那种失败，也要能显示原因。 */
export interface ImportReport {
  added: string[];
  failed: ImportFailure[];
  /** 已经在清单里、跳过的只数。 */
  skipped: number;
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

/** 粘贴进来的代码里，去掉清单里已经有的那些。 */
export function onlyNewCodes(codes: readonly string[], existing: readonly string[]): string[] {
  const known = new Set(existing);
  return codes.filter((code) => !known.has(code));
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
