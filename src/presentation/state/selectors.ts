import { resolveName } from "../../domain/symbol-name";
import { resolveDividendState, resolveSymbolState, type DividendState, type SymbolState } from "./view-models";
import {
  cancelOnReclaim,
  failures,
  names,
  pending,
  periods,
  pool,
  quarterly,
  quarterlyFailures,
  quarterlyPending,
  snapshots,
  summaries,
} from "./store";

/** 名字按可信度取：接口 > 池子 > 缓存，最后才退回代码。 */
export function nameOf(code: string): string {
  return resolveName({
    code,
    known: names()[code],
    poolName: pool().find((item) => item.code === code)?.name,
    cachedName: summaries()[code]?.name,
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
    settings: {
      periods: periods(),
      cancelOnReclaim: cancelOnReclaim(),
    },
    pending: pending()[code] === true,
    error: error !== "",
  });
}

/** 季 K 买点的一行。 */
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
