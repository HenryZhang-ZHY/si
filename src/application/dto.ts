import type { Bar } from "../domain/bar";
import type { MaPhase } from "../domain/divergence";
import type { QuarterBar } from "../domain/quarterly";

/**
 * 应用层进出的数据。
 *
 * 这一层只认「一只股票现在是什么样」和「上次存下来的摘要长什么样」，
 * 不管它从哪个接口来、存到哪个键里，也不管屏幕上怎么排版。
 */

/** 自选里的一只。 */
export interface Favorite {
  code: string;
  name: string;
}

/** 红利清单里的一只。 */
export interface DividendEntry {
  code: string;
  name: string;
}

/** 添加一次的结果：成功给代码，失败给一句能显示的原因。 */
export interface AddResult {
  ok: boolean;
  code: string;
  reason?: string;
}

export type HomeTab = "watch" | "dividend";

/** 用户设置：看哪几条均线、预警要不要作废、上次停在哪一屏。 */
export interface Settings {
  periods: number[];
  cancelOnReclaim: boolean;
  homeTab: HomeTab;
}

/** 报价：价格和涨跌是拿来比的，资金流是拿来读的。名称拿不到就留空，由上层补。 */
export interface Quote {
  name: string;
  /** 最后一根 bar 的收盘：信号就是拿它比的。 */
  price: number | null;
  changePercent: number | null;
  mainNet: number | null;
  mainNetRatio: number | null;
}

/** 一次日线拉取的结果。 */
export interface MarketSnapshot {
  /** 用户输入的代码，去掉空格。 */
  code: string;
  /** 接口给的名字，没有就是空串。 */
  name: string;
  /** 资金流那份数据；接口没回来就是 null。 */
  quote: Quote | null;
  /** 日线，旧的在前，前复权。 */
  bars: Bar[];
  firstDate: string;
  lastDate: string;
  adjust: string;
  /** 拉到的时间 `HH:mm:ss`。 */
  loadedAt: string;
}

/** 一次月线拉取，已经折成季度。 */
export interface QuarterlySnapshot {
  code: string;
  quarters: QuarterBar[];
  lastDate: string;
  loadedAt: string;
}

/** 一条均线现在的位置。 */
export interface MaSummary {
  ma: number;
  phase: MaPhase;
  maValue: number | null;
  close: number | null;
  /** `(close - MA) / MA * 100`。 */
  distancePercent: number | null;
  /** 待确认时盯着的关键位：预警日的盘中低点。 */
  keyLevel: number | null;
  armedDate: string | null;
  lastSignalDate: string | null;
  lastBreachPercent: number | null;
  signalCount: number;
}

/** 一条已确认的信号。 */
export interface SignalSummary {
  ma: number;
  armDate: string;
  armLow: number;
  triggerDate: string;
  triggerClose: number;
  breachPercent: number;
  barsBetween: number;
}

/** 季线买点的三个数。 */
export interface QuarterSummary {
  ma: number | null;
  deviation: number | null;
  lastQuarter: string | null;
}

/**
 * 一只股票的摘要：屏幕要的数都在这里，还带着一段日线尾巴。
 * 这是落盘的那份，也是「先画出来」的那份。
 */
export interface SymbolSummary {
  code: string;
  name: string;
  price: number | null;
  changePercent: number | null;
  mainNet: number | null;
  mainNetRatio: number | null;
  firstDate: string;
  lastDate: string;
  loadedAt: string;
  /** 写这份摘要的时刻（毫秒）。 */
  fetchedAt: number;
  /** 摘要按这组均线算的；用户改了设置就得重算。 */
  periods: number[];
  ma: MaSummary[];
  quarter: QuarterSummary | null;
  signals: SignalSummary[];
  signalTotal: number;
  /** 日线尾巴，够画 250 天的图。 */
  bars: Bar[];
}

/** 一只股票现在该显示什么，和来源无关。 */
export interface SymbolState {
  code: string;
  name: string;
  price: number | null;
  changePercent: number | null;
  mainNet: number | null;
  mainNetRatio: number | null;
  lastDate: string;
  firstDate: string;
  loadedAt: string;
  /** 屏幕上这批数来自缓存，网络还没回来。 */
  fromCache: boolean;
  /** 这次刷新失败了，屏幕上还是上一次的数。 */
  failed: boolean;
  /** 没有缓存也没有数据，真的在等。 */
  loading: boolean;
  ma: MaSummary[];
  quarter: QuarterSummary | null;
  signals: SignalSummary[];
  signalTotal: number;
  bars: Bar[];
}

/** 红利清单里的一行现在该显示什么。 */
export interface DividendState {
  code: string;
  name: string;
  price: number | null;
  deviation: number | null;
  ma: number | null;
  quarter: string | null;
  fromCache: boolean;
  failed: boolean;
  loading: boolean;
}
