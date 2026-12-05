import { computed, signal, Text, View } from "nsh";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Segmented, SegmentedItem, SegmentedList } from "@/components/ui/segmented";
import { Heart, Icon } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import { favorites, latestLoadedAt, loadSymbol, symbolView } from "../state/store";
import { fmtPercent, fmtPrice } from "../format";
import { ARMED, CONFIRMED, QUIET, marketColor } from "../palette";
import { breachDepth, fallToTrigger, nearestBelow } from "../../domain/distance";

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
  /** 在刻度上离触发还有多远，0–100；null 表示没有可比的距离。 */
  trigger: number | null;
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
  let trigger: number | null = null;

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
    trigger = value;
  } else if (confirmed.length > 0) {
    let depth = 0;
    for (const line of confirmed) depth = Math.max(depth, breachDepth(line.lastBreachPercent) ?? 0);
    gapPercent = -depth;
    gapText = `破 ${depth.toFixed(2)}%`;
    gapColor = CONFIRMED;
    trigger = depth;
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
    trigger,
    loading: view.loading,
    failed: view.failed,
  };
}

/** 自选：一屏装下十几只，按「离触发多近」排。 */
export function WatchPage(props: { compact: () => boolean; onOpen: (code: string) => void; onAdd: () => void }) {
  const filter = signal<"all" | "near">("all");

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

  return (
    <View class="gap-3">
      <View class="flex-row items-center gap-2">
        <Text class={props.compact() ? "text-lg font-semibold text-foreground" : "text-xl font-semibold text-foreground"}>
          自选
        </Text>
        <Text class="text-xs text-muted-foreground">{`${favorites().length} 只`}</Text>
        <View class="flex-1" />
        <If when={updated() !== ""}>
          <Text class="text-xs text-muted-foreground">{`${updated()} 更新`}</Text>
        </If>
        <View
          onPress={() => {
            for (const favorite of favorites()) void loadSymbol(favorite.code, true);
          }}
          role="button"
          accessibilityLabel="刷新全部自选"
          style={{ paddingLeft: 8, paddingRight: 8, paddingTop: 6, paddingBottom: 6, marginRight: -8 }}
        >
          <Text class="text-xs font-medium" style={{ color: colors.foreground }}>
            刷新
          </Text>
        </View>
      </View>

      <Segmented
        value={filter()}
        onValueChange={(value) => filter.set(value === "near" ? "near" : "all")}
      >
        <SegmentedList>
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
              <EmptyDescription>粘贴一批代码导进来，这里会按「离触发多近」排好。</EmptyDescription>
            </EmptyHeader>
            <Button onPress={props.onAdd}>导入自选</Button>
          </Empty>
        }
      >
        <View class="flex-row items-center border-b border-border pb-2" style={{ gap: 6 }}>
          <View style={{ width: 2 }} />
          <Text class="text-xs text-muted-foreground" style={{ flexGrow: 1 }}>
            名称
          </Text>
          <Text class="text-xs text-muted-foreground" style={{ width: 50, textAlign: "right" }}>
            现价
          </Text>
          <Text class="text-xs text-muted-foreground" style={{ width: 50, textAlign: "right" }}>
            涨跌
          </Text>
          <Text class="text-xs text-muted-foreground" style={{ width: 60, textAlign: "center" }}>
            状态
          </Text>
          <Text class="text-xs text-muted-foreground" style={{ width: 56, textAlign: "right" }}>
            距触发
          </Text>
        </View>

        <Each of={rows()} key={(row: Row) => row.code}>
          {(row) => (
            <View
              class="flex-row items-center border-b border-border"
              style={{ gap: 6, height: 52 }}
              onPress={() => props.onOpen(row().code)}
              role="button"
              accessibilityLabel={`${row().name} ${row().code}`}
            >
              <View
                style={{
                  width: 2,
                  height: 26,
                  borderRadius: 1,
                  backgroundColor:
                    row().phase === "armed" ? ARMED : row().phase === "confirmed" ? CONFIRMED : "transparent",
                }}
              />
              <View class="flex-row items-baseline gap-1" style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
                <Text class="text-sm font-semibold text-foreground">{row().name}</Text>
                <If when={!props.compact() && row().name !== row().code}>
                  <Text class="text-xs text-muted-foreground">{row().code}</Text>
                </If>
              </View>
              <Text class="text-sm font-medium" style={{ width: 50, textAlign: "right", color: row().priceColor }}>
                {row().loading ? "…" : row().price}
              </Text>
              <Text class="text-xs" style={{ width: 50, textAlign: "right", color: row().changeTone }}>
                {row().loading ? "" : row().change}
              </Text>
              <View style={{ width: 60, alignItems: "center" }}>
                <If
                  when={row().phase === "armed"}
                  else={
                    <If
                      when={row().phase === "confirmed"}
                      else={
                        <Text class="text-xs" style={{ color: QUIET }}>
                          {row().failed && row().price === "—" ? "读取失败" : "均线上方"}
                        </Text>
                      }
                    >
                      <View
                        style={{
                          borderRadius: 999,
                          backgroundColor: CONFIRMED,
                          paddingLeft: 6,
                          paddingRight: 6,
                          paddingTop: 1,
                          paddingBottom: 1,
                        }}
                      >
                        <Text class="text-xs font-medium" style={{ color: "#ffffff", fontSize: 11 }}>
                          {row().stateText}
                        </Text>
                      </View>
                    </If>
                  }
                >
                  <View
                    style={{
                      borderRadius: 999,
                      backgroundColor: "#fdf1e3",
                      paddingLeft: 6,
                      paddingRight: 6,
                      paddingTop: 1,
                      paddingBottom: 1,
                    }}
                  >
                    <Text class="text-xs font-medium" style={{ color: ARMED, fontSize: 11 }}>
                      {row().stateText}
                    </Text>
                  </View>
                </If>
              </View>
              <Text class="text-xs font-medium" style={{ width: 56, textAlign: "right", color: row().gapColor }}>
                {row().gapText}
              </Text>
            </View>
          )}
        </Each>
      </If>
    </View>
  );
}
