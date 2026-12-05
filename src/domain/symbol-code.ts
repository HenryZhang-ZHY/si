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

/**
 * 从一段随便什么样的文本里抠出股票代码。
 *
 * 只认 6 位数字：把 markdown 列表、表格、聊天记录整段粘进来都行，
 * 带名字、带分组、带 `sh`/`.SH` 前缀后缀都可以，别的字一律忽略。
 * 重复的只留第一次出现的位置，顺序按文本里的先后。
 */
export function extractSymbolCodes(text: string): string[] {
  const seen = new Set<string>();
  const codes: string[] = [];
  for (const run of text.match(/\d+/g) ?? []) {
    if (run.length !== 6) continue;
    if (seen.has(run)) continue;
    seen.add(run);
    codes.push(run);
  }
  return codes;
}
