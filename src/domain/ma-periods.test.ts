import { expect, test } from "nsh/test";
import {
  DEFAULT_MA_PERIODS,
  isValidPeriod,
  normalisePeriods,
  parsePeriods,
  withPeriod,
  withoutPeriod,
} from "./ma-periods";

test("ma periods: commas, spaces and slashes all separate", () => {
  expect(parsePeriods("10,20,50,200")).toEqual([10, 20, 50, 200]);
  expect(parsePeriods("20 10 200 50")).toEqual([10, 20, 50, 200]);
  expect(parsePeriods("5/10/30")).toEqual([5, 10, 30]);
});

test("ma periods: out of range and duplicates are dropped", () => {
  expect(parsePeriods("10,10,1,0,501,20")).toEqual([10, 20]);
  expect(parsePeriods("abc")).toEqual([...DEFAULT_MA_PERIODS]);
  expect(parsePeriods("")).toEqual([...DEFAULT_MA_PERIODS]);
});

test("ma periods: at most six are kept, smallest first", () => {
  expect(parsePeriods("300,250,200,150,100,50,25,5")).toEqual([5, 25, 50, 100, 150, 200]);
});

test("ma periods: only integers between 2 and 500 are periods", () => {
  expect(isValidPeriod(2)).toBe(true);
  expect(isValidPeriod(500)).toBe(true);
  expect(isValidPeriod(1)).toBe(false);
  expect(isValidPeriod(501)).toBe(false);
  expect(isValidPeriod(10.5)).toBe(false);
  expect(isValidPeriod("10")).toBe(false);
});

test("ma periods: adding keeps the list sorted and refuses an invalid one", () => {
  expect(withPeriod([10, 50], 20)).toEqual([10, 20, 50]);
  expect(withPeriod([10, 50], 10)).toEqual([10, 50]);
  expect(withPeriod([10, 50], 1)).toEqual([10, 50]);
  expect(withPeriod([5, 10, 20, 50, 100, 200], 250)).toEqual([5, 10, 20, 50, 100, 200]);
});

test("ma periods: removing never leaves the list empty", () => {
  expect(withoutPeriod([10, 20, 50], 20)).toEqual([10, 50]);
  expect(withoutPeriod([20], 20)).toEqual([20]);
});

test("ma periods: a broken stored list falls back to the default", () => {
  expect(normalisePeriods([null, "20", 0, 999])).toEqual([...DEFAULT_MA_PERIODS]);
  expect(normalisePeriods([60, 30, 30])).toEqual([30, 60]);
});
