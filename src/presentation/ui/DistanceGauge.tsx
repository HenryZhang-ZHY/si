import { Text, View } from "nsh";
import { scaleGap } from "../../domain/distance";
import { ARMED, CONFIRMED, QUIET } from "../palette";

export { scaleGap };

/** 距离的刻度：一条 3px 的线，● 是现价，｜ 是关键位或均线。 */
export type GaugeTone = "armed" | "confirmed" | "quiet";

function toneColor(tone: GaugeTone): string {
  if (tone === "armed") return ARMED;
  if (tone === "confirmed") return CONFIRMED;
  return QUIET;
}

const TRACK = "#eef0f3";

/**
 * 一行里的一条刻度。`price` 和 `level` 是 0–100 的位置，用 flex 比例摆出来：
 * 待确认是价格在关键位左边（再跌就触发），已确认是已经越过关键位，均线上方是价格在均线上方。
 */
export function DistanceGauge(props: { price: number; level: number; tone: GaugeTone; weight?: number }) {
  const weight = () => props.weight ?? 3;
  const color = () => toneColor(props.tone);
  const left = () => Math.max(0, Math.min(props.price, props.level));
  const span = () => Math.max(0.01, Math.abs(props.price - props.level));
  const right = () => Math.max(0, 100 - Math.max(props.price, props.level));
  const marker = () => weight() + 6;

  return (
    <View class="flex-row items-center" style={{ height: 14 }}>
      <View style={{ flexGrow: left(), height: weight(), borderRadius: 2, backgroundColor: TRACK }} />
      <If
        when={props.price < props.level}
        else={
          <View class="flex-row items-center" style={{ flexGrow: span() }}>
            <View style={{ width: weight(), height: weight() + 8, borderRadius: 1, backgroundColor: color(), opacity: 0.55 }} />
            <View style={{ flexGrow: 1, height: weight(), backgroundColor: color() }} />
            <View
              style={{ width: marker(), height: marker(), borderRadius: marker() / 2, backgroundColor: color() }}
            />
          </View>
        }
      >
        <View class="flex-row items-center" style={{ flexGrow: span() }}>
          <View
            style={{ width: marker(), height: marker(), borderRadius: marker() / 2, backgroundColor: color() }}
          />
          <View style={{ flexGrow: 1, height: weight(), backgroundColor: color() }} />
          <View style={{ width: weight(), height: weight() + 8, borderRadius: 1, backgroundColor: color(), opacity: 0.55 }} />
        </View>
      </If>
      <View style={{ flexGrow: right(), height: weight(), borderRadius: 2, backgroundColor: TRACK }} />
    </View>
  );
}

/** 没有可比的距离时，只画一条灰线。 */
export function FlatGauge() {
  return (
    <View class="flex-row items-center" style={{ height: 14 }}>
      <View style={{ flexGrow: 1, height: 3, borderRadius: 2, backgroundColor: TRACK }} />
    </View>
  );
}

/** 状态标签：待确认琥珀、已确认墨色、其余灰。 */
export function StateChip(props: { text: string; tone: GaugeTone }) {
  const tone = () => props.tone;
  return (
    <View
      style={{
        borderRadius: 999,
        backgroundColor: tone() === "armed" ? "#fdf1e3" : tone() === "confirmed" ? CONFIRMED : "#f4f5f7",
        paddingLeft: 6,
        paddingRight: 6,
        paddingTop: 1,
        paddingBottom: 1,
      }}
    >
      <Text
        class={tone() === "quiet" ? "text-xs" : "text-xs font-medium"}
        style={{ color: tone() === "armed" ? ARMED : tone() === "confirmed" ? "#ffffff" : QUIET }}
      >
        {props.text}
      </Text>
    </View>
  );
}
