import { StockSDK } from "stock-sdk";
import type { Bar } from "./divergence";
import { toQuarterly, type QuarterBar } from "./quarterly";

/** What the header shows besides the bars. */
export interface Quote {
  name: string;
  /** The last bar's close, the price every signal is measured against. */
  price: number | null;
  change: number | null;
  changePercent: number | null;
  /** Main-force net inflow, in 万元, as the money-flow endpoint reports it. */
  mainNet: number | null;
  mainNetRatio: number | null;
}

export interface MarketSnapshot {
  /** The symbol as the user typed it, trimmed (`601288`). */
  code: string;
  name: string;
  quote: Quote | null;
  /** Daily bars, oldest first, forward-adjusted. */
  bars: Bar[];
  firstDate: string;
  lastDate: string;
  adjust: string;
  /** When this snapshot finished loading, `HH:mm:ss`. */
  loadedAt: string;
}

/** One SDK instance for the app: it keeps its own provider state. */
const sdk = new StockSDK();

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function toNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clockNow(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/**
 * The symbol's name, price and money flow.
 *
 * The Tencent quote endpoint answers in GBK, which this runtime's `TextDecoder`
 * cannot decode, so the name comes from the money-flow endpoint instead (it is
 * UTF-8 JSON from Eastmoney) and the price from the bars themselves: the number
 * the signals read and the number on screen stay the same one.
 */
async function fetchQuote(symbol: string): Promise<Quote | null> {
  try {
    const rows = await sdk.quotes.fundFlow([symbol]);
    const row = rows[0];
    if (!row) return null;
    return {
      name: typeof row.name === "string" && row.name !== "" ? row.name : symbol,
      price: null,
      change: null,
      changePercent: null,
      mainNet: toNumber(row.mainNet),
      mainNetRatio: toNumber(row.mainNetRatio),
    };
  } catch {
    return null;
  }
}

/** Daily bars plus the header details of a CN symbol. */
export async function fetchMarket(input: string): Promise<MarketSnapshot> {
  const symbol = input.trim();
  if (symbol === "") throw new Error("先填一个股票代码，比如 601288");

  const quotePromise = fetchQuote(symbol);

  // A provider hiccup on the kline is worth one more try before the error shows.
  let rows: Awaited<ReturnType<typeof sdk.kline.cn>> | null = null;
  let failure: unknown = null;
  for (let attempt = 0; attempt < 2 && rows === null; attempt++) {
    try {
      rows = await sdk.kline.cn(symbol, { period: "daily", adjust: "qfq" });
    } catch (error) {
      failure = error;
      if (attempt === 0) await wait(400);
    }
  }
  if (rows === null) throw failure instanceof Error ? failure : new Error(String(failure));

  const bars: Bar[] = [];
  for (const row of rows) {
    const { date, open, low, high, close } = row;
    if (typeof date !== "string" || open === null || low === null || high === null || close === null) continue;
    bars.push({ date, open, high, low, close });
  }
  if (bars.length === 0) throw new Error(`没有取到 ${symbol} 的日线数据，检查代码是否正确`);

  const header = await quotePromise;
  const last = bars[bars.length - 1];
  const before = bars.length > 1 ? bars[bars.length - 2] : null;
  const change = before === null ? null : last.close - before.close;
  const changePercent = before === null || before.close === 0 ? null : (change! / before.close) * 100;

  return {
    code: symbol,
    name: header?.name ?? symbol,
    quote: header === null ? null : { ...header, price: last.close, change, changePercent },
    bars,
    firstDate: bars[0].date,
    lastDate: last.date,
    adjust: "qfq",
    loadedAt: clockNow(),
  };
}

/** A symbol's quarters, fetched from its monthly bars. */
export interface QuarterlySnapshot {
  code: string;
  quarters: QuarterBar[];
  /** The last monthly close the quarters were folded to, `YYYY-MM-DD`. */
  lastDate: string;
  loadedAt: string;
}

/**
 * The monthly bars of a symbol, folded into quarters. Monthly bars are a
 * couple of hundred rows whatever the history, so the dividend screen can ask
 * for a whole list of symbols without the weight of the daily ones.
 */
export async function fetchQuarterly(input: string): Promise<QuarterlySnapshot> {
  const symbol = input.trim();
  if (symbol === "") throw new Error("先填一个股票代码");

  let rows: Awaited<ReturnType<typeof sdk.kline.cn>> | null = null;
  let failure: unknown = null;
  for (let attempt = 0; attempt < 2 && rows === null; attempt++) {
    try {
      rows = await sdk.kline.cn(symbol, { period: "monthly", adjust: "qfq" });
    } catch (error) {
      failure = error;
      if (attempt === 0) await wait(400);
    }
  }
  if (rows === null) throw failure instanceof Error ? failure : new Error(String(failure));

  const bars: Bar[] = [];
  for (const row of rows) {
    const { date, open, low, high, close } = row;
    if (typeof date !== "string" || open === null || low === null || high === null || close === null) continue;
    bars.push({ date, open, high, low, close });
  }
  if (bars.length === 0) throw new Error(`没有取到 ${symbol} 的月线数据`);

  return {
    code: symbol,
    quarters: toQuarterly(bars),
    lastDate: bars[bars.length - 1].date,
    loadedAt: clockNow(),
  };
}