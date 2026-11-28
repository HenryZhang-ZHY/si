import { computed, effect, signal, Text, View } from "nsh";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Heart, Icon, Replace } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import { buildChartModel, type ChartSeries } from "../lib/chart";
import { analyzeAll, recentSignals, type MaAnalysis } from "../lib/divergence";
import { analyseQuarterly } from "../lib/quarterly";
import { changeColor, fmtPercent, fmtPrice, fmtYi } from "../lib/format";
import { parsePeriods } from "../lib/params";
import {
  cancelOnReclaim,
  failures,
  isFavorite,
  loadSymbol,
  pending,
  periods,
  setCancelOnReclaim,
  setPeriods,
  snapshots,
  toggleFavorite,
} from "../lib/store";
import { ChartReadout, KLineChart } from "../ui/KLineChart";
import { MaCard } from "../ui/MaCard";
import { SignalList } from "../ui/SignalList";

const AMBER_FG = "#9a6700";
const GREY_FG = "#5c6672";
const RANGES = [60, 120, 250];

/** A numbered line of the rule card. */
function RuleLine(props: { index: string; title: string; body: string; tone: string }) {
  return (
    <View class="flex-row gap-2">
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: props.tone,
          marginTop: 1,
        }}
      >
        <Text class="text-xs font-semibold" style={{ color: "#ffffff" }}>
          {props.index}
        </Text>
      </View>
      <View class="flex-1 gap-1">
        <Text class="text-xs font-medium text-foreground">{props.title}</Text>
        <Text class="text-xs text-muted-foreground">{props.body}</Text>
      </View>
    </View>
  );
}

/** The chart's range pill. */
function Pill(props: { label: string; active: boolean; onPress: () => void }) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      style={{
        paddingLeft: 9,
        paddingRight: 9,
        paddingTop: 3,
        paddingBottom: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: props.active ? "#1f2328" : "#dfe3e7",
        backgroundColor: props.active ? "#1f2328" : "#ffffff",
      }}
    >
      <Text class="text-xs font-medium" style={{ color: props.active ? "#ffffff" : GREY_FG }}>
        {props.label}
      </Text>
    </View>
  );
}

/** One symbol: its quote, every configured MA, the K line and the signal feed. */
export function SymbolPage(props: { code: () => string; compact: () => boolean }) {
  const range = signal(120);
  const cursor = signal<number | null>(null);
  const addInput = signal("");

  /**
   * Everything this page draws, in one computed. Its reads of `snapshots`,
   * `periods` and `cancelOnReclaim` are what the page follows; deriving it in
   * a second computed would make NSH track those signals for the outer one.
   */
  const view = computed(() => {
    const code = props.code();
    const snapshot = snapshots()[code] ?? null;
    const analyses =
      snapshot === null ? [] : analyzeAll(snapshot.bars, periods(), { cancelOnReclaim: cancelOnReclaim() });
    const compact = props.compact();

    const rows: MaAnalysis[][] = [];
    for (let index = 0; index < analyses.length; index += compact ? 2 : analyses.length) {
      rows.push(analyses.slice(index, index + (compact ? 2 : analyses.length)));
    }

    return {
      code,
      snapshot,
      analyses,
      rows,
      chart: buildChartModel(snapshot?.bars ?? [], analyses, range()),
      quarter: analyseQuarterly(snapshot?.bars ?? [], 10),
      feed: recentSignals(analyses, compact ? 16 : 30),
      armed: analyses.filter((item) => item.phase === "armed").length,
      confirmed: analyses.filter((item) => item.phase === "confirmed").length,
      total: analyses.reduce((sum, item) => sum + item.signals.length, 0),
    };
  });

  const snapshot = () => view().snapshot;
  const analysis = () => view().analyses;
  const chartModel = () => view().chart;
  const feed = () => view().feed;
  const cardRows = () => view().rows;
  const armedCount = () => view().armed;
  const confirmedCount = () => view().confirmed;
  const totalSignals = () => view().total;
  const quarter = () => view().quarter;

  // A symbol opened for the first time is loaded here; a code change follows.
  effect(() => {
    void loadSymbol(props.code());
  });

  function addPeriods(text: string) {
    const values = parsePeriods(text, []);
    if (values.length === 0) {
      addInput.set("");
      return;
    }
    setPeriods([...new Set([...periods(), ...values])].sort((a, b) => a - b).slice(0, 6));
    addInput.set("");
  }

  function removePeriod(value: number) {
    if (periods().length <= 1) return;
    setPeriods(periods().filter((period) => period !== value));
  }

  return (
    <View class="gap-4">
      {/* quote */}
      <View class="gap-2">
        <View class="flex-row items-start justify-between gap-3">
          <View class="gap-1">
            <Text class="text-lg font-semibold text-foreground">
              {snapshot() === null ? props.code() : `${snapshot()!.name} ${snapshot()!.code}`}
            </Text>
            <View class="flex-row items-end gap-2">
              <Text
                class="font-semibold"
                style={{
                  fontSize: props.compact() ? 30 : 34,
                  color: changeColor(snapshot()?.quote?.changePercent ?? null),
                }}
              >
                {fmtPrice(
                  snapshot()?.quote?.price ??
                    (snapshot() === null ? null : snapshot()!.bars[snapshot()!.bars.length - 1].close),
                )}
              </Text>
              <Text class="text-base" style={{ color: changeColor(snapshot()?.quote?.changePercent ?? null) }}>
                {fmtPercent(snapshot()?.quote?.changePercent ?? null)}
              </Text>
            </View>
          </View>
          <View class="flex-row items-center gap-1">
            <IconButton
              variant="ghost"
              icon={Heart}
              selected={isFavorite(props.code())}
              accessibilityLabel={isFavorite(props.code()) ? "取消收藏" : "加入收藏"}
              onPress={() => toggleFavorite(props.code())}
            />
            <IconButton
              variant="ghost"
              icon={Replace}
              accessibilityLabel="刷新行情"
              onPress={() => void loadSymbol(props.code(), true)}
            />
          </View>
        </View>

        <Text class="text-xs text-muted-foreground">
          {snapshot() === null
            ? pending()[props.code()] === true
              ? "读取中…"
              : failures()[props.code()] || "还没有数据"
            : `${snapshot()!.lastDate} · 前复权 · ${snapshot()!.bars.length} 根 · ${snapshot()!.loadedAt} 更新`}
        </Text>

        <If when={snapshot()?.quote}>
          {(quote) => (
            <Text class="text-xs" style={{ color: changeColor(quote().mainNetRatio) }}>
              {`主力净流入 ${fmtYi(quote().mainNet)}（${fmtPercent(quote().mainNetRatio)}）`}
            </Text>
          )}
        </If>
      </View>

      <If
        when={failures()[props.code()] === undefined || failures()[props.code()] === ""}
        else={
          <View
            style={{ borderRadius: 10, borderWidth: 1, borderColor: "#f3c2c2", backgroundColor: "#fdeff0", padding: 12 }}
            class="gap-2"
          >
            <Text class="text-sm font-medium" style={{ color: "#c92a2a" }}>
              {`读取失败：${failures()[props.code()]}`}
            </Text>
            <View onPress={() => void loadSymbol(props.code(), true)} role="button" style={{ alignSelf: "flex-start" }}>
              <Text class="text-sm font-medium text-primary">重试</Text>
            </View>
          </View>
        }
      >
        {/* MA setting: chips you can remove, a field to add one */}
        <View class="flex-row flex-wrap items-center gap-2">
          <Text class="text-xs font-medium text-muted-foreground">均线</Text>
          <Each of={periods()}>
            {(value) => (
              <View
                class="flex-row items-center gap-1"
                style={{
                  borderWidth: 1,
                  borderColor: "#dfe3e7",
                  borderRadius: 999,
                  backgroundColor: "#ffffff",
                  paddingLeft: 9,
                  paddingRight: 5,
                  paddingTop: 2,
                  paddingBottom: 2,
                }}
              >
                <Text class="text-xs font-medium text-foreground">{`MA${value()}`}</Text>
                <View
                  onPress={() => removePeriod(value())}
                  role="button"
                  style={{
                    width: 15,
                    height: 15,
                    borderRadius: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: periods().length > 1 ? "#f1f3f5" : "#fafbfc",
                  }}
                >
                  <Text class="text-xs" style={{ color: periods().length > 1 ? GREY_FG : "#c9d0d8" }}>
                    ×
                  </Text>
                </View>
              </View>
            )}
          </Each>
          <View
            style={{
              borderWidth: 1,
              borderColor: "#dfe3e7",
              borderRadius: 999,
              backgroundColor: "#ffffff",
              width: 104,
              paddingLeft: 9,
              paddingRight: 9,
            }}
          >
            <Input
              value={addInput()}
              onChange={(event) => addInput.set(event.value)}
              onSubmit={() => addPeriods(addInput())}
              placeholder="+ 加一条"
              maxLength={20}
              keyboardType="numbers-and-punctuation"
            />
          </View>
          <Text class="text-xs text-muted-foreground">2–500，最多 6 条，回车添加</Text>
        </View>

        {/* the state of every configured MA */}
        <Each of={cardRows()} key={(row: MaAnalysis[]) => row[0]?.ma ?? 0}>
          {(row) => (
            <View class="flex-row gap-3">
              <Each of={row()} key={(item: MaAnalysis) => item.ma}>
                {(item) => <MaCard analysis={item} />}
              </Each>
              <If when={row().length === 1}>
                <View class="flex-1" />
              </If>
            </View>
          )}
        </Each>

        {/* one line about the cards above */}
        <View class="flex-row flex-wrap items-center gap-3">
          <View class="flex-row items-center gap-1">
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#d99a12" }} />
            <Text class="text-xs text-muted-foreground">{`待确认 ${armedCount()} 条 · 收盘已跌破 MA，等破低点`}</Text>
          </View>
          <View class="flex-row items-center gap-1">
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#c92a2a" }} />
            <Text class="text-xs text-muted-foreground">{`已确认 ${confirmedCount()} 条 · 跌破低点，出过信号`}</Text>
          </View>
          <View class="flex-1" />
          <If when={quarter().ma !== null && quarter().deviation !== null}>
            <Badge tone={quarter().deviation! < 0 ? "success" : "neutral"}>
              {`季 MA10 ${fmtPrice(quarter().ma)} · ${quarter().deviation! < 0 ? "低于" : "高于"} ${Math.abs(
                quarter().deviation!,
              ).toFixed(1)}% · ${quarter().lastQuarter ?? ""}`}
            </Badge>
          </If>
          <If when={!props.compact()}>
            <Text class="text-xs text-muted-foreground">
              {snapshot() === null
                ? "等待数据"
                : `${snapshot()!.firstDate} 起 · ${snapshot()!.bars.length} 个交易日 · 前复权`}
            </Text>
          </If>
        </View>

        {/* the K line, with the MAs and the divergence marks on it */}
        <Card class="gap-2 p-4">
          <View class="flex-row items-center justify-between">
            <Text class="text-sm font-semibold text-foreground">K 线 · 收盘与均线</Text>
            <View class="flex-row items-center gap-2">
              <Each of={RANGES}>
                {(value) => (
                  <Pill label={`${value()} 日`} active={range() === value()} onPress={() => range.set(value())} />
                )}
              </Each>
            </View>
          </View>

          <ChartReadout model={chartModel} cursor={cursor} compact={props.compact} />
          <KLineChart
            model={chartModel}
            cursor={cursor}
            onCursor={(index) => cursor.set(index)}
            height={props.compact() ? 200 : 260}
            compact={props.compact}
          />

          <View class="flex-row flex-wrap items-center gap-3">
            <Each of={chartModel().series} key={(line: ChartSeries) => line.ma}>
              {(line) => (
                <View class="flex-row items-center gap-1">
                  <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: line().color }} />
                  <Text class="text-xs text-muted-foreground">{`MA${line().ma}`}</Text>
                </View>
              )}
            </Each>
            <View class="flex-row items-center gap-1">
              <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: "#8a94a0" }} />
              <Text class="text-xs text-muted-foreground">预警日低点（虚线即关键位）</Text>
            </View>
            <View class="flex-row items-center gap-1">
              <View style={{ width: 7, height: 7, backgroundColor: "#e5484d", transform: [{ rotate: "45deg" }] }} />
              <Text class="text-xs text-muted-foreground">确认信号</Text>
            </View>
            <View class="flex-1" />
            <Text class="text-xs text-muted-foreground">按住拖动看图上的数值</Text>
          </View>
        </Card>

        {/* signals + the rule it follows */}
        <View class={props.compact() ? "gap-3" : "flex-row items-start gap-4"}>
          <Card class="flex-1 gap-3 p-4">
            <View class="flex-row items-center justify-between">
              <Text class="text-sm font-semibold text-foreground">背离信号</Text>
              <Text class="text-xs text-muted-foreground">{`最近 ${feed().length} 条 · 共 ${totalSignals()} 条`}</Text>
            </View>
            <SignalList signals={feed} lastDate={() => snapshot()?.lastDate ?? ""} compact={props.compact} />
          </Card>

          <View style={props.compact() ? { width: "100%" } : { width: 300 }} class="gap-3">
            <Card class="gap-3 p-4">
              <Text class="text-sm font-semibold text-foreground">判定规则</Text>
              <RuleLine
                index="1"
                tone="#8d99a6"
                title="一次收盘跌破 MA：只算预警"
                body="记下这一天的盘中最低点，它才是后面的关键位（图上的虚线）。"
              />
              <RuleLine
                index="2"
                tone="#d99a12"
                title="再有一次收盘跌破该低点：确认背离"
                body="收盘价严格低于预警日的盘中低点才确认，信号出现在当天（图上的菱形）。"
              />
              <RuleLine
                index="3"
                tone="#c92a2a"
                title="收盘回到 MA 上方：预警作废"
                body={
                  cancelOnReclaim()
                    ? "当前：回到 MA 上方就取消本次预警，等下一次跌破 MA。"
                    : "当前：不取消，预警一直挂着，直到收盘跌破低点。"
                }
              />
              <View class="flex-row items-center justify-between">
                <Text class="text-xs text-muted-foreground">回到 MA 上方作废</Text>
                <View
                  onPress={() => setCancelOnReclaim(!cancelOnReclaim())}
                  role="switch"
                  style={{
                    borderRadius: 999,
                    paddingLeft: 10,
                    paddingRight: 10,
                    paddingTop: 3,
                    paddingBottom: 3,
                    backgroundColor: cancelOnReclaim() ? "#e8f5ee" : "#f1f3f5",
                  }}
                >
                  <Text class="text-xs font-medium" style={{ color: cancelOnReclaim() ? "#2f9e77" : GREY_FG }}>
                    {cancelOnReclaim() ? "开启" : "关闭"}
                  </Text>
                </View>
              </View>
            </Card>

            <Card class="gap-2 p-4">
              <Text class="text-sm font-semibold text-foreground">数据</Text>
              <Text class="text-xs text-muted-foreground">stock-sdk 日线（东财为主源，前复权）</Text>
              <Text class="text-xs text-muted-foreground">
                {snapshot() === null
                  ? "还没有数据"
                  : `${snapshot()!.firstDate} 起 ${snapshot()!.bars.length} 个交易日，最近 ${snapshot()!.lastDate}`}
              </Text>
              <Text class="text-xs text-muted-foreground">行情有延迟，仅作研究，不构成投资建议。</Text>
            </Card>
          </View>
        </View>
      </If>
    </View>
  );
}
