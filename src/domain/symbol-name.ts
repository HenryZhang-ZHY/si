/**
 * 名字按可信度取：接口 > 收藏 > 缓存 > 季 K 清单，最后才退回代码。
 *
 * 名字写成代码的坏数据不能当名字用。
 */
export function resolveName(input: {
  code: string;
  known?: string;
  favoriteName?: string;
  cachedName?: string;
  dividendName?: string;
}): string {
  const candidates = [input.known, input.favoriteName, input.cachedName, input.dividendName];
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== "" && candidate !== input.code) return candidate;
  }
  return input.code;
}
