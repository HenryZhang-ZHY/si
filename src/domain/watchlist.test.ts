import { expect, test } from "nsh/test";
import { mergeLegacyLists, renameCode, withEntry, withoutCode, withoutCodes } from "./watchlist";

test("mergeLegacyLists: the union of the two old lists, favorites first, one entry per code", () => {
  const favorites = [
    { code: "600036", name: "招商银行" },
    { code: "601288", name: "农业银行" },
  ];
  const dividends = [
    { code: "601006", name: "大秦铁路" },
    { code: "601288", name: "农业银行" },
  ];
  expect(mergeLegacyLists(favorites, dividends)).toEqual([
    { code: "600036", name: "招商银行" },
    { code: "601288", name: "农业银行" },
    { code: "601006", name: "大秦铁路" },
  ]);
  expect(mergeLegacyLists([], dividends)).toEqual([
    { code: "601006", name: "大秦铁路" },
    { code: "601288", name: "农业银行" },
  ]);
  expect(mergeLegacyLists(favorites, [])).toEqual(favorites);
  expect(mergeLegacyLists([], [])).toEqual([]);
});

test("mergeLegacyLists: a real name wins over a code placeholder", () => {
  const favorites = [{ code: "601288", name: "601288" }];
  const dividends = [{ code: "601288", name: "农业银行" }];
  expect(mergeLegacyLists(favorites, dividends)).toEqual([{ code: "601288", name: "农业银行" }]);
  expect(mergeLegacyLists(dividends, favorites)).toEqual([{ code: "601288", name: "农业银行" }]);
});

test("watchlist entries: add, remove and rename are pure changes", () => {
  const list = [{ code: "601288", name: "农业银行" }];
  expect(withEntry(list, { code: "600036", name: "招商银行" })).toEqual([
    { code: "601288", name: "农业银行" },
    { code: "600036", name: "招商银行" },
  ]);
  expect(withEntry(list, { code: "601288", name: "另一只" })).toBeNull();
  expect(withoutCode(list, "601288")).toEqual([]);
  expect(withoutCode(list, "600036")).toBeNull();
  expect(renameCode(list, "601288", "农行")).toEqual([{ code: "601288", name: "农行" }]);
  expect(renameCode(list, "601288", "农业银行")).toBeNull();
  expect(renameCode(list, "601288", "601288")).toBeNull();
});

test("withoutCodes: removes a batch of codes and keeps the rest in order", () => {
  const pool = [
    { code: "601288", name: "农业银行" },
    { code: "600036", name: "招商银行" },
    { code: "601006", name: "大秦铁路" },
  ];
  expect(withoutCodes(pool, ["600036", "601006"])).toEqual([{ code: "601288", name: "农业银行" }]);
  expect(withoutCodes(pool, ["999999"])).toBeNull();
  expect(withoutCodes(pool, [])).toBeNull();
  expect(withoutCodes(pool, ["601288", "600036", "601006"])).toEqual([]);
});
