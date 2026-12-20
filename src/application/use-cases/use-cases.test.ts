import { expect, test } from "nsh/test";
import type { AnalysisSettings } from "../../domain/analysis-settings";
import type { QuarterBar } from "../../domain/quarterly";
import type { WatchlistEntry } from "../../domain/watchlist";
import type { MarketSnapshot, QuarterlySnapshot, Settings, SymbolSummary } from "../dto";
import type {
  MarketGateway,
  PoolRepository,
  SettingsRepository,
  SummaryRepository,
} from "../ports";
import { createAppUseCases } from "./index";

const ANALYSIS: AnalysisSettings = { periods: [3], cancelOnReclaim: true };

function bars(closes: number[]) {
  return closes.map((close, index) => ({
    date: `2026-02-${String(index + 1).padStart(2, "0")}`,
    open: close,
    high: close + 0.1,
    low: close - 0.1,
    close,
  }));
}

function summary(code: string, name: string, overrides: Partial<SymbolSummary> = {}): SymbolSummary {
  return {
    code,
    name,
    price: 10,
    changePercent: 1,
    mainNet: 0,
    mainNetRatio: 0,
    firstDate: "2026-02-01",
    lastDate: "2026-02-05",
    loadedAt: "15:00:00",
    fetchedAt: 1000,
    periods: [3],
    ma: [],
    quarter: { ma: 9, deviation: 11.1, lastQuarter: "2025Q4" },
    signals: [],
    signalTotal: 0,
    bars: bars([10, 10, 10]),
    ...overrides,
  };
}

function quarters(): QuarterBar[] {
  return Array.from({ length: 10 }, (_, index) => {
    const year = 2024 + Math.floor(index / 4);
    const quarter = (index % 4) + 1;
    return {
      label: `${year}Q${quarter}`,
      year,
      quarter,
      open: 10,
      high: 10.5,
      low: 9.5,
      close: index === 9 ? 8 : 10,
    };
  });
}

function fakeMarket(options: { failDaily?: string; failQuarterly?: string } = {}) {
  let active = 0;
  let peak = 0;
  const calls: string[] = [];
  const market: MarketGateway = {
    async fetchDaily(code) {
      calls.push(`daily:${code}`);
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      if (options.failDaily === code) throw new Error("取不到日线");
      const list = bars([10, 10, 10, 9.8, 9.5]);
      const snapshot: MarketSnapshot = {
        code,
        name: `股票${code}`,
        quote: { name: `股票${code}`, price: 9.5, changePercent: -3.06, mainNet: 100, mainNetRatio: 1 },
        bars: list,
        firstDate: list[0]!.date,
        lastDate: list[list.length - 1]!.date,
        adjust: "qfq",
        loadedAt: "09:31:00",
      };
      return snapshot;
    },
    async fetchQuarterly(code) {
      calls.push(`quarter:${code}`);
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      if (options.failQuarterly === code) throw new Error("取不到月线");
      const snapshot: QuarterlySnapshot = {
        code,
        quarters: quarters(),
        lastDate: "2025-12-31",
        loadedAt: "15:01:00",
      };
      return snapshot;
    },
  };
  return { market, calls, peak: () => peak };
}

function memoryRepositories(seed: {
  pool?: WatchlistEntry[];
  settings?: Settings;
  summaries?: Record<string, SymbolSummary>;
} = {}) {
  let pool = seed.pool ?? [];
  let settings: Settings = seed.settings ?? { periods: [3], cancelOnReclaim: true, homeTab: "watch" };
  const summaries: Record<string, SymbolSummary> = { ...(seed.summaries ?? {}) };
  const writes = { pool: 0, settings: 0 };

  const poolRepo: PoolRepository = {
    async read() {
      return pool.map((entry) => ({ ...entry }));
    },
    async write(list) {
      pool = list.map((entry) => ({ ...entry }));
      writes.pool += 1;
    },
  };
  const summaryRepo: SummaryRepository = {
    async readMany(codes) {
      const out: Record<string, SymbolSummary> = {};
      for (const code of codes) if (summaries[code] !== undefined) out[code] = summaries[code]!;
      return out;
    },
    async write(next) {
      summaries[next.code] = next;
    },
  };
  const settingsRepo: SettingsRepository = {
    async read() {
      return { ...settings, periods: [...settings.periods] };
    },
    async write(next) {
      settings = { ...next, periods: [...next.periods] };
      writes.settings += 1;
    },
  };
  return {
    pool: poolRepo,
    summaries: summaryRepo,
    settings: settingsRepo,
    state: () => ({ pool, settings, summaries }),
    writes,
  };
}

test("workspace.restore: reads settings, the pool and only pooled summaries", async () => {
  const repos = memoryRepositories({
    pool: [
      { code: "601288", name: "农业银行" },
      { code: "601006", name: "大秦铁路" },
    ],
    summaries: {
      "601288": summary("601288", "农业银行"),
      "601006": summary("601006", "大秦铁路"),
      "000001": summary("000001", "平安银行"),
    },
  });
  const app = createAppUseCases({
    market: fakeMarket().market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  const restored = await app.workspace.restore();
  expect(restored.pool).toEqual([
    { code: "601288", name: "农业银行" },
    { code: "601006", name: "大秦铁路" },
  ]);
  expect(restored.settings.periods).toEqual([3]);
  expect(Object.keys(restored.summaries).sort()).toEqual(["601006", "601288"]);
});

test("refreshSymbol: fetches, summarises, persists and syncs the name into the pool", async () => {
  const market = fakeMarket();
  const repos = memoryRepositories({
    pool: [{ code: "601288", name: "601288" }],
  });
  const app = createAppUseCases({
    market: market.market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  const update = await app.symbols.refreshSymbol("601288", ANALYSIS);
  expect(update.summary.name).toBe("股票601288");
  expect(update.summary.ma).toHaveLength(1);
  expect(update.pool?.[0]!.name).toBe("股票601288");
  expect(repos.state().summaries["601288"]!.name).toBe("股票601288");
  expect(repos.state().pool[0]!.name).toBe("股票601288");
});

test("refreshQuarterly: merges into the latest summary without losing daily data", async () => {
  const repos = memoryRepositories({
    summaries: { "601288": summary("601288", "农业银行") },
  });
  const app = createAppUseCases({
    market: fakeMarket().market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  const update = await app.symbols.refreshQuarterly("601288");
  expect(update.summary.bars).toHaveLength(3);
  expect(update.summary.quarter?.lastQuarter).toBe("2026Q2");
  expect(update.summary.name).toBe("农业银行");
  expect(repos.state().summaries["601288"]!.bars).toHaveLength(3);
});

test("daily and quarterly refresh for the same code do not overlap or clobber each other", async () => {
  const market = fakeMarket();
  const repos = memoryRepositories({
    summaries: { "601288": summary("601288", "农业银行") },
  });
  const app = createAppUseCases({
    market: market.market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  await Promise.all([
    app.symbols.refreshSymbol("601288", ANALYSIS),
    app.symbols.refreshQuarterly("601288"),
  ]);
  expect(market.peak()).toBe(1);
  expect(market.calls).toEqual(["daily:601288", "quarter:601288"]);
  const saved = repos.state().summaries["601288"]!;
  expect(saved.bars.length).toBeGreaterThan(0);
  expect(saved.ma).toHaveLength(1);
  expect(saved.quarter).not.toBeNull();
});

test("importPool: one import adds codes to the pool, skips existing, fetches daily then quarterly and writes the pool once", async () => {
  const market = fakeMarket({ failDaily: "600000" });
  const repos = memoryRepositories({
    pool: [{ code: "601288", name: "农业银行" }],
  });
  const app = createAppUseCases({
    market: market.market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  const report = await app.imports.importPool(
    "601288 农业银行\n600036 招商银行\n600000",
    ANALYSIS,
  );
  expect(report.existing).toEqual([{ code: "601288", name: "农业银行" }]);
  expect(report.added).toEqual([{ code: "600036", name: "股票600036" }]);
  expect(report.failed).toHaveLength(1);
  expect(report.failed[0]!.code).toBe("600000");
  expect(report.updates.map((item) => item.code)).toEqual(["600036"]);
  expect(report.quarterUpdates.map((item) => item.code)).toEqual(["600036"]);
  expect(report.pool.map((item) => item.code)).toEqual(["601288", "600036"]);
  expect(repos.writes.pool).toBe(1);
  // 每只先拉日线，再拉月线；失败的 600000 不再拉月线
  expect(market.calls.indexOf("daily:600036")).toBeLessThan(market.calls.indexOf("quarter:600036"));
  expect(market.calls).toContain("daily:600000");
  expect(market.calls.filter((call) => call.startsWith("quarter:"))).toEqual(["quarter:600036"]);
});

test("importPool: a failed quarterly fetch still adds the stock and reports it as a quarter failure", async () => {
  const market = fakeMarket({ failQuarterly: "601006" });
  const repos = memoryRepositories();
  const app = createAppUseCases({
    market: market.market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  const report = await app.imports.importPool("601006 大秦铁路", ANALYSIS);
  expect(report.added).toEqual([{ code: "601006", name: "股票601006" }]);
  expect(report.failed).toEqual([]);
  expect(report.quarterFailures.map((item) => item.code)).toEqual(["601006"]);
  expect(repos.state().pool.map((item) => item.code)).toEqual(["601006"]);
});

test("pool.remove and pool.removeMany persist and leave the rest in order", async () => {
  const repos = memoryRepositories({
    pool: [
      { code: "601288", name: "农业银行" },
      { code: "600036", name: "招商银行" },
      { code: "601006", name: "大秦铁路" },
    ],
  });
  const app = createAppUseCases({
    market: fakeMarket().market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  const afterOne = await app.pool.remove("600036");
  expect(afterOne.map((item) => item.code)).toEqual(["601288", "601006"]);
  expect((await app.pool.read()).map((item) => item.code)).toEqual(["601288", "601006"]);

  const afterMany = await app.pool.removeMany(["601288", "601006"]);
  expect(afterMany).toEqual([]);
  expect(repos.state().pool).toEqual([]);
  expect(repos.writes.pool).toBe(2);

  // 已经不在池子里的代码不写盘
  await app.pool.remove("601288");
  expect(repos.writes.pool).toBe(2);
});

test("pool.toggle: adds with the cached name and removes on the second toggle", async () => {
  const repos = memoryRepositories({
    summaries: { "601288": summary("601288", "农业银行") },
  });
  const app = createAppUseCases({
    market: fakeMarket().market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  const added = await app.pool.toggle("601288");
  expect(added.added).toBe(true);
  expect(added.pool).toEqual([{ code: "601288", name: "农业银行" }]);
  const removed = await app.pool.toggle("601288");
  expect(removed.added).toBe(false);
  expect(removed.pool).toEqual([]);
  expect(repos.state().pool).toEqual([]);
});

test("pool.renameSymbol: updates the stored name and returns null when nothing changed", async () => {
  const repos = memoryRepositories({ pool: [{ code: "601288", name: "601288" }] });
  const app = createAppUseCases({
    market: fakeMarket().market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  expect(await app.pool.renameSymbol("601288", "农业银行")).toEqual([
    { code: "601288", name: "农业银行" },
  ]);
  expect(await app.pool.renameSymbol("601288", "农业银行")).toBeNull();
});

test("settings: period and switch mutations persist and keep the rest", async () => {
  const repos = memoryRepositories();
  const app = createAppUseCases({
    market: fakeMarket().market,
    summaries: repos.summaries,
    pool: repos.pool,
    settings: repos.settings,
  });
  expect((await app.settings.addPeriod(10)).periods).toEqual([3, 10]);
  expect((await app.settings.removePeriod(3)).periods).toEqual([10]);
  expect((await app.settings.setCancelOnReclaim(false)).cancelOnReclaim).toBe(false);
  const next = await app.settings.setHomeTab("dividend");
  expect(next.homeTab).toBe("dividend");
  expect(next.periods).toEqual([10]);
  expect(repos.state().settings).toEqual({ periods: [10], cancelOnReclaim: false, homeTab: "dividend" });
});
