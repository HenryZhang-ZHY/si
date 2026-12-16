import { expect, test } from "nsh/test";
import { renameCode, trackedCodesOf, withEntry, withoutCode } from "./watchlist";

test("trackedCodesOf: favorites and the dividend list are tracked together", () => {
  const favorites = [{ code: "600036" }, { code: "601288" }];
  const dividends = [{ code: "601006" }, { code: "601288" }];
  expect(trackedCodesOf(favorites, dividends)).toEqual(["600036", "601288", "601006"]);
  expect(trackedCodesOf([], dividends)).toEqual(["601006", "601288"]);
  expect(trackedCodesOf()).toEqual([]);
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
