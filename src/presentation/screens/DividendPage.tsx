import { computed, signal, Text, View } from "nsh";
import { Button, IconButton } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { ChevronRight, Info, Leaf, Plus, RefreshCw, Icon } from "@/lib/ui/icons";
import { colors, focusRing } from "@/lib/ui/theme";
import type { DividendState } from "../state/view-models";
import {
  editMode,
  pool,
  refreshDividends,
  retryQuarterly,
  selected,
  toggleSelected,
} from "../state/store";
import { dividendView, latestLoadedAt } from "../state/selectors";
import { fmtPrice } from "../format";
import { CONFIRMED, FLAT, QUIET, TRACK } from "../palette";
import { Checkbox } from "../ui/Checkbox";

/** 一行的样子：季线偏离决定了条往哪边长。 */
interface Row extends DividendState {
  /** 偏离的绝对值对应的半宽（0–50）。 */
  half: number;
  below: boolean;
  /** 拿不到季线数据（无缓存且读取中或失败）：不计入「在季线上方」。 */
  missing: boolean;
  deviationText: string;
  priceText: string;
}

/** 横条与刻度轴共用的满量程：偏离 ±36% 画到半宽 50。 */
const FULL = 36;

/** 刻度轴上某一档偏离在 0–100% 里的位置：中线 50%。 */
function scalePosition(percent: number): number {
  return 50 + (percent / FULL) * 50;
}

function buildRow(entry: { code: string }): Row {
  const view = dividendView(entry.code);
  const deviation = view.deviation;
  const below = deviation !== null && deviation < 0;
  const half = deviation === null ? 0 : (Math.min(FULL, Math.abs(deviation)) / FULL) * 50;
  return {
    ...view,
    half,
    below,
    missing: deviation === null,
    deviationText:
      deviation === null
        ? "—"
        : Math.abs(deviation) < 0.05
          ? "0.0%"
          : `${deviation > 0 ? "+" : ""}${deviation.toFixed(1)}%`,
    priceText: fmtPrice(view.price),
  };
}

/** 刻度轴：中线写「季线」，左半浅底是买点区，两侧 ±10/20/30% 与每行的条同比例。 */
function ScaleAxis() {
  const ticks = [-30, -20, -10, 10, 20, 30];
  return (
    <View style={{ position: "relative", height: 46, marginLeft: 12, marginRight: 10, marginTop: 2, marginBottom: 4 }}>
      <Text
        style={{
          position: "absolute",
          left: 4,
          top: 0,
          fontSize: 10.5,
          fontWeight: "600",
          color: colors.foreground,
        }}
      >
        买点区
      </Text>
      <Text
        style={{
          position: "absolute",
          left: "50%",
          marginLeft: -20,
          width: 40,
          top: 0,
          textAlign: "center",
          fontSize: 10.5,
          fontWeight: "600",
          color: colors.mutedForeground,
        }}
      >
        季线
      </Text>
      <View style={{ position: "absolute", left: 0, right: 0, top: 17, height: 20 }}>
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 2,
            width: "50%",
            height: 16,
            backgroundColor: colors.muted,
            borderTopLeftRadius: 4,
            borderBottomLeftRadius: 4,
          }}
        />
        <View
          style={{
            position: "absolute",
            left: "50%",
            top: -2,
            width: 1.5,
            height: 24,
            backgroundColor: QUIET,
          }}
        />
        <Each of={ticks} key={(value: number) => String(value)}>
          {(value) => (
            <Text
              style={{
                position: "absolute",
                left: `${scalePosition(value())}%`,
                marginLeft: -20,
                width: 40,
                top: 4,
                textAlign: "center",
                fontSize: 10,
                color: QUIET,
                fontVariant: ["tabular-nums"],
              }}
            >
              {`${value() > 0 ? "+" : "−"}${Math.abs(value())}%`}
            </Text>
          )}
        </Each>
      </View>
    </View>
  );
}

function DividendRow(props: {
  row: () => Row;
  first: () => boolean;
  onPress: (code: string) => void;
}) {
  const row = () => props.row();
  const hasPrice = () => row().price !== null;
  return (
    <View
      role="button"
      accessibilityState={editMode() ? { checked: selected()[row().code] === true } : undefined}
      accessibilityLabel={`${row().name} ${row().code}，偏离 ${row().deviationText}`}
      onPress={() => props.onPress(row().code)}
      activeStyle={{ backgroundColor: colors.muted }}
      focusVisibleStyle={focusRing()}
      style={{
        paddingTop: 12,
        paddingBottom: 12,
        paddingLeft: 12,
        paddingRight: 10,
        gap: 8,
        borderTopWidth: props.first() ? 0 : 1,
        borderTopColor: colors.border,
      }}
    >
      <View class="flex-row items-center gap-2">
        <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 2 }}>
          <View class="flex-row items-center flex-wrap gap-2">
            <Text class="text-base font-semibold text-foreground" style={{ numberOfLines: 1 }}>
              {row().name}
            </Text>
            <If when={row().name !== row().code}>
              <Text class="text-xs text-muted-foreground">{row().code}</Text>
            </If>
            <If when={row().below}>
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
                <Text class="text-xs font-medium" style={{ color: "#ffffff", fontSize: 11 }}>
                  买点区
                </Text>
              </View>
            </If>
          </View>
          <If when={!row().missing}>
            <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
              {hasPrice() ? `现价 ${row().priceText} · 季线 ${fmtPrice(row().ma)}` : "等待行情数据"}
            </Text>
          </If>
          <If when={row().missing && hasPrice()}>
            <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
              {`现价 ${row().priceText}`}
            </Text>
          </If>
        </View>
        <View style={{ alignItems: "flex-end", gap: 2, minWidth: 64 }}>
          <If
            when={row().missing}
            else={
              <Text
                class="text-base font-semibold"
                style={{
                  color: row().below ? CONFIRMED : QUIET,
                  fontVariant: ["tabular-nums"],
                  numberOfLines: 1,
                }}
              >
                {row().deviationText}
              </Text>
            }
          >
            <If
              when={row().loading}
              else={
                <If
                  when={row().failed}
                  else={
                    <Text class="text-base font-semibold" style={{ color: QUIET }}>
                      —
                    </Text>
                  }
                >
                  <Button
                    variant="outline"
                    size="sm"
                    accessibilityLabel={`重试 ${row().code}`}
                    onPress={() => void retryQuarterly(row().code)}
                  >
                    重试
                  </Button>
                </If>
              }
            >
              <Spinner tint={colors.mutedForeground} />
            </If>
          </If>
          <If when={row().quarter !== null}>
            <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
              {row().quarter ?? ""}
            </Text>
          </If>
        </View>
        <If
          when={editMode()}
          else={<Icon icon={ChevronRight} size={16} tint={colors.faint} />}
        >
          <Checkbox checked={() => selected()[row().code] === true} />
        </If>
      </View>

      {/* 一条共用的 0 线：左半是负偏离，右半是正偏离 */}
      <View class="flex-row items-center" style={{ height: 16 }}>
        <View
          style={{
            flexGrow: row().below ? 50 - row().half : 50,
            height: 3,
            borderRadius: 2,
            backgroundColor: TRACK,
          }}
        />
        <View style={{ width: 1, height: 14, backgroundColor: colors.border }} />
        <If
          when={row().below}
          else={
            <View
              style={{
                flexGrow: row().missing ? 0 : row().half,
                height: 4,
                borderRadius: 2,
                backgroundColor: FLAT,
                minWidth: row().missing ? 0 : 2,
              }}
            />
          }
        >
          <View
            style={{
              flexGrow: row().half,
              height: 4,
              borderRadius: 2,
              backgroundColor: CONFIRMED,
              minWidth: 2,
            }}
          />
        </If>
        <View
          style={{
            flexGrow: row().below ? 50 : row().missing ? 50 : 50 - row().half,
            height: 3,
            borderRadius: 2,
            backgroundColor: TRACK,
          }}
        />
      </View>
    </View>
  );
}

function RowGroup(props: { rows: () => Row[]; onOpen: (code: string) => void }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        backgroundColor: colors.card,
        overflow: "hidden",
      }}
    >
      <Each of={props.rows()} key={(row: Row) => `row-${row.code}`}>
        {(row, index) => (
          <DividendRow row={row} first={() => index() === 0} onPress={props.onOpen} />
        )}
      </Each>
    </View>
  );
}

/** 季 K 买点：池子里有季线的票按偏离分组，低于季线的往左长；没有季线的排在最后。 */
export function DividendPage(props: {
  compact: () => boolean;
  onOpen: (code: string) => void;
  onAdd: () => void;
}) {
  const aboutOpen = signal(false);
  const refreshing = signal(false);

  const rows = computed<Row[]>(() =>
    pool()
      .map((entry) => buildRow(entry))
      .sort((a, b) => {
        if (a.deviation === null) return 1;
        if (b.deviation === null) return -1;
        return a.deviation - b.deviation;
      }),
  );

  const below = computed(() => rows().filter((row) => row.deviation !== null && row.deviation < 0));
  const above = computed(() => rows().filter((row) => row.deviation !== null && row.deviation >= 0));
  const missing = computed(() => rows().filter((row) => row.deviation === null));
  const updated = () => latestLoadedAt(pool().map((entry) => entry.code));

  async function refresh() {
    if (refreshing()) return;
    refreshing.set(true);
    try {
      await refreshDividends();
    } finally {
      refreshing.set(false);
    }
  }

  function pressRow(code: string) {
    if (editMode()) toggleSelected(code);
    else props.onOpen(code);
  }

  return (
    <View class="gap-3" style={{ width: "100%", minWidth: 0 }}>
      <View class="flex-row items-center flex-wrap gap-2">
        <Text class="text-xs text-muted-foreground">{`池子 ${pool().length} 只`}</Text>
        <View class="flex-1" />
        <If when={updated() !== ""}>
          <Text class="text-xs text-muted-foreground">{`${updated()} 更新`}</Text>
        </If>
        <IconButton
          icon={Info}
          accessibilityLabel="这条线怎么算"
          onPress={() => aboutOpen.set(true)}
        />
        <If when={!editMode()}>
          <IconButton
            icon={RefreshCw}
            accessibilityLabel="刷新池子的月线和日线"
            disabled={refreshing()}
            onPress={() => void refresh()}
          />
        </If>
      </View>

      <If
        when={pool().length > 0}
        else={
          <Empty class="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon icon={Leaf} size={24} tint={colors.mutedForeground} />
              </EmptyMedia>
              <EmptyTitle>池子是空的</EmptyTitle>
            </EmptyHeader>
            <Button icon={Plus} onPress={props.onAdd}>
              添加代码
            </Button>
          </Empty>
        }
      >
        <ScaleAxis />

        <If when={below().length > 0}>
          <View class="flex-row items-baseline gap-2" style={{ paddingTop: 4 }}>
            <Text class="text-xs font-medium text-foreground">在季线下方</Text>
            <Text class="text-xs text-muted-foreground">{`${below().length}`}</Text>
          </View>
          <View style={{ paddingTop: 6 }}>
            <RowGroup rows={below} onOpen={pressRow} />
          </View>
        </If>

        <If when={above().length > 0}>
          <View class="flex-row items-baseline gap-2" style={{ paddingTop: 12 }}>
            <Text class="text-xs font-medium text-foreground">在季线上方</Text>
            <Text class="text-xs text-muted-foreground">{`${above().length}`}</Text>
          </View>
          <View style={{ paddingTop: 6 }}>
            <RowGroup rows={above} onOpen={pressRow} />
          </View>
        </If>

        <If when={missing().length > 0}>
          <View class="flex-row items-baseline gap-2" style={{ paddingTop: 12 }}>
            <Text class="text-xs font-medium text-foreground">未取到季线</Text>
            <Text class="text-xs text-muted-foreground">{`${missing().length}`}</Text>
          </View>
          <View style={{ paddingTop: 6 }}>
            <RowGroup rows={missing} onOpen={pressRow} />
          </View>
        </If>
      </If>

      <Sheet open={aboutOpen()} onOpenChange={(event) => aboutOpen.set(event.open)}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>这条线怎么算</SheetTitle>
            <SheetDescription>
              季 K 的 MA10 = 最近 10 个季度收盘价的均值，约 2 年半。收盘低于它就算进入买点区间，偏离 =（最新价 −
              季 MA10）/ 季 MA10，负数表示向下偏离。池子由你自己导入维护，只是候选池，不构成推荐。
            </SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    </View>
  );
}
