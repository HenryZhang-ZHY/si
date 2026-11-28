import { sma } from "./ma";

/** One daily candle. Only the fields the divergence rule needs. */
export interface Bar {
  /** `YYYY-MM-DD` */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface DivergenceRules {
  /**
   * When the close climbs back above the MA before the arm day's low is broken,
   * the setup is dropped and the next close below the MA arms a new one
   * (default `true`). With `false`, the setup stays armed across such closes
   * until either the low breaks or a signal is taken.
   */
  cancelOnReclaim?: boolean;
}

/** The day the price first closed below the MA, and the line it must break. */
export interface ArmSetup {
  ma: number;
  /** Date of the first close below the MA. */
  date: string;
  /** That day's close. */
  close: number;
  /** That day's intraday low: the level a later close must fall below. */
  low: number;
  /** The MA value on that day. */
  maValue: number;
  /** Bars since the arm day; 0 while it is the last bar. */
  barsSinceArm: number;
}

/** A confirmed divergence: a close that fell below the arm day's low. */
export interface DivergenceSignal {
  ma: number;
  armDate: string;
  armClose: number;
  armLow: number;
  armMaValue: number;
  triggerDate: string;
  triggerClose: number;
  triggerMaValue: number;
  /** Trading days between the arm day and the trigger day (>= 1). */
  barsBetween: number;
  /** `(triggerClose - armLow) / armLow * 100`, always negative. */
  breachPercent: number;
}

/**
 * Where the pair (last close, MA) stands now.
 *
 * - `above`: the close is at or above the MA, nothing armed.
 * - `armed`: the close is below the MA and the setup waits for a close below
 *   `armed.low`. This alone is *not* a divergence.
 * - `confirmed`: a signal fired and the close has not climbed back above the
 *   MA since; no new setup until it does.
 */
export type MaPhase = "above" | "armed" | "confirmed";

export interface MaAnalysis {
  ma: number;
  phase: MaPhase;
  /** The MA on the last bar, `null` when there are too few bars. */
  maValue: number | null;
  /** The last bar's close. */
  close: number | null;
  /** The last bar's date. */
  date: string | null;
  /** `(close - MA) / MA * 100` on the last bar. */
  distancePercent: number | null;
  /** The open setup, while `phase` is `armed`. */
  armed: ArmSetup | null;
  /** Every confirmed signal, oldest first. */
  signals: DivergenceSignal[];
  /** The newest confirmed signal. */
  lastSignal: DivergenceSignal | null;
  /** Whether the newest signal fired on the last bar: a fresh alert. */
  firedOnLastBar: boolean;
  /** The whole MA line, aligned with the bars. */
  line: (number | null)[];
}

/**
 * The divergence rule, one MA at a time.
 *
 * 1. A single close below the MA is not a divergence. It arms the setup and
 *    remembers that day's intraday low.
 * 2. A later close below that intraday low confirms the divergence and emits
 *    a signal. A close between the MA and the low changes nothing.
 * 3. By default, a close back above the MA cancels the setup; after a signal
 *    the pair stays `confirmed` until a close reclaims the MA.
 */
export function analyzeMa(bars: readonly Bar[], ma: number, rules: DivergenceRules = {}): MaAnalysis {
  const cancelOnReclaim = rules.cancelOnReclaim ?? true;
  const line = sma(
    bars.map((bar) => bar.close),
    ma,
  );
  const signals: DivergenceSignal[] = [];
  let phase: MaPhase = "above";
  let setup: ArmSetup | null = null;
  let setupIndex = -1;

  for (let i = 0; i < bars.length; i++) {
    const maValue = line[i];
    if (maValue === null) continue;
    const bar = bars[i];
    const close = bar.close;

    if (phase === "confirmed") {
      // Only a close back above the MA opens the door to a new setup.
      if (close >= maValue) phase = "above";
      continue;
    }

    if (phase === "armed" && setup !== null) {
      if (close >= maValue) {
        if (cancelOnReclaim) {
          phase = "above";
          setup = null;
          setupIndex = -1;
        }
        continue;
      }
      if (close < setup.low) {
        signals.push({
          ma,
          armDate: setup.date,
          armClose: setup.close,
          armLow: setup.low,
          armMaValue: setup.maValue,
          triggerDate: bar.date,
          triggerClose: close,
          triggerMaValue: maValue,
          barsBetween: i - setupIndex,
          breachPercent: ((close - setup.low) / setup.low) * 100,
        });
        phase = "confirmed";
        setup = null;
        setupIndex = -1;
      }
      continue;
    }

    if (close < maValue) {
      phase = "armed";
      setup = { ma, date: bar.date, close, low: bar.low, maValue, barsSinceArm: 0 };
      setupIndex = i;
    }
  }

  const lastIndex = bars.length - 1;
  const maValue = lastIndex >= 0 ? line[lastIndex] : null;
  const close = lastIndex >= 0 ? bars[lastIndex].close : null;
  const lastSignal = signals.length > 0 ? signals[signals.length - 1] : null;
  if (setup !== null && setupIndex >= 0) setup.barsSinceArm = lastIndex - setupIndex;

  return {
    ma,
    phase,
    maValue,
    close,
    date: lastIndex >= 0 ? bars[lastIndex].date : null,
    distancePercent: maValue !== null && close !== null ? ((close - maValue) / maValue) * 100 : null,
    armed: setup,
    signals,
    lastSignal,
    firedOnLastBar: lastSignal !== null && lastSignal.triggerDate === bars[lastIndex]?.date,
    line,
  };
}

/** Every configured MA, in the order given. */
export function analyzeAll(bars: readonly Bar[], periods: readonly number[], rules: DivergenceRules = {}): MaAnalysis[] {
  return periods.map((period) => analyzeMa(bars, period, rules));
}

/** Confirmed signals of every MA, newest first. */
export function recentSignals(analyses: readonly MaAnalysis[], limit = 40): DivergenceSignal[] {
  const all: DivergenceSignal[] = [];
  for (const analysis of analyses) all.push(...analysis.signals);
  all.sort((a, b) => (a.triggerDate < b.triggerDate ? 1 : a.triggerDate > b.triggerDate ? -1 : a.ma - b.ma));
  return all.slice(0, limit);
}
