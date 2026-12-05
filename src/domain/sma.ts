/**
 * 收盘价的简单移动平均。
 *
 * `values[i]` 是截至 `i` 的 `period` 个收盘的均值；前面 `period - 1` 个是 `null`，
 * 因为窗口还没凑满。
 */
export function sma(values: readonly number[], period: number): (number | null)[] {
  if (!Number.isInteger(period) || period < 1) {
    throw new Error(`MA period must be a positive integer, got ${period}`);
  }
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}
