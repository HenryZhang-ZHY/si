import { expect, test } from "nsh/test";
import { resolveName } from "./symbol-name";

test("resolveName: interface name first, code only as the last resort", () => {
  expect(resolveName({ code: "601288", known: "农业银行", favoriteName: "农行", cachedName: "x" })).toBe("农业银行");
  expect(resolveName({ code: "601288", favoriteName: "农行" })).toBe("农行");
  expect(resolveName({ code: "601288", cachedName: "农业银行" })).toBe("农业银行");
  expect(resolveName({ code: "601288", dividendName: "农业银行" })).toBe("农业银行");
  expect(resolveName({ code: "601288" })).toBe("601288");
  // 名字被写成代码的那些坏数据，不能当名字用
  expect(resolveName({ code: "601288", cachedName: "601288" })).toBe("601288");
  expect(resolveName({ code: "601288", known: "", favoriteName: "农行" })).toBe("农行");
});
