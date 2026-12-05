/**
 * 「距离」的算法：一行里那个数字，和它在刻度上的位置。
 *
 * 三种状态各有各的距离，但都回答同一个问题：现价离那条线还有多远。
 * 纯函数，和界面无关，单测钉住。
 */

/** 把「还差几个百分点」换算成刻度上的半宽（0–50，`full` 是半宽满格对应的百分数）。 */
export function scaleGap(percent: number, full = 5): number {
  const clamped = Math.max(0, Math.min(full, Math.abs(percent)));
  return (clamped / full) * 50;
}

/** 待确认：现价再跌多少才跌破关键位（正数，单位 %）。已经破了就是 0。 */
export function fallToTrigger(close: number | null, level: number | null): number | null {
  if (close === null || level === null || !Number.isFinite(close) || !Number.isFinite(level)) return null;
  if (close <= 0) return null;
  return Math.max(0, ((close - level) / close) * 100);
}

/** 已确认：距离上次信号，收盘已经跌破关键位多少（正数，单位 %）。 */
export function breachDepth(breachPercent: number | null): number | null {
  if (breachPercent === null || !Number.isFinite(breachPercent)) return null;
  return Math.abs(breachPercent);
}

/** 均线上方：现价离最近一条均线还有多远（正数，单位 %）。没有在现价下方的均线就是 null。 */
export function nearestBelow(close: number | null, levels: readonly (number | null)[]): number | null {
  if (close === null || !Number.isFinite(close) || close <= 0) return null;
  let nearest: number | null = null;
  for (const level of levels) {
    if (level === null || !Number.isFinite(level) || level <= 0) continue;
    const distance = ((close - level) / level) * 100;
    if (distance < 0) continue;
    if (nearest === null || distance < nearest) nearest = distance;
  }
  return nearest;
}

/** 一条刻度的两个端点：返回 [现价位置, 关键位位置]，都是 0–100。 */
export function gaugeEnds(kind: "armed" | "confirmed" | "above", percent: number, full = 5): [number, number] {
  const half = scaleGap(percent, full);
  if (kind === "above") return [50 + half, 50];
  return [50 - half, 50 + half];
}
