import { expect, test } from "nsh/test";
import type { Bar } from "../domain/bar";
import type { QuarterBar } from "../domain/quarterly";
import type { MarketSnapshot, QuarterlySnapshot, Settings, SymbolSummary } from "./dto";
import { resolveDividendState, resolveName, resolveSymbolState } from "./resolve";
import { changeFromBars, mergeQuarter, summarise } from "./summarise";

/** 一串 bar：收盘按给的数，高低各让 0.1。 */
function bars(closes: number[]): Bar[] {
  return closes.map((close, i) => ({
    date: `2026-02-${String(i + 1).padStart(2, "0")}`,
    open: close,
    high: close + 0.1,
    low: close - 0.1,
    close,
  }));
}

const SETTINGS: Settings = { periods: [3], cancelOnReclaim: true, homeTab: "watch" };

function snapshot(overrides: Partial<MarketSnapshot> = {}): MarketSnapshot {
  const list = bars([10, 10, 10, 9.8, 9.5]);
  return {
    code: "601288",
    name: "农业银行",
    quote: { name: "农业银行", price: 9.5, changePercent: -3.06, mainNet: -1200, mainNetRatio: -1.2 },
    bars: list,
    firstDate: list[0]!.date,
    lastDate: list[list.length - 1]!.date,
    adjust: "qfq",
    loadedAt: "09:31:00",
    ...overrides,
  };
}

function quarters(closes: number[]): QuarterBar[] {
  return closes.map((close, i) => {
    const year = 2024 + Math.floor(i / 4);
    const quarter = (i % 4) + 1;
    return { label: `${year}Q${quarter}`, year, quarter, open: close, high: close, low: close, close };
  });
}

function previousSummary(overrides: Partial<SymbolSummary> = {}): SymbolSummary {
  return {
    code: "601288",
    name: "农业银行",
    price: 9.7,
    changePercent: 1.25,
    mainNet: 500,
    mainNetRatio: 0.4,
    firstDate: "2026-02-01",
    lastDate: "2026-02-05",
    loadedAt: "15:00:00",
    fetchedAt: 1000,
    periods: [3],
    ma: [],
    quarter: null,
    signals: [],
    signalTotal: 0,
    bars: bars([10, 10, 10]),
    ...overrides,
  };
}

test("summarise: one analysis per configured period and the signals of the window", () => {
  const summary = summarise(snapshot(), SETTINGS);
  expect(summary.ma).toHaveLength(1);
  expect(summary.ma[0]!.ma).toBe(3);
  // 10,10,10,9.8,9.5 对 MA3：9.8 破线预警，9.5 跌破 9.7 的低点，确认
  expect(summary.ma[0]!.phase).toBe("confirmed");
  expect(summary.periods).toEqual([3]);
  expect(summary.signalTotal).toBe(1);
  expect(summary.signals).toHaveLength(1);
  expect(summary.signals[0]!.ma).toBe(3);
});

test("summarise: the quote's own price and change win", () => {
  const summary = summarise(snapshot(), SETTINGS);
  expect(summary.price).toBe(9.5);
  expect(summary.changePercent).toBe(-3.06);
});

test("summarise: no quote falls back to the bars, then to the last summary", () => {
  const derived = summarise(snapshot({ quote: null }), SETTINGS);
  // 9.8 -> 9.5 就是 -3.06%
  expect(Math.round((derived.changePercent ?? 0) * 100) / 100).toBe(-3.06);

  const flat = summarise(snapshot({ quote: null, bars: bars([10]) }), SETTINGS, previousSummary());
  expect(flat.changePercent).toBe(1.25);
  expect(flat.mainNet).toBe(500);
  expect(flat.price).toBe(10);
});

test("summarise: a nameless response keeps the name we already had", () => {
  const summary = summarise(snapshot({ name: "" }), SETTINGS, previousSummary());
  expect(summary.name).toBe("农业银行");
});

test("summarise: a fresh response without a previous one leaves the name empty", () => {
  expect(summarise(snapshot({ name: "" }), SETTINGS).name).toBe("");
});

test("changeFromBars: the last two closes, or nothing", () => {
  expect(changeFromBars(bars([10, 11]))).toBe(10);
  expect(changeFromBars(bars([10]))).toBeNull();
  expect(changeFromBars(bars([0, 11]))).toBeNull();
});

test("mergeQuarter: the quarter and the price change, the rest stays", () => {
  const previous = previousSummary();
  const quarterly: QuarterlySnapshot = {
    code: "601288",
    quarters: quarters([10, 10, 10, 10, 10, 10, 10, 10, 10, 8]),
    lastDate: "2024-12-31",
    loadedAt: "15:01:00",
  };
  const merged = mergeQuarter(previous, quarterly);
  expect(merged.quarter?.lastQuarter).toBe("2026Q2");
  expect(Math.round((merged.quarter?.ma ?? 0) * 1000) / 1000).toBe(9.8);
  expect(merged.price).toBe(8);
  expect(merged.loadedAt).toBe("15:01:00");
  expect(merged.changePercent).toBe(previous.changePercent);
  expect(merged.ma).toEqual(previous.ma);
  expect(merged.bars).toEqual(previous.bars);
});

test("mergeQuarter: with nothing stored it still yields a usable summary", () => {
  const merged = mergeQuarter(undefined, {
    code: "600900",
    quarters: quarters([5, 5, 5]),
    lastDate: "2024-03-31",
    loadedAt: "15:00:00",
  });
  expect(merged.code).toBe("600900");
  expect(merged.quarter?.ma).toBeNull();
  expect(merged.bars).toEqual([]);
});

test("resolveName: interface name first, code only as the last resort", () => {
  expect(resolveName({ code: "601288", known: "农业银行", favoriteName: "农行", cachedName: "x" })).toBe("农业银行");
  expect(resolveName({ code: "601288", favoriteName: "农行" })).toBe("农行");
  expect(resolveName({ code: "601288", cachedName: "农业银行" })).toBe("农业银行");
  expect(resolveName({ code: "601288", dividendName: "农业银行" })).toBe("农业银行");
  expect(resolveName({ code: "601288" })).toBe("601288");
  // 名字被写成代码的那些坏数据，不能当名字用
  expect(resolveName({ code: "601288", cachedName: "601288" })).toBe("601288");
  expect(resolveName({ code: "601288", known: "", favoriteName: "农行" })).toBe("农行");
});

test("resolveSymbolState: cached numbers are shown while the network has not answered", () => {
  const state = resolveSymbolState({
    code: "601288",
    name: "农业银行",
    cached: previousSummary(),
    settings: SETTINGS,
    pending: true,
    error: false,
  });
  expect(state.fromCache).toBe(true);
  expect(state.loading).toBe(false);
  expect(state.price).toBe(9.7);
  expect(state.changePercent).toBe(1.25);
  expect(state.failed).toBe(false);
});

test("resolveSymbolState: live data wins over the cache", () => {
  const state = resolveSymbolState({
    code: "601288",
    name: "农业银行",
    cached: previousSummary(),
    live: snapshot(),
    settings: SETTINGS,
    pending: false,
    error: false,
  });
  expect(state.fromCache).toBe(false);
  expect(state.price).toBe(9.5);
  expect(state.loadedAt).toBe("09:31:00");
  // 摘要按同一份数据算过，均线直接用它，不用每次重算
  expect(state.ma).toEqual(previousSummary().ma);
});

test("resolveSymbolState: a failed refresh keeps the cached numbers and says so", () => {
  const state = resolveSymbolState({
    code: "601288",
    name: "农业银行",
    cached: previousSummary(),
    settings: SETTINGS,
    pending: false,
    error: true,
  });
  expect(state.failed).toBe(true);
  expect(state.fromCache).toBe(true);
  expect(state.price).toBe(9.7);
});

test("resolveSymbolState: nothing cached and nothing live is a real wait", () => {
  const state = resolveSymbolState({
    code: "601288",
    name: "农业银行",
    settings: SETTINGS,
    pending: true,
    error: false,
  });
  expect(state.loading).toBe(true);
  expect(state.fromCache).toBe(false);
  expect(state.price).toBeNull();
});

test("resolveSymbolState: a changed MA setting recomputes from the cached bars", () => {
  const state = resolveSymbolState({
    code: "601288",
    name: "农业银行",
    cached: previousSummary({ periods: [10], bars: bars([10, 10, 10, 9.8, 9.5]) }),
    settings: { ...SETTINGS, periods: [3] },
    pending: false,
    error: false,
  });
  expect(state.ma).toHaveLength(1);
  expect(state.ma[0]!.ma).toBe(3);
});

test("resolveDividendState: live quarters give the deviation, cache gives the last one", () => {
  const live = resolveDividendState({
    code: "601288",
    name: "农业银行",
    live: { code: "601288", quarters: quarters([10, 10, 10, 10, 10, 10, 10, 10, 10, 8]), lastDate: "", loadedAt: "" },
    pending: false,
    error: false,
  });
  expect(live.fromCache).toBe(false);
  expect(Math.round((live.deviation ?? 0) * 100) / 100).toBe(-18.37);

  const cached = resolveDividendState({
    code: "601288",
    name: "农业银行",
    cached: previousSummary({ quarter: { ma: 9.8, deviation: -18.37, lastQuarter: "2024Q4" } }),
    pending: false,
    error: false,
  });
  expect(cached.fromCache).toBe(true);
  expect(cached.quarter).toBe("2024Q4");
  expect(cached.deviation).toBe(-18.37);
});
