import { expect, test } from "nsh/test";
import { buildChartModel, niceTicks } from "./chart";
import type { Bar } from "./bar";
import { analyzeMa } from "./divergence";

/** Bars from closes: high is a little above, low a little below. */
function series(closes: number[]): Bar[] {
  return closes.map((close, i) => ({
    date: `2026-02-${String(i + 1).padStart(2, "0")}`,
    open: close,
    high: close + 0.1,
    low: close - 0.1,
    close,
  }));
}

test("chart: the window ends on the last bar and keeps the MA lines aligned", () => {
  const bars = series([10, 10, 10, 10, 10, 9.9, 9.8, 9.7]);
  const analysis = analyzeMa(bars, 3);
  const model = buildChartModel(bars, [analysis], 4);
  expect(model.bars).toHaveLength(4);
  expect(model.bars[3].date).toBe(bars[7].date);
  expect(model.start).toBe(4);
  expect(model.series[0].values).toHaveLength(4);
  expect(model.firstPrevClose).toBe(bars[3].close);
});

test("chart: the range is padded around the candles and the MA values", () => {
  const bars = series([10, 10, 10, 12, 14, 13]);
  const model = buildChartModel(bars, [analyzeMa(bars, 3)], 6);
  expect(model.min).toBeLessThan(9.9);
  expect(model.max).toBeGreaterThan(14.1);
});

test("chart: an arm and its trigger become one dashed level and two markers", () => {
  const bars = series([10, 10, 10, 9.9, 9.7]);
  const model = buildChartModel(bars, [analyzeMa(bars, 3)], 5);
  expect(model.arms).toHaveLength(1);
  const arm = model.arms[0];
  expect(arm.ma).toBe(3);
  expect(arm.low).toBe(9.9 - 0.1);
  expect(arm.from).toBe(3);
  expect(arm.to).toBe(4);
  expect(arm.confirmed).toBe(true);
  expect(model.markers.map((marker) => marker.kind).sort()).toEqual(["arm", "trigger"]);
});

test("chart: a setup still waiting draws to the last bar", () => {
  const bars = series([10, 10, 10, 9.9, 9.88]);
  const model = buildChartModel(bars, [analyzeMa(bars, 3)], 5);
  expect(model.arms).toHaveLength(1);
  expect(model.arms[0].confirmed).toBe(false);
  expect(model.arms[0].to).toBe(4);
});

test("chart: nothing at all draws with no bars", () => {
  const model = buildChartModel([], [], 120);
  expect(model.bars).toHaveLength(0);
  expect(model.markers).toHaveLength(0);
  expect(model.arms).toHaveLength(0);
});

test("ticks: steps of 1, 2, 2.5 or 5 times a power of ten", () => {
  expect(niceTicks(0, 100)).toEqual([0, 25, 50, 75, 100]);
  expect(niceTicks(0, 10)).toEqual([0, 2.5, 5, 7.5, 10]);
  expect(niceTicks(7, 8)).toEqual([7, 7.25, 7.5, 7.75, 8]);
  expect(niceTicks(5, 5)).toEqual([5]);
});
