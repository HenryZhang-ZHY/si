import { expect, test } from "nsh/test";
import { parsePeriods } from "./params";

test("periods: commas, spaces and slashes all separate", () => {
  expect(parsePeriods("10,20,50,200")).toEqual([10, 20, 50, 200]);
  expect(parsePeriods("20 10 200 50")).toEqual([10, 20, 50, 200]);
  expect(parsePeriods("5/10/30")).toEqual([5, 10, 30]);
});

test("periods: out of range and duplicates are dropped", () => {
  expect(parsePeriods("10,10,1,0,501,20")).toEqual([10, 20]);
  expect(parsePeriods("abc")).toEqual([10, 20, 50, 200]);
  expect(parsePeriods("")).toEqual([10, 20, 50, 200]);
});

test("periods: at most six are kept, smallest first", () => {
  expect(parsePeriods("300,250,200,150,100,50,25,5")).toEqual([5, 25, 50, 100, 150, 200]);
});
