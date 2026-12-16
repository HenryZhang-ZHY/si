import { computed, signal, Text, View } from "nsh";
import { Button, IconButton } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Segmented, SegmentedItem, SegmentedList } from "@/components/ui/segmented";
import { ChevronRight, Heart, Plus, RefreshCw, Icon } from "@/lib/ui/icons";
import { colors, focusRing } from "@/lib/ui/theme";
import { favorites, refreshWatchlist } from "../state/store";
import { latestLoadedAt, symbolView } from "../state/selectors";
import { fmtPercent, fmtPrice } from "../format";
import { ARMED, CONFIRMED, QUIET, marketColor } from "../palette";
import { breachDepth, fallToTrigger, nearestBelow } from "../../domain/distance";
import { StateChip } from "../ui/DistanceGauge";

/** 一行的状态：先看有没有待确认，再看已确认，最后才是均线上方。 */
type Phase = "armed" | "confirmed" | "above";

interface Row {
  code: string;
  name: string;
  price: string;
  priceColor: string;
  change: string;
  changeTone: string;
  phase: Phase;
  /** 状态格里的字：待确认 / 已确认 3 / 均线上方 */
  stateText: string;
  /** 距离那一格：还差 1.16% / 已破 3.30% / 距 1.4% */
  gapText: string;
  gapColor: string;
  /** 排序用的有符号值：正数=上方还有空间，负数=已经破了。 */
  gapPercent: number;
  loading: boolean;
  failed: boolean;
}

const STATE_ORDER: Record<Phase, number> = { armed: 0, confirmed: 1, above: 2 };

/** 一只股票现在该显示的那一行。 */
function buildRow(code: string): Row {
  const view = symbolView(code);
  const price = view.price;
  const armed = view.ma.filter((line) => line.phase === "armed" && line.keyLevel !== null && line.keyLevel > 0);
  const confirmed = view.ma.filter((line) => line.phase === "confirmed");
  const phase: Phase = armed.length > 0 ? "armed" : confirmed.length > 0 ? "confirmed" : "above";

  let gapPercent = 0;
  let gapText = "—";
  let gapColor: string = QUIET;

  if (armed.length > 0) {
    // 离触发最近的那条均线：现价再跌多少才跌破它的关键位。
    let best: number | null = null;
    for (const line of armed) {
      const need = fallToTrigger(price ?? line.close, line.keyLevel);
      if (need === null) continue;
      if (best === null || need < best) best = need;
    }
    const value = best ?? 0;
    gapPercent = value;
    gapText = `${value.toFixed(2)}%`;
    gapColor = ARMED;
  } else if (confirmed.length > 0) {
    let depth = 0;
    for (const line of confirmed) depth = Math.max(depth, breachDepth(line.lastBreachPercent) ?? 0);
    gapPercent = -depth;
    gapText = `破 ${depth.toFixed(2)}%`;
    gapColor = CONFIRMED;
  } else {
    // 均线上方：离最近那条均线还有多远。
    const nearest = nearestBelow(
      price,
      view.ma.map((line) => line.maValue),
    );
    if (nearest !== null) {
      gapPercent = nearest;
      gapText = `+${nearest.toFixed(1)}%`;
    }
  }

  let stateText = "均线上方";
  if (phase === "armed") stateText = "待确认";
  else if (phase === "confirmed") stateText = `已确认 ${confirmed.length}`;

  return {
    code,
    name: view.name,
    price: fmtPrice(price),
    priceColor: marketColor(view.changePercent),
    change: fmtPercent(view.changePercent),
    changeTone: marketColor(view.changePercent),
    phase,
    stateText,
    gapText,
    gapColor,
    gapPercent,
    loading: view.loading,
    failed: view.failed,
  };
}

function phaseAccent(phase: Phase): string {
  if (phase === "armed") return ARMED;
  if (phase === "confirmed") return CONFIRMED;
  return "transparent";
}

function stateLabel(row: Row): string {
  if (row.loading) return "读取中";
  if (row.failed && row.price === "—") return "读取失败";
  return row.stateText;
}

function CompactRow(props: { row: () => Row; first: () => boolean; onOpen: (code: string) => void }) {
  const row = () => props.row();
  const loading = () => row().loading;
  return (
    <View
      role="button"
      accessibilityLabel={`${row().name} ${row().code}，${stateLabel(row())}，${row().gapText}`}
      onPress={() => props.onOpen(row().code)}
      activeStyle={{ backgroundColor: colors.muted }}
      focusVisibleStyle={focusRing()}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 72,
        paddingLeft: 12,
        paddingRight: 10,
        paddingTop: 10,
        paddingBottom: 10,
        borderTopWidth: props.first() ? 0 : 1,
        borderTopColor: colors.border,
      }}
    >
      <View
        style={{
          width: 3,
          alignSelf: "stretch",
          borderRadius: 2,
          backgroundColor: phaseAccent(row().phase),
        }}
      />
      <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 2 }}>
        <Text class="text-base font-semibold text-foreground" style={{ numberOfLines: 1 }}>
          {row().name}
        </Text>
        <If when={row().name !== row().code}>
          <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
            {row().code}
          </Text>
        </If>
      </View>
      <View style={{ alignItems: "flex-end", gap: 2, minWidth: 58 }}>
        <Text
          class="text-base font-semibold"
          style={{ color: row().priceColor, fontVariant: ["tabular-nums"], numberOfLines: 1 }}
        >
          {loading() ? "…" : row().price}
        </Text>
        <Text
          class="text-xs"
          style={{ color: row().changeTone, fontVariant: ["tabular-nums"], numberOfLines: 1 }}
        >
          {loading() ? "" : row().change}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 3, minWidth: 68 }}>
        <If
          when={!loading() && (row().phase === "armed" || row().phase === "confirmed")}
          else={
            <Text
              class="text-xs"
              style={{
                color: row().failed && row().price === "—" ? ARMED : QUIET,
                numberOfLines: 1,
              }}
            >
              {stateLabel(row())}
            </Text>
          }
        >
          <StateChip
            tone={row().phase === "armed" ? "armed" : "confirmed"}
            text={row().stateText}
          />
        </If>
        <Text
          class="text-xs font-medium"
          style={{ color: row().gapColor, fontVariant: ["tabular-nums"], numberOfLines: 1 }}
        >
          {loading() ? "—" : row().gapText}
        </Text>
      </View>
      <Icon icon={ChevronRight} size={16} tint={colors.faint} />
    </View>
  );
}

/** 自选：一屏装下十几只，按「离触发多近」排。 */
export function WatchPage(props: { compact: () => boolean; onOpen: (code: string) => void; onAdd: () => void }) {
  const filter = signal<"all" | "near">("all");
  const refreshing = signal(false);

  const all = computed<Row[]>(() => favorites().map((favorite) => buildRow(favorite.code)));

  const counts = computed(() => {
    let armed = 0;
    let confirmed = 0;
    for (const row of all()) {
      if (row.phase === "armed") armed += 1;
      else if (row.phase === "confirmed") confirmed += 1;
    }
    return { armed, confirmed };
  });

  const rows = computed<Row[]>(() => {
    const list = filter() === "near" ? all().filter((row) => row.phase !== "above") : all();
    return [...list].sort((a, b) => {
      const order = STATE_ORDER[a.phase] - STATE_ORDER[b.phase];
      return order !== 0 ? order : a.gapPercent - b.gapPercent;
    });
  });

  const updated = () => latestLoadedAt(favorites().map((favorite) => favorite.code));

  async function refresh() {
    if (refreshing()) return;
    refreshing.set(true);
    try {
      await refreshWatchlist();
    } finally {
      refreshing.set(false);
    }
  }

  return (
    <View class="gap-3" style={{ width: "100%", minWidth: 0 }}>
      <View class="flex-row items-center flex-wrap gap-2">
        <Text class="text-xs text-muted-foreground">
          {`${favorites().length} 只 · ${counts().armed} 待确认 · ${counts().confirmed} 已确认`}
        </Text>
        <View class="flex-1" />
        <If when={updated() !== ""}>
          <Text class="text-xs text-muted-foreground">{`${updated()} 更新`}</Text>
        </If>
        <IconButton
          icon={RefreshCw}
          accessibilityLabel="刷新全部自选"
          disabled={refreshing()}
          onPress={() => void refresh()}
        />
      </View>

      <Segmented
        value={filter()}
        onValueChange={(value) => filter.set(value === "near" ? "near" : "all")}
        style={{ width: "100%" }}
      >
        <SegmentedList fill>
          <SegmentedItem value="all">{`全部 ${favorites().length}`}</SegmentedItem>
          <SegmentedItem value="near">{`要看的 ${counts().armed + counts().confirmed}`}</SegmentedItem>
        </SegmentedList>
      </Segmented>

      <If
        when={favorites().length > 0}
        else={
          <Empty class="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon icon={Heart} size={24} tint={colors.mutedForeground} />
              </EmptyMedia>
              <EmptyTitle>还没有自选</EmptyTitle>
              <EmptyDescription>把常看的股票代码粘进来，这里会按「离触发多近」排好。</EmptyDescription>
            </EmptyHeader>
            <Button icon={Plus} onPress={props.onAdd}>
              导入自选
            </Button>
          </Empty>
        }
      >
        <If
          when={props.compact()}
          else={
            <View>
              <View class="flex-row items-center border-b border-border" style={{ gap: 6, paddingBottom: 8 }}>
                <View style={{ width: 3 }} />
                <Text class="text-xs text-muted-foreground" style={{ flexGrow: 1 }}>
                  名称
                </Text>
                <Text class="text-xs text-muted-foreground" style={{ width: 52, textAlign: "right" }}>
                  现价
                </Text>
                <Text class="text-xs text-muted-foreground" style={{ width: 52, textAlign: "right" }}>
                  涨跌
                </Text>
                <Text class="text-xs text-muted-foreground" style={{ width: 68, textAlign: "center" }}>
                  状态
                </Text>
                <Text class="text-xs text-muted-foreground" style={{ width: 62, textAlign: "right" }}>
                  距触发
                </Text>
              </View>
              <Each of={rows()} key={(row: Row) => row.code}>
                {(row) => (
                  <View
                    class="flex-row items-center border-b border-border"
                    style={{
                      gap: 6,
                      minHeight: 52,
                      paddingTop: 6,
                      paddingBottom: 6,
                    }}
                    onPress={() => props.onOpen(row().code)}
                    activeStyle={{ backgroundColor: colors.muted }}
                    focusVisibleStyle={focusRing()}
                    role="button"
                    accessibilityLabel={`${row().name} ${row().code}`}
                  >
                    <View
                      style={{
                        width: 3,
                        height: 26,
                        borderRadius: 2,
                        backgroundColor: phaseAccent(row().phase),
                      }}
                    />
                    <View class="flex-row items-baseline gap-1" style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
                      <Text class="text-sm font-semibold text-foreground">{row().name}</Text>
                      <If when={row().name !== row().code}>
                        <Text class="text-xs text-muted-foreground">{row().code}</Text>
                      </If>
                    </View>
                    <Text class="text-sm font-medium" style={{ width: 52, textAlign: "right", color: row().priceColor }}>
                      {row().loading ? "…" : row().price}
                    </Text>
                    <Text class="text-xs" style={{ width: 52, textAlign: "right", color: row().changeTone }}>
                      {row().loading ? "" : row().change}
                    </Text>
                    <View style={{ width: 68, alignItems: "center" }}>
                      <If
                        when={!row().loading && (row().phase === "armed" || row().phase === "confirmed")}
                        else={
                          <Text class="text-xs" style={{ color: row().failed && row().price === "—" ? ARMED : QUIET }}>
                            {stateLabel(row())}
                          </Text>
                        }
                      >
                        <StateChip
                          tone={row().phase === "armed" ? "armed" : "confirmed"}
                          text={row().stateText}
                        />
                      </If>
                    </View>
                    <Text
                      class="text-xs font-medium"
                      style={{ width: 62, textAlign: "right", color: row().gapColor }}
                    >
                      {row().loading ? "—" : row().gapText}
                    </Text>
                  </View>
                )}
              </Each>
            </View>
          }
        >
          <View
            style={{
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 12,
              backgroundColor: colors.card,
              overflow: "hidden",
            }}
          >
            <Each of={rows()} key={(row: Row) => row.code}>
              {(row, index) => (
                <CompactRow
                  row={row}
                  first={() => index() === 0}
                  onOpen={props.onOpen}
                />
              )}
            </Each>
          </View>
        </If>
      </If>
    </View>
  );
}
