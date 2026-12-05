import { expect, test } from "nsh/test";
import { breachDepth, fallToTrigger, gaugeEnds, nearestBelow, scaleGap } from "./distance";

test("distance: 5% is half the width, and it never runs past it", () => {
  expect(scaleGap(0)).toBe(0);
  expect(scaleGap(2.5)).toBe(25);
  expect(scaleGap(5)).toBe(50);
  expect(scaleGap(9)).toBe(50);
  expect(scaleGap(-2.5)).toBe(25);
});

test("distance: a narrower full scale pushes the same gap further out", () => {
  expect(scaleGap(3, 6)).toBe(25);
  expect(scaleGap(3, 3)).toBe(50);
});

test("distance: fallToTrigger is how far the close sits above the key level", () => {
  expect(Math.round((fallToTrigger(7.76, 7.67) ?? 0) * 100) / 100).toBe(1.16);
  expect(fallToTrigger(4.71, 4.89)).toBe(0);
  expect(fallToTrigger(null, 7.67)).toBeNull();
  expect(fallToTrigger(0, 7.67)).toBeNull();
});

test("distance: a breach reads as a positive depth", () => {
  expect(breachDepth(-3.3)).toBe(3.3);
  expect(breachDepth(0)).toBe(0);
  expect(breachDepth(null)).toBeNull();
});

test("distance: nearestBelow finds the closest MA under the price", () => {
  expect(Math.round((nearestBelow(9.16, [8.9, 9.0, null]) ?? 0) * 100) / 100).toBe(1.78);
  expect(nearestBelow(9.16, [9.3])).toBeNull();
  expect(nearestBelow(null, [8.9])).toBeNull();
});

test("distance: armed puts the price left of the level, above puts it right", () => {
  expect(gaugeEnds("armed", 2.5)).toEqual([25, 75]);
  expect(gaugeEnds("confirmed", 2.5)).toEqual([25, 75]);
  expect(gaugeEnds("above", 2.5)).toEqual([75, 50]);
});
