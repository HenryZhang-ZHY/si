import { expect, test } from "nsh/test";
import { analyseQuarterly, quarterOf, toQuarterly } from "./quarterly";
import type { Bar } from "./divergence";

function month(date: string, open: number, high: number, low: number, close: number): Bar {
  return { date, open, high, low, close };
}

test("quarterOf: a month belongs to the quarter that holds it", () => {
  expect(quarterOf("2026-01-05")?.label).toBe("2026Q1");
  expect(quarterOf("2026-03-31")?.label).toBe("2026Q1");
  expect(quarterOf("2026-04-01")?.label).toBe("2026Q2");
  expect(quarterOf("2026-12-31")?.label).toBe("2026Q4");
  expect(quarterOf("bad")).toBeNull();
});

test("toQuarterly: three months make one bar", () => {
  const quarters = toQuarterly([
    month("2026-01-30", 10, 12, 9, 11),
    month("2026-02-27", 11, 14, 10, 13),
    month("2026-03-31", 13, 13.5, 8, 9),
    month("2026-04-30", 9, 10, 8.5, 9.5),
  ]);
  expect(quarters).toHaveLength(2);
  const first = quarters[0];
  expect(first.label).toBe("2026Q1");
  expect(first.open).toBe(10); // the quarter's first open
  expect(first.close).toBe(9); // its last close
  expect(first.high).toBe(14); // the highest high
  expect(first.low).toBe(8); // the lowest low
  expect(quarters[1].label).toBe("2026Q2");
});

test("toQuarterly: the running quarter closes at the latest bar", () => {
  const quarters = toQuarterly([month("2026-10-30", 20, 21, 19, 20.5), month("2026-11-27", 20.5, 22, 20, 21.5)]);
  expect(quarters).toHaveLength(1);
  expect(quarters[0].label).toBe("2026Q4");
  expect(quarters[0].close).toBe(21.5);
});

test("analyseQuarterly: nothing before ten quarters", () => {
  const bars = Array.from({ length: 18 }, (_, index) => {
    const year = 2022 + Math.floor(index / 12);
    const monthNumber = (index % 12) + 1;
    return month(`${year}-${String(monthNumber).padStart(2, "0")}-28`, 10, 10, 10, 10);
  });
  const analysis = analyseQuarterly(bars, 10);
  expect(analysis.count).toBe(6);
  expect(analysis.ma).toBeNull();
  expect(analysis.deviation).toBeNull();
});

test("analyseQuarterly: the MA10 of quarters and the deviation from it", () => {
  // 12 quarters closing at 10, then the running one at 12: the MA10 averages
  // the last ten closes, and the price is above it.
  const closes = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 12];
  const bars = closes.map((close, index) => {
    const year = 2023 + Math.floor(index / 4);
    const monthNumber = ((index % 4) * 3 + 1);
    return month(`${year}-${String(monthNumber).padStart(2, "0")}-28`, close, close, close, close);
  });
  const analysis = analyseQuarterly(bars, 10);
  expect(analysis.count).toBe(13);
  expect(analysis.lastQuarter).toBe("2026Q1");
  // The last ten quarters: nine 10s and one 12.
  expect(analysis.ma).toBe(10.2);
  expect(analysis.close).toBe(12);
  expect(analysis.deviation).toBeGreaterThan(17);
  expect(analysis.deviation).toBeLessThan(18);
});

test("analyseQuarterly: below the MA reads negative", () => {
  const closes = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 8];
  const bars = closes.map((close, index) => {
    const year = 2023 + Math.floor(index / 4);
    const monthNumber = (index % 4) * 3 + 1;
    return month(`${year}-${String(monthNumber).padStart(2, "0")}-28`, close, close, close, close);
  });
  const analysis = analyseQuarterly(bars, 10);
  expect(analysis.ma).toBe(9.8);
  expect(analysis.deviation).toBeLessThan(0);
});
