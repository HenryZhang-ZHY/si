/**
 * 股票代码：用户输入的那串东西，去掉空格之后就是身份。
 *
 * 收藏、列表、缓存 key 都用它，所以「空输入能不能加」「两边是不是同一只」
 * 只在这里判断一次。
 */

export interface SymbolCode {
  /** 去掉首尾空格之后的样子，例如 `601288`、`sh601288`。 */
  readonly value: string;
}

/** 空串、全空格、或者根本没有可见字符，都不是一个代码。 */
export function parseSymbolCode(input: string): SymbolCode | null {
  const value = input.trim();
  if (value === "") return null;
  return { value };
}

/** 两个代码是不是同一只。 */
export function isSameSymbol(a: SymbolCode, b: SymbolCode): boolean {
  return a.value === b.value;
}

/** 纯 6 位数字：A 股最常见的写法，用来判断「像是代码」。 */
export function looksNumeric(code: SymbolCode): boolean {
  return /^\d{6}$/.test(code.value);
}
