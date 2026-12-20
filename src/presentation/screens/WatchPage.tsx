import { computed, signal, Text, View } from "nsh";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Segmented, SegmentedItem, SegmentedList } from "@/components/ui/segmented";
import { ChevronRight, Heart, Plus, Icon } from "@/lib/ui/icons";
import { colors, focusRing } from "@/lib/ui/theme";
import { editMode, pool, selected, toggleSelected } from "../state/store";
import { symbolView } from "../state/selectors";
import { fmtPercent, fmtPrice } from "../format";
import { ARMED, CONFIRMED, QUIET, marketColor } from "../palette";
import { breachDepth, fallToTrigger, nearestBelow } from "../../domain/distance";
import { StateChip } from "../ui/DistanceGauge";
import { Checkbox } from "../ui/Checkbox";

/** 一行的状态：先看有没有待确认，再看已确认，最后才是均线上方。 */
type Phase = "armed" | "confirmed" | "above";
type Filter = "all" | Phase;

function parseFilter(value: string): Filter {
  return value === "armed" || value === "confirmed" || value === "above" ? value : "all";
}

function filterLabel(value: Filter): string {
  if (value === "armed") return "待确认";
  if (value === "confirmed") return "已确认";
  if (value === "above") return "均线上方";
  return "全部";
}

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

function CompactRow(props: {
  row: () => Row;
  first: () => boolean;
  editing: () => boolean;
  picked: () => boolean;
  onPress: (code: string) => void;
}) {
  const row = () => props.row();
  const loading = () => row().loading;
  return (
    <View
      role="button"
      accessibilityState={props.editing() ? { checked: props.picked() } : undefined}
      accessibilityLabel={`${row().name} ${row().code}，${stateLabel(row())}，${row().gapText}`}
      onPress={() => props.onPress(row().code)}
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
      <If
        when={props.editing()}
        else={<Icon icon={ChevronRight} size={16} tint={colors.faint} />}
      >
        <Checkbox checked={props.picked} />
      </If>
    </View>
  );
}

/** 自选：一屏装下池子里的票，顶部按四种状态直接切换，组内按「离触发多近」排。 */
export function WatchPage(props: { compact: () => boolean; onOpen: (code: string) => void; onAdd: () => void }) {
  const filter = signal<Filter>("all");

  const all = computed<Row[]>(() => pool().map((entry) => buildRow(entry.code)));

  const rows = computed<Row[]>(() => {
    const list = filter() === "all" ? all() : all().filter((row) => row.phase === filter());
    return [...list].sort((a, b) => {
      const order = STATE_ORDER[a.phase] - STATE_ORDER[b.phase];
      return order !== 0 ? order : a.gapPercent - b.gapPercent;
    });
  });

  function pressRow(code: string) {
    if (editMode()) toggleSelected(code);
    else props.onOpen(code);
  }

  return (
    <View class="gap-3" style={{ width: "100%", minWidth: 0 }}>
      <If
        when={pool().length > 0}
        else={
          <Empty class="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon icon={Heart} size={24} tint={colors.mutedForeground} />
              </EmptyMedia>
              <EmptyTitle>池子是空的</EmptyTitle>
            </EmptyHeader>
            <Button icon={Plus} onPress={props.onAdd}>
              添加代码
            </Button>
          </Empty>
        }
      >
        <Segmented
          value={filter()}
          onValueChange={(value) => filter.set(parseFilter(value))}
          style={props.compact() ? { width: "100%" } : undefined}
        >
          <SegmentedList fill={props.compact()}>
            <SegmentedItem value="all">全部</SegmentedItem>
            <SegmentedItem value="armed">待确认</SegmentedItem>
            <SegmentedItem value="confirmed">已确认</SegmentedItem>
            <SegmentedItem value="above">均线上方</SegmentedItem>
          </SegmentedList>
        </Segmented>

        <If
          when={rows().length > 0}
          else={
            <View style={{ alignItems: "center", gap: 10, paddingTop: 36, paddingBottom: 32 }}>
              <Text class="text-sm text-muted-foreground">
                {`当前没有「${filterLabel(filter())}」的股票`}
              </Text>
              <Button variant="outline" size="sm" onPress={() => filter.set("all")}>
                查看全部
              </Button>
            </View>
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
                  <View style={{ width: 22 }} />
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
                      onPress={() => pressRow(row().code)}
                      activeStyle={{ backgroundColor: colors.muted }}
                      focusVisibleStyle={focusRing()}
                      role="button"
                      accessibilityState={editMode() ? { checked: selected()[row().code] === true } : undefined}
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
                      <View style={{ width: 22, alignItems: "center", justifyContent: "center" }}>
                        <If
                          when={editMode()}
                          else={<Icon icon={ChevronRight} size={14} tint={colors.faint} />}
                        >
                          <Checkbox checked={() => selected()[row().code] === true} />
                        </If>
                      </View>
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
                    editing={editMode}
                    picked={() => selected()[row().code] === true}
                    onPress={pressRow}
                  />
                )}
              </Each>
            </View>
          </If>
        </If>
      </If>
    </View>
  );
}
