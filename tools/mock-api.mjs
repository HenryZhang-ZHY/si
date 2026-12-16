// Deterministic market data for screenshot runs: the browser cannot reach the
// live endpoints (Tencent's WAF page, Eastmoney TLS is blocked), so route them.
// Usage: import { installMocks } from "./mock-api.mjs"; await installMocks(page)

const NAMES = {
  "601288": "农业银行", "601398": "工商银行", "601939": "建设银行", "601988": "中国银行",
  "600036": "招商银行", "601166": "兴业银行", "600900": "长江电力", "600886": "国投电力",
  "601985": "中国核电", "601088": "中国神华", "601225": "陕西煤业", "600188": "兖矿能源",
  "600028": "中国石化", "601857": "中国石油", "600377": "宁沪高速", "601006": "大秦铁路",
  "600018": "上港集团", "000651": "格力电器", "000333": "美的集团", "600690": "海尔智家",
  "601318": "中国平安", "600519": "贵州茅台",
};

const BASE = {
  "601288": 7.86, "601398": 6.12, "601939": 8.44, "601988": 5.21, "600036": 42.18,
  "601166": 19.50, "600900": 28.04, "600886": 14.62, "601985": 9.80, "601088": 39.02,
  "601225": 20.55, "600188": 15.90, "600028": 5.73, "601857": 8.41, "600377": 9.14,
  "601006": 4.71, "600018": 6.18, "000651": 40.60, "000333": 72.05, "600690": 22.36,
  "601318": 55.13, "600519": 1452.0,
};

/** A stable pseudo-random stream per symbol, so shots never change between runs. */
function stream(seed) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function marketOf(code) {
  if (code.startsWith("6")) return "sh";
  if (code.startsWith("0") || code.startsWith("3")) return "sz";
  return "sh";
}

function tradingDays(count, end = "2026-12-04") {
  const days = [];
  const date = new Date(`${end}T00:00:00+08:00`);
  while (days.length < count) {
    const weekday = date.getDay();
    if (weekday !== 0 && weekday !== 6) days.unshift(date.toISOString().slice(0, 10));
    date.setDate(date.getDate() - 1);
  }
  return days;
}

function price(row, digits) {
  return Number(row.toFixed(digits));
}

/** Daily OHLC ending at `end`, walked backwards from the last close. */
function dailyBars(code, count = 700) {
  const random = stream(`${code}-day`);
  const days = tradingDays(count);
  const last = BASE[code] ?? 10;
  const closes = new Array(count);
  closes[count - 1] = last;
  for (let index = count - 2; index >= 0; index -= 1) {
    const swing = (random() - 0.5) * 0.045;
    const reclaim = (last - closes[index + 1]) * 0.0009;
    closes[index] = Math.max(0.6, closes[index + 1] / (1 + swing + reclaim));
  }
  return days.map((date, index) => {
    const close = closes[index];
    const open = close * (1 + (random() - 0.5) * 0.012);
    const high = Math.max(open, close) * (1 + random() * 0.008);
    const low = Math.min(open, close) * (1 - random() * 0.008);
    const digits = close > 100 ? 2 : 2;
    return [
      date,
      price(open, digits),
      price(close, digits),
      price(high, digits),
      price(low, digits),
      Math.round(200000 + random() * 900000),
    ];
  });
}

/** Monthly bars for the quarterly MA: 96 months of slower drift. */
function monthlyBars(code, count = 96) {
  const random = stream(`${code}-month`);
  const daily = dailyBars(code, 40);
  const last = BASE[code] ?? 10;
  const rows = [];
  const cursor = new Date(`${daily[daily.length - 1][0]}T00:00:00+08:00`);
  cursor.setDate(1);
  const closes = new Array(count);
  closes[count - 1] = last;
  for (let index = count - 2; index >= 0; index -= 1) {
    closes[index] = closes[index + 1] * (1 - (random() - 0.42) * 0.06);
  }
  for (let index = 0; index < count; index += 1) {
    const month = new Date(cursor);
    month.setMonth(cursor.getMonth() - (count - 1 - index));
    const close = closes[index];
    const open = close * (1 + (random() - 0.5) * 0.03);
    const high = Math.max(open, close) * (1 + random() * 0.02);
    const low = Math.min(open, close) * (1 - random() * 0.02);
    rows.push([
      month.toISOString().slice(0, 10),
      price(open, 2),
      price(close, 2),
      price(high, 2),
      price(low, 2),
      Math.round(500000 + random() * 2000000),
    ]);
  }
  return rows;
}

function klinePayload(symbol, period) {
  const code = symbol.replace(/^(sh|sz)/, "");
  const rows = period === "month" ? monthlyBars(code) : dailyBars(code);
  const key = period === "month" ? "hfqmonth" : "hfqday";
  const plain = period === "month" ? "month" : "day";
  return {
    code: 0,
    msg: "",
    data: { [symbol]: { [key]: rows, [plain]: rows } },
  };
}

function quotePayload(code) {
  const base = BASE[code] ?? 10;
  const random = stream(`${code}-quote`)();
  const name = NAMES[code] ?? code;
  const changePercent = Number(((random - 0.45) * 4).toFixed(2));
  const mainNet = Math.round((random - 0.5) * 90000);
  return {
    rc: 0,
    rt: 4,
    svr: 1,
    lt: 1,
    full: 1,
    data: {
      f57: code,
      f58: name,
      f43: base,
      f169: Number((base * changePercent / 100).toFixed(2)),
      f170: changePercent,
      f47: 10000,
      f48: 10000,
      f62: mainNet,
      f184: Number((mainNet / 120000).toFixed(2)),
      f66: 0,
      f69: 0,
      f72: 0,
      f78: 0,
      f84: 0,
      f87: 0,
    },
  };
}

function eastmoneyKlinePayload(symbol, period) {
  const code = symbol.replace(/^(sh|sz)/, "");
  const rows = period === "month" ? monthlyBars(code) : dailyBars(code);
  // 东财 kline 行：date,open,close,high,low,volume,amount,amplitude,changePercent,change,turnoverRate
  let previous = null;
  const klines = rows.map(([date, open, close, high, low, volume]) => {
    const change = previous === null ? 0 : close - previous;
    const changePercent = previous === null || previous === 0 ? 0 : (change / previous) * 100;
    const amplitude = previous === null || previous === 0 ? 0 : ((high - low) / previous) * 100;
    previous = close;
    return `${date},${open},${close},${high},${low},${volume},${Math.round(volume * close)},${amplitude.toFixed(3)},${changePercent.toFixed(3)},${change.toFixed(3)},0`;
  });
  return {
    rc: 0,
    data: {
      code,
      name: NAMES[code] ?? code,
      klines,
    },
  };
}

export async function installMocks(page, options = {}) {
  const quoteFails = options.quoteFails ?? false;
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    const cors = {
      "access-control-allow-origin": "*",
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    };

    if (url.includes("fqkline/get") || url.includes("kline/mkline")) {
      const param = new URL(url).searchParams.get("param") ?? "";
      const [symbol, period = "day"] = param.split(",");
      return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(klinePayload(symbol, period)) });
    }

    if (url.includes("eastmoney.com") && url.includes("/api/qt/stock/kline/get")) {
      const params = new URL(url).searchParams;
      const secid = params.get("secid") ?? "1.601288";
      const code = secid.includes(".") ? secid.split(".")[1] : secid;
      const period = params.get("klt") === "103" ? "month" : "day";
      return route.fulfill({
        status: 200,
        headers: cors,
        body: JSON.stringify(eastmoneyKlinePayload(code, period)),
      });
    }

    if (url.includes("eastmoney.com")) {
      if (quoteFails) return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ rc: 0, data: null }) });
      const match = /secid=\d\.(\d{6})/.exec(url);
      const code = match?.[1] ?? "601288";
      return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(quotePayload(code)) });
    }

    return route.continue();
  });
}

export { NAMES };
