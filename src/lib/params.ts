/** The MA periods the app starts with. */
export const DEFAULT_PERIODS = [10, 20, 50, 200];

/**
 * Read the MA periods the user typed: commas, spaces, slashes or `|` between
 * numbers. Keeps 2..500, drops duplicates, sorts, at most six.
 */
export function parsePeriods(text: string, fallback: readonly number[] = DEFAULT_PERIODS): number[] {
  const seen = new Set<number>();
  for (const piece of text.split(/[^0-9]+/)) {
    if (piece === "") continue;
    const value = Number.parseInt(piece, 10);
    if (!Number.isFinite(value) || value < 2 || value > 500) continue;
    seen.add(value);
  }
  if (seen.size === 0) return [...fallback];
  return [...seen].sort((a, b) => a - b).slice(0, 6);
}
