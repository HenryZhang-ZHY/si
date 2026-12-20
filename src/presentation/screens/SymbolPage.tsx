import { computed, effect, signal, Text, untracked, View } from "nsh";
import type { JSX } from "nsh";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented, SegmentedItem, SegmentedList } from "@/components/ui/segmented";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ChevronDown, ChevronUp, Heart, RefreshCw, X, Icon } from "@/lib/ui/icons";
import { colors, focusRing } from "@/lib/ui/theme";
import type { MaSummary, SignalSummary } from "../../application/dto";
import type { SymbolState } from "../state/view-models";
import { buildChartModel, type ChartSeries } from "../../domain/chart";
import { analyzeAll } from "../../domain/divergence";
import { parsePeriods } from "../../domain/ma-periods";
import { scaleGap } from "../../domain/distance";
import { fmtDay, fmtPercent, fmtPrice, fmtYi } from "../format";
import { ARMED, ARMED_BG, CONFIRMED, DOWN, QUIET, UP, maColor, marketColor } from "../palette";
import {
  cancelOnReclaim,
  isInPool,
  loadSymbol,
  periods,
  setCancelOnReclaim,
  setPeriods,
  toggleFavorite,
} from "../state/store";
import { symbolView } from "../state/selectors";
import { ChartReadout, KLineChart } from "../ui/KLineChart";
import { DistanceGauge, FlatGauge, StateChip } from "../ui/DistanceGauge";

/** 一条均线在状态块里的一行：名字、值、刻度、偏离、状态。 */
function MaLine(props: { line: () => MaSummary; compact: () => boolean }) {
  const line = () => props.line();
  const distance = () => line().distancePercent ?? 0;
  const half = () => scaleGap(distance());
  const price = () => (distance() < 0 ? 50 - half() : 50 + half());
  const tone = () => (line().phase === "armed" ? "armed" : line().phase === "confirmed" ? "confirmed" : "quiet");
  const color = () => (distance() < 0 ? DOWN : QUIET);
  const percentText = () => `${distance() > 0 ? "+" : ""}${distance().toFixed(2)}%`;
  const stateText = () => (line().phase === "armed" ? "待确认" : line().phase === "confirmed" ? "已确认" : "上方");
  const fallNeeded = () => {
    const close = line().close ?? 0;
    const level = line().keyLevel ?? 0;
    if (close <= 0) return 0;
    return Math.max(0, ((close - level) / close) * 100);
  };

  if (props.compact()) {
    return (
      <View style={{ paddingTop: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View class="flex-row items-center gap-2">
          <Text class="text-xs font-medium text-muted-foreground" style={{ width: 40 }}>
            {`MA${line().ma}`}
          </Text>
          <Text class="text-base font-semibold text-foreground">{fmtPrice(line().maValue)}</Text>
          <Text class="text-xs font-medium" style={{ color: color() }}>
            {percentText()}
          </Text>
          <View class="flex-1" />
          <StateChip tone={tone()} text={stateText()} />
        </View>
        <View style={{ paddingTop: 6 }}>
          <If when={line().maValue !== null && line().close !== null} else={<FlatGauge />}>
            <DistanceGauge price={price()} level={50} tone={tone()} weight={3} />
          </If>
        </View>
        <If when={line().phase === "armed" && line().keyLevel !== null}>
          <Text class="text-xs" style={{ color: ARMED, paddingTop: 4 }}>
            {`关键位 ${fmtPrice(line().keyLevel)} · 再跌 ${fallNeeded().toFixed(2)}% 触发`}
          </Text>
        </If>
      </View>
    );
  }

  return (
    <View style={{ paddingTop: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View class="flex-row items-center gap-2">
        <Text class="text-xs font-medium text-muted-foreground" style={{ width: 40 }}>
          {`MA${line().ma}`}
        </Text>
        <Text class="text-sm font-semibold text-foreground" style={{ width: 46 }}>
          {fmtPrice(line().maValue)}
        </Text>
        <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          <If when={line().maValue !== null && line().close !== null} else={<FlatGauge />}>
            <DistanceGauge price={price()} level={50} tone={tone()} weight={2} />
          </If>
        </View>
        <Text class="text-xs font-medium" style={{ width: 50, textAlign: "right", color: color() }}>
          {percentText()}
        </Text>
        <View style={{ width: 58, alignItems: "center" }}>
          <StateChip tone={tone()} text={stateText()} />
        </View>
      </View>
      <If when={line().phase === "armed" && line().keyLevel !== null}>
        <View class="flex-row items-center gap-2" style={{ paddingTop: 2 }}>
          <View style={{ width: 40 }} />
          <Text class="text-xs" style={{ color: ARMED }}>
            {`关键位 ${fmtPrice(line().keyLevel)} · 再跌 ${fallNeeded().toFixed(2)}% 触发`}
          </Text>
        </View>
      </If>
    </View>
  );
}

/** 信号行：日期、均线、一句证据、破位幅度。 */
function SignalRow(props: { signal: () => SignalSummary; fresh: () => boolean }) {
  return (
    <View style={{ paddingTop: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View class="flex-row items-center gap-2">
        <Text class="text-sm font-medium text-foreground">{props.signal().triggerDate}</Text>
        <Text class="text-xs text-muted-foreground">{`MA${props.signal().ma}`}</Text>
        <If when={props.fresh()}>
          <Badge tone="warning" size="sm">
            新
          </Badge>
        </If>
        <View class="flex-1" />
        <Text class="text-xs font-medium" style={{ color: DOWN }}>
          {fmtPercent(props.signal().breachPercent)}
        </Text>
      </View>
      <Text class="text-xs text-muted-foreground" style={{ paddingTop: 2 }}>
        {`预警 ${fmtDay(props.signal().armDate)} 低点 ${fmtPrice(props.signal().armLow)} → 收 ${fmtPrice(
          props.signal().triggerClose,
        )} · ${props.signal().barsBetween} 日后确认`}
      </Text>
    </View>
  );
}

/** 可折叠分区：整行可点，触摸区至少 48，展开状态给读屏。 */
function Section(props: {
  title: string;
  summary?: () => string;
  open: () => boolean;
  onToggle: () => void;
  children?: JSX.Element;
}) {
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
      <View
        role="button"
        accessibilityLabel={props.title}
        accessibilityState={{ expanded: props.open() }}
        onPress={props.onToggle}
        activeStyle={{ backgroundColor: colors.muted }}
        focusVisibleStyle={focusRing()}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: 48,
          paddingLeft: 4,
          paddingRight: 4,
          borderRadius: 8,
        }}
      >
        <Text class="text-sm font-semibold text-foreground">{props.title}</Text>
        <View class="flex-1" />
        <If when={props.summary !== undefined}>
          <Text
            class="text-xs text-muted-foreground"
            style={{ flexShrink: 1, numberOfLines: 1 }}
          >
            {props.summary?.() ?? ""}
          </Text>
        </If>
        <Icon icon={props.open() ? ChevronUp : ChevronDown} size={16} tint={colors.mutedForeground} />
      </View>
      <If when={props.open()}>
        <View style={{ paddingTop: 4, paddingBottom: 12, paddingLeft: 4, paddingRight: 4 }}>
          {props.children}
        </View>
      </If>
    </View>
  );
}

/** 一只股票：报价、每条均线的状态、日 K、季线结论与折叠的证据。 */
export function SymbolPage(props: { code: () => string; compact: () => boolean }) {
  const range = signal(120);
  const cursor = signal<number | null>(null);
  const addInput = signal("");
  const settingsOpen = signal(false);
  const signalsOpen = signal(false);
  const rulesOpen = signal(false);
  const dataOpen = signal(false);
  const refreshing = signal(false);

  const view = computed<SymbolState>(() => symbolView(props.code()));

  // 打开任何一只股票（包括没收藏的）都确保日线会加载；已加载/进行中则由 store 去重。
  effect(() => {
    const code = props.code();
    if (code === "") return;
    untracked(() => {
      void loadSymbol(code);
    });
  });

  const chart = computed(() => {
    const bars = view().bars;
    if (bars.length === 0) return buildChartModel([], [], range());
    return buildChartModel(bars, analyzeAll(bars, periods(), { cancelOnReclaim: cancelOnReclaim() }), range());
  });

  const armedCount = computed(() => view().ma.filter((line) => line.phase === "armed").length);
  const confirmedCount = computed(() => view().ma.filter((line) => line.phase === "confirmed").length);

  const lastSignal = computed(() => {
    let best = "";
    for (const line of view().ma) {
      const date = line.lastSignalDate ?? "";
      if (date > best) best = date;
    }
    return best;
  });

  const headline = computed(() => {
    const lines = view().ma;
    if (lines.length === 0) return "还没有足够的数据";
    if (armedCount() > 0) return `${armedCount()} 条待确认`;
    if (confirmedCount() === lines.length) return `全部 ${lines.length} 条均线跌破`;
    if (confirmedCount() > 0) return `${confirmedCount()} 条已确认`;
    return "收盘在均线上方";
  });

  const quarterText = computed(() => {
    const value = view().quarter;
    if (value === null || value.ma === null || value.deviation === null) return "";
    return `季 MA10 ${fmtPrice(value.ma)} · 现价${value.deviation < 0 ? "低于" : "高于"}它 ${Math.abs(value.deviation).toFixed(1)}%`;
  });

  const meta = computed(() => {
    const value = view();
    if (value.lastDate === "") return value.loading ? "读取中…" : "还没有数据";
    return `${value.lastDate} · 前复权 · ${value.loadedAt} 更新`;
  });

  const canAddPeriod = () => parsePeriods(addInput(), []).length > 0 && periods().length < 6;

  async function refresh() {
    if (refreshing()) return;
    refreshing.set(true);
    try {
      await loadSymbol(props.code(), true);
    } finally {
      refreshing.set(false);
    }
  }

  function addPeriods(text: string) {
    const values = parsePeriods(text, []);
    if (values.length === 0 || periods().length >= 6) {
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

  // 「收藏」文案保留，作用对象是股票池：在池子里就是已收藏。
  const favorite = () => isInPool(props.code());

  return (
    <View style={{ gap: 16, width: "100%", minWidth: 0 }}>
      {/* 报价与操作 */}
      <View style={{ gap: 8 }}>
        <View class="flex-row items-baseline flex-wrap gap-2">
          <Text
            style={{
              fontSize: 32,
              fontWeight: "700",
              fontVariant: ["tabular-nums"],
              color: marketColor(view().changePercent),
            }}
          >
            {fmtPrice(view().price)}
          </Text>
          <Text class="text-base font-semibold" style={{ color: marketColor(view().changePercent) }}>
            {fmtPercent(view().changePercent)}
          </Text>
          <View class="flex-1" />
          <If when={view().mainNet !== null}>
            <Text class="text-xs" style={{ color: marketColor(view().mainNetRatio) }}>
              {`主力 ${fmtYi(view().mainNet)}`}
            </Text>
          </If>
        </View>

        <Text class="text-xs text-muted-foreground">{meta()}</Text>

        <View class="flex-row items-center flex-wrap gap-2" style={{ paddingTop: 2 }}>
          <Button
            variant={favorite() ? "secondary" : "outline"}
            size="sm"
            icon={Heart}
            onPress={() => toggleFavorite(props.code())}
            accessibilityLabel={favorite() ? "取消收藏" : "加入收藏"}
          >
            {favorite() ? "已收藏" : "收藏"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            busy={refreshing()}
            onPress={() => void refresh()}
            accessibilityLabel="刷新行情"
          >
            刷新
          </Button>
          <If when={view().bars.length > 0}>
            <Text class="text-xs text-muted-foreground">{`${view().bars.length} 根日线`}</Text>
          </If>
        </View>

        <If when={view().failed}>
          <View
            class="flex-row items-center gap-1"
            style={{
              backgroundColor: ARMED_BG,
              borderRadius: 8,
              paddingLeft: 10,
              paddingRight: 2,
            }}
          >
            <Text class="text-xs" style={{ color: ARMED, flexGrow: 1, flexShrink: 1 }}>
              {view().fromCache ? `刷新失败，显示 ${view().loadedAt} 的数据` : "读取失败，请重试"}
            </Text>
            <Button variant="ghost" size="sm" onPress={() => void refresh()}>
              重试
            </Button>
          </View>
        </If>
      </View>

      {/* 均线状态 */}
      <View
        style={{
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 12,
          paddingLeft: 14,
          paddingRight: 14,
          paddingTop: 10,
          paddingBottom: 4,
          backgroundColor: colors.card,
        }}
      >
        <View class="flex-row items-center gap-2" style={{ minHeight: 40 }}>
          <Text class="text-sm font-semibold text-foreground">{headline()}</Text>
          <View class="flex-1" />
          <If when={lastSignal() !== ""}>
            <Text class="text-xs text-muted-foreground">{`上次信号 ${fmtDay(lastSignal())}`}</Text>
          </If>
          <Button
            variant="ghost"
            size="sm"
            onPress={() => settingsOpen.set(true)}
            accessibilityLabel="均线设置"
          >
            设置
          </Button>
        </View>
        <Each of={view().ma} key={(line: MaSummary) => line.ma}>
          {(line) => <MaLine line={line} compact={props.compact} />}
        </Each>
        <If when={view().ma.length === 0}>
          <Text class="text-xs text-muted-foreground" style={{ paddingTop: 4, paddingBottom: 10 }}>
            {view().loading ? "正在读取行情…" : "数据不够算均线"}
          </Text>
        </If>
      </View>

      {/* 日 K */}
      <View
        style={{
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 12,
          padding: props.compact() ? 10 : 12,
          gap: 10,
          backgroundColor: colors.card,
        }}
      >
        <View class="flex-row items-center gap-2">
          <Text class="text-sm font-semibold text-foreground">日线 · 收盘与均线</Text>
          <View class="flex-1" />
          <Segmented value={String(range())} onValueChange={(value) => range.set(Number(value))}>
            <SegmentedList>
              <SegmentedItem value="60">60 日</SegmentedItem>
              <SegmentedItem value="120">120 日</SegmentedItem>
              <SegmentedItem value="250">250 日</SegmentedItem>
            </SegmentedList>
          </Segmented>
        </View>
        <ChartReadout model={chart} cursor={cursor} compact={props.compact} />
        <KLineChart
          model={chart}
          cursor={cursor}
          onCursor={(index) => cursor.set(index)}
          height={props.compact() ? 240 : 300}
          compact={props.compact}
        />
        <View class="flex-row flex-wrap items-center" style={{ gap: 8 }}>
          <Each of={chart().series} key={(line: ChartSeries) => line.ma}>
            {(line) => (
              <View class="flex-row items-center gap-1">
                <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: maColor(line().ma) }} />
                <Text class="text-xs text-muted-foreground">{`MA${line().ma}`}</Text>
              </View>
            )}
          </Each>
          <View class="flex-row items-center gap-1">
            <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: "#8a94a0" }} />
            <Text class="text-xs text-muted-foreground">预警低点</Text>
          </View>
          <View class="flex-row items-center gap-1">
            <View style={{ width: 7, height: 7, backgroundColor: UP, transform: [{ rotate: "45deg" }] }} />
            <Text class="text-xs text-muted-foreground">确认</Text>
          </View>
          <View class="flex-1" />
        </View>
      </View>

      {/* 季线 */}
      <If when={quarterText() !== ""}>
        <View
          class="flex-row items-center gap-2"
          style={{
            backgroundColor: colors.surface,
            borderRadius: 12,
            paddingLeft: 12,
            paddingRight: 12,
            paddingTop: 10,
            paddingBottom: 10,
          }}
        >
          <Text class="text-xs text-muted-foreground" style={{ flexGrow: 1, flexShrink: 1 }}>
            {quarterText()}
          </Text>
          <If when={(view().quarter?.deviation ?? 0) < 0}>
            <View
              style={{
                borderRadius: 999,
                backgroundColor: CONFIRMED,
                paddingLeft: 6,
                paddingRight: 6,
                paddingTop: 2,
                paddingBottom: 2,
              }}
            >
              <Text class="text-xs font-medium" style={{ color: "#ffffff" }}>
                买点区
              </Text>
            </View>
          </If>
          <Text class="text-xs text-muted-foreground">{view().quarter?.lastQuarter ?? ""}</Text>
        </View>
      </If>

      {/* 证据：折叠 */}
      <View>
        <Section
          title="背离信号"
          summary={() => `最近 ${view().signals.length} 条 · 共 ${view().signalTotal} 条`}
          open={signalsOpen}
          onToggle={() => signalsOpen.set(!signalsOpen())}
        >
          <Each of={view().signals} key={(signal: SignalSummary) => `${signal.ma}-${signal.triggerDate}`}>
            {(signal) => <SignalRow signal={signal} fresh={() => signal().triggerDate === view().lastDate} />}
          </Each>
          <If when={view().signals.length === 0}>
            <Text class="text-xs text-muted-foreground" style={{ paddingTop: 6 }}>
              {view().loading ? "读取中…" : "所选均线在现有数据里没有出现过背离"}
            </Text>
          </If>
        </Section>

        <Section
          title="怎么算的"
          summary={() => (cancelOnReclaim() ? "回到 MA 上方作废" : "预警一直挂着")}
          open={rulesOpen}
          onToggle={() => rulesOpen.set(!rulesOpen())}
        >
          <View style={{ gap: 8 }}>
            <Text class="text-xs text-muted-foreground">
              1. 一次收盘跌破 MA：只算预警，记下这天的盘中低点，它才是关键位（图上的虚线）。
            </Text>
            <Text class="text-xs text-muted-foreground">
              2. 再有一次收盘跌破该低点：确认背离，信号出现在当天（图上的菱形）。
            </Text>
            <Text class="text-xs text-muted-foreground">
              {cancelOnReclaim()
                ? "3. 收盘回到 MA 上方：预警作废，等下一次跌破 MA。"
                : "3. 收盘回到 MA 上方：不取消，预警一直挂着，直到收盘跌破低点。"}
            </Text>
            <Text class="text-xs text-muted-foreground">
              4. 季 K 的 MA10 = 最近 10 个季度收盘价的均值（约 2 年半）；偏离 =（最新价 − 季 MA10）/ 季 MA10，负数在买点区。
            </Text>
            <View
              role="switch"
              accessibilityLabel="回到 MA 上方作废"
              accessibilityState={{ checked: cancelOnReclaim() }}
              onPress={() => setCancelOnReclaim(!cancelOnReclaim())}
              activeStyle={{ backgroundColor: colors.muted }}
              focusVisibleStyle={focusRing()}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 48,
                paddingLeft: 8,
                paddingRight: 8,
                borderRadius: 8,
              }}
            >
              <Text class="text-xs text-muted-foreground" style={{ flexGrow: 1, flexShrink: 1 }}>
                回到 MA 上方作废
              </Text>
              <View
                style={{
                  width: 46,
                  height: 28,
                  borderRadius: 14,
                  alignItems: cancelOnReclaim() ? "flex-end" : "flex-start",
                  justifyContent: "center",
                  paddingLeft: 3,
                  paddingRight: 3,
                  backgroundColor: cancelOnReclaim() ? CONFIRMED : colors.border,
                }}
              >
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.card }} />
              </View>
            </View>
          </View>
        </Section>

        <Section
          title="数据"
          summary={() => `${view().bars.length} 根日线`}
          open={dataOpen}
          onToggle={() => dataOpen.set(!dataOpen())}
        >
          <View style={{ gap: 4 }}>
            <Text class="text-xs text-muted-foreground">stock-sdk 日线（东财为主源，前复权）</Text>
            <Text class="text-xs text-muted-foreground">
              {view().firstDate === "" ? "还没有数据" : `${view().firstDate} 起，最近 ${view().lastDate}`}
            </Text>
            <Text class="text-xs text-muted-foreground">行情有延迟，仅作研究，不构成投资建议。</Text>
          </View>
        </Section>
      </View>

      {/* 均线设置 */}
      <Sheet open={settingsOpen()} onOpenChange={(event) => settingsOpen.set(event.open)}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>均线设置</SheetTitle>
            <SheetDescription>最多 6 条，2–500 之间；改完立刻重算这一页。</SheetDescription>
          </SheetHeader>
          <View style={{ gap: 12, paddingTop: 4 }}>
            <View class="flex-row flex-wrap items-center gap-2">
              <Each of={periods()}>
                {(value) => (
                  <View
                    class="flex-row items-center gap-1"
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 999,
                      paddingLeft: 12,
                      paddingRight: 4,
                      height: 40,
                    }}
                  >
                    <Text class="text-sm font-medium text-foreground">{`MA${value()}`}</Text>
                    <IconButton
                      icon={X}
                      size="xs"
                      disabled={periods().length <= 1}
                      accessibilityLabel={`移除 MA${value()}`}
                      onPress={() => removePeriod(value())}
                    />
                  </View>
                )}
              </Each>
            </View>
            <View class="flex-row items-center gap-2">
              <View style={{ flex: 1 }}>
                <Input
                  value={addInput()}
                  onChange={(event) => addInput.set(event.value)}
                  onSubmit={() => addPeriods(addInput())}
                  placeholder="加一条，如 120"
                  maxLength={20}
                  keyboardType="numbers-and-punctuation"
                />
              </View>
              <Button disabled={!canAddPeriod()} onPress={() => addPeriods(addInput())}>
                添加
              </Button>
            </View>
            <Text class="text-xs text-muted-foreground">
              {`2–500，最多 6 条（当前 ${periods().length}/6），回车或点添加`}
            </Text>
          </View>
        </SheetContent>
      </Sheet>
    </View>
  );
}
