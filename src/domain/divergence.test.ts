import { expect, test } from "nsh/test";
import type { Bar } from "./bar";
import { analyzeAll, analyzeMa, recentSignals } from "./divergence";
import { sma } from "./sma";

/** Bars from closes, each low 0.05 under its close unless the list says otherwise. */
function bars(closes: number[], lows: (number | undefined)[] = []): Bar[] {
  return closes.map((close, i) => {
    const low = lows[i] ?? close - 0.05;
    return { date: `2026-01-${String(i + 1).padStart(2, "0")}`, open: close, high: close, low, close };
  });
}

test("ma: the first full window starts the average", () => {
  expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]);
  expect(sma([1, 2], 3)).toEqual([null, null]);
  expect(() => sma([1], 0)).toThrow();
});

test("one close below the MA is not a divergence", () => {
  // 10,10,10,9.9: the last close is under MA3 (9.9667) but nothing confirms it.
  const analysis = analyzeMa(bars([10, 10, 10, 9.9]), 3);
  expect(analysis.signals).toHaveLength(0);
  expect(analysis.phase).toBe("armed");
  expect(analysis.armed).toMatchObject({ date: "2026-01-04", close: 9.9, low: 9.85 });
  expect(analysis.firedOnLastBar).toBe(false);
});

test("a close below the arm day's low confirms the divergence", () => {
  const analysis = analyzeMa(bars([10, 10, 10, 9.9, 9.8]), 3);
  expect(analysis.signals).toHaveLength(1);
  const signal = analysis.signals[0];
  expect(signal.armDate).toBe("2026-01-04");
  expect(signal.armClose).toBe(9.9);
  expect(signal.armLow).toBe(9.85);
  expect(signal.triggerDate).toBe("2026-01-05");
  expect(signal.triggerClose).toBe(9.8);
  expect(signal.barsBetween).toBe(1);
  expect(signal.breachPercent).toBeLessThan(-0.5);
  expect(analysis.phase).toBe("confirmed");
  expect(analysis.firedOnLastBar).toBe(true);
});

test("a second close below the MA but above the arm low is still nothing", () => {
  const analysis = analyzeMa(bars([10, 10, 10, 9.9, 9.88]), 3);
  expect(analysis.signals).toHaveLength(0);
  expect(analysis.phase).toBe("armed");
  // 9.88 is under MA3 (9.9267) and 0.03 above the level it has to break.
  expect(analysis.armed?.low).toBe(9.85);
});

test("the level is the arm day's intraday low, not its close", () => {
  // The arm day's close is 9.9 but its wick reaches 9.0: only 9.0 matters.
  const wick = [undefined, undefined, undefined, 9.0];
  const analysis = analyzeMa(bars([10, 10, 10, 9.9, 9.2], wick), 3);
  expect(analysis.signals).toHaveLength(0);
  expect(analysis.armed?.low).toBe(9.0);

  const triggered = analyzeMa(bars([10, 10, 10, 9.9, 9.2, 8.8], wick), 3);
  expect(triggered.signals).toHaveLength(1);
  expect(triggered.signals[0].armLow).toBe(9.0);
  expect(triggered.signals[0].barsBetween).toBe(2);
});

test("a close exactly at the arm low does not confirm it", () => {
  const analysis = analyzeMa(bars([10, 10, 10, 9.9, 9.85], [undefined, undefined, undefined, 9.85]), 3);
  expect(analysis.signals).toHaveLength(0);
  expect(analysis.phase).toBe("armed");
});

test("climbing back above the MA cancels the setup and the next dip arms a new one", () => {
  const analysis = analyzeMa(bars([10, 10, 10, 9.9, 10, 10, 9.5]), 3);
  expect(analysis.signals).toHaveLength(0);
  expect(analysis.phase).toBe("armed");
  expect(analysis.armed?.date).toBe("2026-01-07");
  expect(analysis.armed?.low).toBe(9.45);

  // Without the cancel rule the first setup survives the recoveries.
  const sticky = analyzeMa(bars([10, 10, 10, 9.9, 10, 10, 9.5]), 3, { cancelOnReclaim: false });
  expect(sticky.signals).toHaveLength(1);
  expect(sticky.signals[0].armDate).toBe("2026-01-04");
  expect(sticky.signals[0].triggerDate).toBe("2026-01-07");
  expect(sticky.signals[0].barsBetween).toBe(3);
});

test("after a signal nothing fires again until the close reclaims the MA", () => {
  const analysis = analyzeMa(bars([10, 10, 10, 9.9, 9.8, 9.7, 9.6, 10.1, 9.9, 9.0]), 3);
  expect(analysis.signals).toHaveLength(1);
  expect(analysis.signals[0].triggerDate).toBe("2026-01-05");
  expect(analysis.phase).toBe("armed");
  expect(analysis.armed?.date).toBe("2026-01-10");
});

test("every configured MA is analysed and the feed is newest first", () => {
  const series = bars([10, 10, 10, 10, 9.9, 9.8, 9.7, 9.6, 9.5, 9.4]);
  const analyses = analyzeAll(series, [3, 4]);
  expect(analyses.map((a) => a.ma)).toEqual([3, 4]);
  const feed = recentSignals(analyses);
  expect(feed.length).toBeGreaterThan(0);
  for (let i = 1; i < feed.length; i++) {
    expect(feed[i - 1].triggerDate >= feed[i].triggerDate).toBe(true);
  }
});
