import { expect, test } from "nsh/test";
import { extractSymbolCodes, isSameSymbol, looksNumeric, parseSymbolCode } from "./symbol-code";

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

test("symbol code: a bare list of codes still works", () => {
  expect(extractSymbolCodes("600036\n601398\n600900")).toEqual(["600036", "601398", "600900"]);
  expect(extractSymbolCodes("600036, 601398，600900")).toEqual(["600036", "601398", "600900"]);
});

test("symbol code: a markdown list of groups and names only leaves the codes", () => {
  const pasted = [
    "- 银行",
    "\t- 601939 建设银行",
    "\t- 601398 工商银行",
    "\t- 601288 农业银行",
    "- 寿险",
    "\t- 601628 中国人寿",
    "- 家电",
    "\t- 000333 美的集团",
  ].join("\n");
  expect(extractSymbolCodes(pasted)).toEqual(["601939", "601398", "601288", "601628", "000333"]);
});

test("symbol code: prefixes, suffixes and other numbers are ignored", () => {
  expect(extractSymbolCodes("sh600036, 000651.SZ")).toEqual(["600036", "000651"]);
  expect(extractSymbolCodes("2026-12-04 收盘 601398，涨 1.7%，成交 123456789")).toEqual(["601398"]);
  expect(extractSymbolCodes("6012889")).toEqual([]);
});

test("symbol code: repeats keep their first place, empty text gives nothing", () => {
  expect(extractSymbolCodes("600036\n601398\n600036")).toEqual(["600036", "601398"]);
  expect(extractSymbolCodes("")).toEqual([]);
  expect(extractSymbolCodes("- 银行\n\t- 银行")).toEqual([]);
});
