import { Text, View } from "nsh";
import type { MaAnalysis } from "../lib/divergence";
import { fmtDay, fmtPercent, fmtPrice } from "../lib/format";

const AMBER_BG = "#fff6e5";
const AMBER_FG = "#9a6700";
const RED_BG = "#fdeff0";
const RED_FG = "#c92a2a";
const GREY_BG = "#f1f3f5";
const GREY_FG = "#5c6672";

interface Badge {
  text: string;
  bg: string;
  fg: string;
}

/** The badge the card wears for the state the pair is in right now. */
function badge(analysis: MaAnalysis): Badge {
  if (analysis.maValue === null) return { text: "数据不足", bg: GREY_BG, fg: GREY_FG };
  switch (analysis.phase) {
    case "armed":
      return { text: "待确认", bg: AMBER_BG, fg: AMBER_FG };
    case "confirmed":
      return { text: "已确认", bg: RED_BG, fg: RED_FG };
    default:
      return { text: "MA 上方", bg: GREY_BG, fg: GREY_FG };
  }
}

/** The first line: what level the app is watching, or why there is none. */
function watchTitle(analysis: MaAnalysis): string {
  if (analysis.maValue === null) return `日线不足 ${analysis.ma} 根`;
  if (analysis.phase === "armed" && analysis.armed !== null) {
    return `关键位 ${fmtPrice(analysis.armed.low)}`;
  }
  if (analysis.lastSignal !== null) {
    return `上次信号 ${fmtDay(analysis.lastSignal.triggerDate)}`;
  }
  return "还没有出现过背离";
}

/** The second line: the detail behind the first. */
function watchDetail(analysis: MaAnalysis): string {
  if (analysis.maValue === null) return "拉更长区间再看";
  if (analysis.phase === "armed" && analysis.armed !== null) {
    const armed = analysis.armed;
    const close = analysis.close ?? armed.low;
    const fallNeeded = close > armed.low ? ((close - armed.low) / close) * 100 : 0;
    return `${fmtDay(armed.date)} 盘中低点 · 再跌 ${fallNeeded.toFixed(2)}% 触发`;
  }
  if (analysis.lastSignal !== null) {
    const signal = analysis.lastSignal;
    return `收 ${fmtPrice(signal.triggerClose)} 破 ${fmtPrice(signal.armLow)} · ${fmtPercent(signal.breachPercent)}`;
  }
  return "收盘站上 MA，没有可跟踪的低点";
}

/** One MA of the app's setting: where the close stands against it, and what to watch. */
export function MaCard(props: { analysis: () => MaAnalysis }) {
  return (
    <View class="flex-1 gap-2 rounded-(--radius) border border-border bg-card p-4" style={{ minWidth: 0 }}>
      <View class="flex-row items-center justify-between">
        <Text class="text-sm font-semibold text-card-foreground">{`MA${props.analysis().ma}`}</Text>
        <View
          style={{
            paddingLeft: 7,
            paddingRight: 7,
            paddingTop: 2,
            paddingBottom: 2,
            borderRadius: 999,
            backgroundColor: badge(props.analysis()).bg,
          }}
        >
          <Text class="text-xs font-medium" style={{ color: badge(props.analysis()).fg }}>
            {badge(props.analysis()).text}
          </Text>
        </View>
      </View>

      <Text class="text-3xl font-semibold text-foreground">{fmtPrice(props.analysis().maValue)}</Text>
      <Text class="text-xs text-muted-foreground">
        {`收盘 ${fmtPrice(props.analysis().close)} · 偏离 ${fmtPercent(props.analysis().distancePercent)}`}
      </Text>

      <View style={{ height: 1, backgroundColor: "#eef0f2" }} />

      <Text
        class="text-xs font-medium"
        style={{ color: props.analysis().phase === "armed" ? AMBER_FG : "#3c4450" }}
      >
        {watchTitle(props.analysis())}
      </Text>
      <Text class="text-xs text-muted-foreground">{watchDetail(props.analysis())}</Text>
      <Text class="text-xs text-muted-foreground">{`历史信号 ${props.analysis().signals.length} 次`}</Text>
    </View>
  );
}
