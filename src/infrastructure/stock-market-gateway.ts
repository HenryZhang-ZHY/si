import { StockSDK } from "stock-sdk";
import type { MarketSnapshot, QuarterlySnapshot, Quote } from "../application/dto";
import type { MarketGateway } from "../application/ports";
import type { Bar } from "../domain/bar";
import { toQuarterly } from "../domain/quarterly";

/**
 * stock-sdk 的适配器：外面是 SDK 的字段名，里面是应用层的 DTO。
 *
 * 两个坑写在这里，不往上层漏：
 * - 腾讯行情返回 GBK，NSH 的 `TextDecoder` 只认 UTF-8，所以名称改从东财资金流拿；
 * - 价格一律用最后一根日线的收盘，信号读的就是这个数。
 */

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function toNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clockNow(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/** 拉两次：一次抖动值得再试一遍。 */
async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  let failure: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await run();
    } catch (error) {
      failure = error;
      if (attempt === 0) await wait(400);
    }
  }
  throw failure instanceof Error ? failure : new Error(String(failure));
}

function toBars(rows: readonly Record<string, unknown>[], what: string): Bar[] {
  const bars: Bar[] = [];
  for (const row of rows) {
    const { date, open, low, high, close } = row as {
      date?: unknown;
      open?: unknown;
      low?: unknown;
      high?: unknown;
      close?: unknown;
    };
    if (typeof date !== "string") continue;
    if (typeof open !== "number" || typeof low !== "number" || typeof high !== "number" || typeof close !== "number") continue;
    bars.push({ date, open, high, low, close });
  }
  if (bars.length === 0) throw new Error(`没有取到 ${what}`);
  return bars;
}

export function createStockMarketGateway(): MarketGateway {
  // 一个 SDK 实例：它自己带 provider 状态。
  const sdk = new StockSDK();

  async function fetchQuote(symbol: string): Promise<Quote | null> {
    try {
      const rows = await sdk.quotes.fundFlow([symbol]);
      const row = rows[0];
      if (!row) return null;
      return {
        // 名字拿不到就留空，由上层拿缓存里的旧名字补；绝不拿代码冒充名字。
        name: typeof row.name === "string" ? row.name : "",
        price: null,
        changePercent: null,
        mainNet: toNumber(row.mainNet),
        mainNetRatio: toNumber(row.mainNetRatio),
      };
    } catch {
      return null;
    }
  }

  return {
    async fetchDaily(input): Promise<MarketSnapshot> {
      const symbol = input.trim();
      if (symbol === "") throw new Error("先填一个股票代码，比如 601288");

      const quotePromise = fetchQuote(symbol);
      const rows = await withRetry(() => sdk.kline.cn(symbol, { period: "daily", adjust: "qfq" }));
      const bars = toBars(rows as unknown as Record<string, unknown>[], `${symbol} 的日线数据，检查代码是否正确`);

      const quote = await quotePromise;
      const last = bars[bars.length - 1]!;
      const before = bars.length > 1 ? bars[bars.length - 2]! : null;
      const changePercent =
        before === null || before.close === 0 ? null : ((last.close - before.close) / before.close) * 100;

      return {
        code: symbol,
        name: quote?.name ?? "",
        quote: quote === null ? null : { ...quote, price: last.close, changePercent },
        bars,
        firstDate: bars[0]!.date,
        lastDate: last.date,
        adjust: "qfq",
        loadedAt: clockNow(),
      };
    },

    async fetchQuarterly(input): Promise<QuarterlySnapshot> {
      const symbol = input.trim();
      if (symbol === "") throw new Error("先填一个股票代码");
      const rows = await withRetry(() => sdk.kline.cn(symbol, { period: "monthly", adjust: "qfq" }));
      const bars = toBars(rows as unknown as Record<string, unknown>[], `${symbol} 的月线数据`);
      return {
        code: symbol,
        quarters: toQuarterly(bars),
        lastDate: bars[bars.length - 1]!.date,
        loadedAt: clockNow(),
      };
    },
  };
}
