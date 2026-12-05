/**
 * 屏幕上用的颜色。
 *
 * 涨跌沿用 A 股习惯（红涨绿跌），信号状态不借这两种颜色；均线各有一色，按周期固定。
 * 这是全 app 唯一写死颜色的地方，其余一律走 `lib/ui/theme` 的 token——主题里的
 * `success` / `destructive` 表示「成功 / 危险」，和这里的红绿不是一回事。
 */

/** 涨：A 股用红。 */
export const UP = "#d64541";

/** 跌：A 股用绿。 */
export const DOWN = "#2e8b62";

/** 平盘或缺失：中性灰。 */
export const FLAT = "#8a94a0";

/** 待确认：琥珀，与涨跌无关。 */
export const ARMED = "#b45309";

/** 待确认底色。 */
export const ARMED_BG = "#fdf1e3";

/** 已确认：墨色，最重的一档。 */
export const CONFIRMED = "#14161a";

/** 已确认底色。 */
export const CONFIRMED_BG = "#e9ebee";

/** 均线上方 / 没有动作：退到背景里。 */
export const QUIET = "#9aa1ab";

/** 买点区标签的底色。 */
export const ZONE = "#14161a";

/** 图的网格与坐标字。 */
export const GRID = "#eff1f3";
export const AXIS_TEXT = "#9aa1ab";

/** 一条刻度的轨道。 */
export const TRACK = "#eef0f3";

/** 价格或涨跌幅的颜色：涨红、跌绿、平灰。 */
export function marketColor(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return FLAT;
  return value > 0 ? UP : DOWN;
}

/** 常见的均线周期各有固定颜色，加一条不会给别的重新上色。 */
const MA_COLORS: Record<number, string> = {
  5: "#c2410c",
  10: "#da5b12",
  20: "#2563eb",
  30: "#7c3aed",
  50: "#0891b2",
  60: "#0f766e",
  120: "#be185d",
  200: "#4d7c0f",
  250: "#9333ea",
};

const MA_FALLBACK = ["#c2410c", "#2563eb", "#7c3aed", "#0891b2", "#be185d", "#4d7c0f"];

export function maColor(period: number, index = 0): string {
  return MA_COLORS[period] ?? MA_FALLBACK[period % MA_FALLBACK.length] ?? MA_FALLBACK[index % MA_FALLBACK.length]!;
}
