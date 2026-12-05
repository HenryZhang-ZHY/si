import { expect, test } from "nsh/test";
import { isSameSymbol, looksNumeric, parseSymbolCode, parseSymbolList } from "./symbol-code";

test("symbol code: the trimmed input is the identity", () => {
  expect(parseSymbolCode(" 601288 ")).toEqual({ value: "601288" });
  expect(parseSymbolCode("sh601288")).toEqual({ value: "sh601288" });
});

test("symbol code: blank input is not a code", () => {
  expect(parseSymbolCode("")).toBeNull();
  expect(parseSymbolCode("   ")).toBeNull();
});

test("symbol code: equality is the stored value", () => {
  const a = parseSymbolCode("600036");
  const b = parseSymbolCode(" 600036");
  if (a === null || b === null) throw new Error("expected codes");
  expect(isSameSymbol(a, b)).toBe(true);
});

test("symbol code: a bare six digit number looks like an A-share code", () => {
  const plain = parseSymbolCode("601288");
  const prefixed = parseSymbolCode("sh601288");
  if (plain === null || prefixed === null) throw new Error("expected codes");
  expect(looksNumeric(plain)).toBe(true);
  expect(looksNumeric(prefixed)).toBe(false);
});

test("symbol code: a pasted list splits on lines, commas and spaces", () => {
  expect(parseSymbolList("600036\n601398\n600900")).toEqual(["600036", "601398", "600900"]);
  expect(parseSymbolList("600036, 601398，600900")).toEqual(["600036", "601398", "600900"]);
  expect(parseSymbolList("  sh600036 ; 000651、600519 ")).toEqual(["sh600036", "000651", "600519"]);
});

test("symbol code: a pasted list drops blanks and repeats, keeps the order", () => {
  expect(parseSymbolList("600036\n\n  \n601398\n600036\n")).toEqual(["600036", "601398"]);
  expect(parseSymbolList("")).toEqual([]);
  expect(parseSymbolList("   \n , ，")).toEqual([]);
});
