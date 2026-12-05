import { expect, test } from "nsh/test";
import { isSameSymbol, looksNumeric, parseSymbolCode } from "./symbol-code";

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
