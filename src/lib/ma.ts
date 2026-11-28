/**
 * Simple moving average over closes.
 *
 * `values[i]` is the average of the `period` closes ending at `i`; the first
 * `period - 1` entries are `null` because a full window does not exist yet.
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
