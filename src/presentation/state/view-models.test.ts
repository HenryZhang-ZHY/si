import { expect, test } from "nsh/test";
import type { Bar } from "../../domain/bar";
import type { QuarterBar } from "../../domain/quarterly";
import type { MarketSnapshot, Settings, SymbolSummary } from "../../application/dto";
import { resolveDividendState, resolveSymbolState } from "./view-models";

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

test("resolveDividendState: a failed quarterly fetch keeps the cached deviation and still marks failed", () => {
  const failedRow = resolveDividendState({
    code: "601288",
    name: "农业银行",
    cached: previousSummary({ price: 9.8, quarter: { ma: 9.8, deviation: -18.37, lastQuarter: "2024Q4" } }),
    pending: false,
    error: true,
  });
  expect(failedRow.failed).toBe(true);
  expect(failedRow.deviation).toBe(-18.37);
  expect(failedRow.ma).toBe(9.8);
  expect(failedRow.quarter).toBe("2024Q4");
  expect(failedRow.price).toBe(9.8);
  expect(failedRow.fromCache).toBe(true);
  expect(failedRow.loading).toBe(false);
});

test("resolveDividendState: a pending refresh keeps the cached deviation instead of a loading row", () => {
  const refreshing = resolveDividendState({
    code: "601288",
    name: "农业银行",
    cached: previousSummary({ price: 9.8, quarter: { ma: 9.8, deviation: -18.37, lastQuarter: "2024Q4" } }),
    pending: true,
    error: false,
  });
  expect(refreshing.loading).toBe(false);
  expect(refreshing.failed).toBe(false);
  expect(refreshing.deviation).toBe(-18.37);
  expect(refreshing.quarter).toBe("2024Q4");
  expect(refreshing.price).toBe(9.8);
  expect(refreshing.fromCache).toBe(true);
});

test("resolveDividendState: a pending fetch with no cached quarter is a loading row with no deviation", () => {
  const waiting = resolveDividendState({
    code: "601288",
    name: "农业银行",
    pending: true,
    error: false,
  });
  expect(waiting.loading).toBe(true);
  expect(waiting.deviation).toBeNull();
  expect(waiting.ma).toBeNull();
  expect(waiting.quarter).toBeNull();

  const cachedWithoutQuarter = resolveDividendState({
    code: "601288",
    name: "农业银行",
    cached: previousSummary({ price: 9.8, quarter: null }),
    pending: true,
    error: false,
  });
  expect(cachedWithoutQuarter.loading).toBe(true);
  expect(cachedWithoutQuarter.deviation).toBeNull();
  expect(cachedWithoutQuarter.price).toBe(9.8);
});

test("resolveDividendState: a failed fetch with no cached quarter gives no deviation", () => {
  const failedRow = resolveDividendState({
    code: "601288",
    name: "农业银行",
    pending: false,
    error: true,
  });
  expect(failedRow.failed).toBe(true);
  expect(failedRow.deviation).toBeNull();
  expect(failedRow.ma).toBeNull();
  expect(failedRow.quarter).toBeNull();
  expect(failedRow.loading).toBe(false);
});
