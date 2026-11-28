import { Text, View } from "nsh";
import type { DivergenceSignal } from "../lib/divergence";
import { fmtDay, fmtPercent, fmtPrice } from "../lib/format";

const COLUMNS: { label: string; width: number; align: "left" | "right" }[] = [
  { label: "触发日", width: 92, align: "left" },
  { label: "均线", width: 56, align: "left" },
  { label: "首次跌破", width: 74, align: "left" },
  { label: "关键低点", width: 76, align: "right" },
  { label: "触发收盘", width: 76, align: "right" },
  { label: "跌破幅度", width: 74, align: "right" },
];

const DOWN = "#2f9e77";

function cellStyle(width: number, align: "left" | "right") {
  return { width, textAlign: align } as const;
}

/** The confirmed signals of every MA, newest first: a table on wide windows, rows on phones. */
export function SignalList(props: {
  signals: () => DivergenceSignal[];
  lastDate: () => string;
  compact: () => boolean;
}) {
  return (
    <View class="flex-1 gap-0">
      <If when={!props.compact()}>
        <View class="flex-row items-center border-b border-border pb-2">
          <Each of={COLUMNS}>
            {(column) => (
              <Text class="text-xs font-medium text-muted-foreground" style={cellStyle(column().width, column().align)}>
                {column().label}
              </Text>
            )}
          </Each>
          <View class="flex-1" />
          <Text class="text-xs font-medium text-muted-foreground" style={{ width: 78, textAlign: "right" }}>
            间隔
          </Text>
        </View>
      </If>

      <If
        when={props.signals().length > 0}
        else={
          <View class="py-8 items-center">
            <Text class="text-sm text-muted-foreground">所选均线在现有数据里没有出现过背离</Text>
          </View>
        }
      >
        <Each of={props.signals()} key={(signal: DivergenceSignal) => `${signal.ma}-${signal.triggerDate}`}>
          {(signal) => (
            <If
              when={!props.compact()}
              else={
                <View class="gap-1 py-2 border-b border-border">
                  <View class="flex-row items-center gap-2">
                    <Text class="text-sm font-medium text-foreground">{signal().triggerDate}</Text>
                    <Text class="text-xs text-muted-foreground">{`MA${signal().ma}`}</Text>
                    <If when={signal().triggerDate === props.lastDate()}>
                      <View
                        style={{
                          paddingLeft: 3,
                          paddingRight: 3,
                          paddingTop: 1,
                          paddingBottom: 1,
                          borderRadius: 4,
                          backgroundColor: "#fdeff0",
                        }}
                      >
                        <Text class="text-xs font-medium" style={{ color: "#c92a2a" }}>
                          新
                        </Text>
                      </View>
                    </If>
                    <View class="flex-1" />
                    <Text class="text-sm font-medium" style={{ color: DOWN }}>
                      {fmtPercent(signal().breachPercent)}
                    </Text>
                  </View>
                  <Text class="text-xs text-muted-foreground">
                    {`预警 ${fmtDay(signal().armDate)} 低点 ${fmtPrice(signal().armLow)} → 收 ${fmtPrice(signal().triggerClose)} · ${signal().barsBetween} 日后确认`}
                  </Text>
                </View>
              }
            >
              <View class="flex-row items-center py-2 border-b border-border">
                <Text class="text-sm text-foreground" style={cellStyle(92, "left")}>
                  {signal().triggerDate}
                </Text>
                <View class="flex-row items-center" style={{ width: 56 }}>
                  <Text class="text-sm text-muted-foreground">{`MA${signal().ma}`}</Text>
                  <If when={signal().triggerDate === props.lastDate()}>
                    <View
                      style={{
                        marginLeft: 3,
                        paddingLeft: 3,
                        paddingRight: 3,
                        paddingTop: 1,
                        paddingBottom: 1,
                        borderRadius: 4,
                        backgroundColor: "#fdeff0",
                      }}
                    >
                      <Text class="text-xs font-medium" style={{ color: "#c92a2a" }}>
                        新
                      </Text>
                    </View>
                  </If>
                </View>
                <Text class="text-sm text-muted-foreground" style={cellStyle(74, "left")}>
                  {fmtDay(signal().armDate)}
                </Text>
                <Text class="text-sm text-foreground" style={cellStyle(76, "right")}>
                  {fmtPrice(signal().armLow)}
                </Text>
                <Text class="text-sm font-medium text-foreground" style={cellStyle(76, "right")}>
                  {fmtPrice(signal().triggerClose)}
                </Text>
                <Text class="text-sm font-medium" style={{ ...cellStyle(74, "right"), color: DOWN }}>
                  {fmtPercent(signal().breachPercent)}
                </Text>
                <View class="flex-1" />
                <Text class="text-xs text-muted-foreground" style={{ width: 78, textAlign: "right" }}>
                  {`${signal().barsBetween} 日`}
                </Text>
              </View>
            </If>
          )}
        </Each>
      </If>
    </View>
  );
}
