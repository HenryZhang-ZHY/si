import { expect, test } from "nsh/test";
import { onlyNewCodes, runPool, trackedCodesOf } from "./import";

test("runPool: everything runs, results keep the input order", async () => {
  const out = await runPool([3, 1, 2], async (value) => {
    await new Promise((resolve) => setTimeout(resolve, value * 5));
    return value * 10;
  }, 2);
  expect(out).toEqual([30, 10, 20]);
});

test("runPool: never more than the limit in flight", async () => {
  let running = 0;
  let peak = 0;
  await runPool(Array.from({ length: 9 }, (_, i) => i), async () => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    running -= 1;
    return 0;
  }, 3);
  expect(peak).toBe(3);
});

test("runPool: a rejecting worker rejects the batch after the rest settle", async () => {
  let failed = false;
  let finished = 0;
  try {
    await runPool([1, 2, 3, 4], async (value) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      finished += 1;
      if (value === 2) throw new Error("boom");
      return value;
    }, 2);
  } catch (error) {
    failed = (error as Error).message === "boom";
  }
  expect(failed).toBe(true);
  expect(finished).toBe(4);
});

test("runPool: an empty list is fine", async () => {
  expect(await runPool([], async () => 1)).toEqual([]);
});

test("onlyNewCodes: what is already listed is skipped, order kept", () => {
  expect(onlyNewCodes(["600036", "601398", "600900"], ["601398"])).toEqual(["600036", "600900"]);
  expect(onlyNewCodes(["600036"], [])).toEqual(["600036"]);
  expect(onlyNewCodes([], ["600036"])).toEqual([]);
});

test("trackedCodesOf: favorites and the dividend list are tracked together", () => {
  const favorites = [{ code: "600036" }, { code: "601288" }];
  const dividends = [{ code: "601006" }, { code: "601288" }];
  expect(trackedCodesOf(favorites, dividends)).toEqual(["600036", "601288", "601006"]);
  expect(trackedCodesOf([], dividends)).toEqual(["601006", "601288"]);
  expect(trackedCodesOf()).toEqual([]);
});
