import type { DividendEntry, Favorite } from "./dto";

/**
 * 新装时的起始内容：一只自选，一份常见高股息股票清单。
 *
 * 清单是候选池，不是评级；用户可以自己增删。
 */

export const SEED_FAVORITES: readonly Favorite[] = [{ code: "601288", name: "农业银行" }];

export const SEED_DIVIDENDS: readonly DividendEntry[] = [
  { code: "601288", name: "农业银行" },
  { code: "601398", name: "工商银行" },
  { code: "601939", name: "建设银行" },
  { code: "601988", name: "中国银行" },
  { code: "600036", name: "招商银行" },
  { code: "601166", name: "兴业银行" },
  { code: "600900", name: "长江电力" },
  { code: "600886", name: "国投电力" },
  { code: "601985", name: "中国核电" },
  { code: "601088", name: "中国神华" },
  { code: "601225", name: "陕西煤业" },
  { code: "600188", name: "兖矿能源" },
  { code: "600028", name: "中国石化" },
  { code: "601857", name: "中国石油" },
  { code: "600377", name: "宁沪高速" },
  { code: "601006", name: "大秦铁路" },
  { code: "600018", name: "上港集团" },
  { code: "000651", name: "格力电器" },
  { code: "000333", name: "美的集团" },
  { code: "600690", name: "海尔智家" },
  { code: "601318", name: "中国平安" },
  { code: "600519", name: "贵州茅台" },
];
