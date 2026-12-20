/**
 * 名字按可信度取：接口 > 池子 > 缓存，最后才退回代码。
 *
 * 名字写成代码的坏数据不能当名字用。
 */
export function resolveName(input: {
  code: string;
  known?: string;
  poolName?: string;
  cachedName?: string;
}): string {
  const candidates = [input.known, input.poolName, input.cachedName];
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== "" && candidate !== input.code) return candidate;
  }
  return input.code;
}
