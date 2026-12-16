import { homeTab } from "./store";
import { nameOf } from "./selectors";

/** 现在在哪一屏：列表，或者一只股票。 */
export type Route = { name: "home" } | { name: "symbol"; code: string };

/** 页头显示的名字。 */
export function titleOf(route: Route): string {
  if (route.name === "home") return homeTab() === "dividend" ? "季 K 买点" : "自选";
  return nameOf(route.code);
}

