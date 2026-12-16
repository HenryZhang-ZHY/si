import { DEFAULT_MA_PERIODS, normalisePeriods } from "./ma-periods";

/**
 * 分析设置：看哪几条均线、回到 MA 上方时预警是否作废。
 *
 * 这是领域里的分析配置；`nsh.json` 里属于界面的「上次停在哪个标签页」不混进来。
 */
export interface AnalysisSettings {
  periods: number[];
  cancelOnReclaim: boolean;
}

/** 把外部存下来的原始设置规整成合法的分析设置。 */
export function normaliseAnalysisSettings(input: {
  periods?: readonly unknown[];
  cancelOnReclaim?: boolean;
}): AnalysisSettings {
  return {
    periods: normalisePeriods(input.periods ?? DEFAULT_MA_PERIODS, DEFAULT_MA_PERIODS),
    cancelOnReclaim: input.cancelOnReclaim ?? true,
  };
}
