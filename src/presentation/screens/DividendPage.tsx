import { computed, signal, Text, View } from "nsh";
import { Button, IconButton } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ChevronRight, Info, Leaf, Plus, RefreshCw, Icon } from "@/lib/ui/icons";
import { colors, focusRing } from "@/lib/ui/theme";
import type { DividendState } from "../state/view-models";
import { dividendList, refreshDividends } from "../state/store";
import { dividendView, latestLoadedAt } from "../state/selectors";
import { fmtPrice } from "../format";
import { CONFIRMED, FLAT, QUIET, TRACK } from "../palette";

/** 一行的样子：季线偏离决定了条往哪边长。 */
interface Row extends DividendState {
  /** 偏离的绝对值对应的半宽（0–50）。 */
  half: number;
  below: boolean;
  deviationText: string;
  priceText: string;
}

const FULL = 36;

function buildRow(entry: { code: string }): Row {
  const view = dividendView(entry.code);
  const deviation = view.deviation;
  const below = deviation !== null && deviation < 0;
  const half = deviation === null ? 0 : (Math.min(FULL, Math.abs(deviation)) / FULL) * 50;
  return {
    ...view,
    half,
    below,
    deviationText:
      deviation === null
        ? view.loading
          ? "读取中"
          : view.failed
            ? "读取失败"
            : "—"
        : Math.abs(deviation) < 0.05
          ? "0.0%"
          : `${deviation > 0 ? "+" : ""}${deviation.toFixed(1)}%`,
    priceText: fmtPrice(view.price),
  };
}

function DividendRow(props: { row: () => Row; first: () => boolean; onOpen: (code: string) => void }) {
  const row = () => props.row();
  const hasPrice = () => row().price !== null;
  return (
    <View
      role="button"
      accessibilityLabel={`${row().name} ${row().code}，偏离 ${row().deviationText}`}
      onPress={() => props.onOpen(row().code)}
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
          <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
            {hasPrice() ? `现价 ${row().priceText} · 季线 ${fmtPrice(row().ma)}` : "等待行情数据"}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end", gap: 2, minWidth: 64 }}>
          <Text
            class="text-base font-semibold"
            style={{
              color: row().below ? CONFIRMED : row().failed && row().deviation === null ? colors.warning : QUIET,
              fontVariant: ["tabular-nums"],
              numberOfLines: 1,
            }}
          >
            {row().deviationText}
          </Text>
          <If when={row().quarter !== null}>
            <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
              {row().quarter ?? ""}
            </Text>
          </If>
        </View>
        <Icon icon={ChevronRight} size={16} tint={colors.faint} />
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
                flexGrow: row().half,
                height: 4,
                borderRadius: 2,
                backgroundColor: FLAT,
                minWidth: 2,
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
            flexGrow: row().below ? 50 : 50 - row().half,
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
        {(row, index) => <DividendRow row={row} first={() => index() === 0} onOpen={props.onOpen} />}
      </Each>
    </View>
  );
}

/** 季 K 买点：一条共用的 0 线，低于季线的往左长。 */
export function DividendPage(props: { compact: () => boolean; onOpen: (code: string) => void; onAdd: () => void }) {
  const aboutOpen = signal(false);
  const refreshing = signal(false);

  const rows = computed<Row[]>(() =>
    dividendList()
      .map((entry) => buildRow(entry))
      .sort((a, b) => {
        if (a.deviation === null) return 1;
        if (b.deviation === null) return -1;
        return a.deviation - b.deviation;
      }),
  );

  const below = computed(() => rows().filter((row) => row.deviation !== null && row.deviation < 0));
  const above = computed(() => rows().filter((row) => row.deviation === null || row.deviation >= 0));
  const updated = () => latestLoadedAt(dividendList().map((entry) => entry.code));

  async function refresh() {
    if (refreshing()) return;
    refreshing.set(true);
    try {
      await refreshDividends();
    } finally {
      refreshing.set(false);
    }
  }

  return (
    <View class="gap-3" style={{ width: "100%", minWidth: 0 }}>
      <View class="flex-row items-center flex-wrap gap-2">
        <Text class="text-xs text-muted-foreground">
          {`${dividendList().length} 只 · 低于季线 ${below().length} 只`}
        </Text>
        <View class="flex-1" />
        <If when={updated() !== ""}>
          <Text class="text-xs text-muted-foreground">{`${updated()} 更新`}</Text>
        </If>
        <IconButton
          icon={Info}
          accessibilityLabel="这条线怎么算"
          onPress={() => aboutOpen.set(true)}
        />
        <IconButton
          icon={RefreshCw}
          accessibilityLabel="刷新季 K 清单"
          disabled={refreshing()}
          onPress={() => void refresh()}
        />
      </View>

      <Text class="text-xs text-muted-foreground">
        季 K 的 MA10 = 最近 10 个季度收盘均值，低于它就在买点区
      </Text>

      <If
        when={dividendList().length > 0}
        else={
          <Empty class="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon icon={Leaf} size={24} tint={colors.mutedForeground} />
              </EmptyMedia>
              <EmptyTitle>清单是空的</EmptyTitle>
              <EmptyDescription>把常看的红利股粘进来，低于季线 MA10 的会排到上面。</EmptyDescription>
            </EmptyHeader>
            <Button icon={Plus} onPress={props.onAdd}>
              导入季 K 买点
            </Button>
          </Empty>
        }
      >
        <If when={below().length > 0}>
          <View class="flex-row items-baseline gap-2" style={{ paddingTop: 4 }}>
            <Text class="text-xs font-medium text-foreground">在季线下方</Text>
            <Text class="text-xs text-muted-foreground">{`${below().length}`}</Text>
            <View class="flex-1" />
            <Text class="text-xs text-muted-foreground">最深的一只排最前</Text>
          </View>
          <View style={{ paddingTop: 6 }}>
            <RowGroup rows={below} onOpen={props.onOpen} />
          </View>
        </If>

        <If when={above().length > 0}>
          <View class="flex-row items-baseline gap-2" style={{ paddingTop: 12 }}>
            <Text class="text-xs font-medium text-foreground">在季线上方</Text>
            <Text class="text-xs text-muted-foreground">{`${above().length}`}</Text>
            <View class="flex-1" />
            <Text class="text-xs text-muted-foreground">条越长，离买点越远</Text>
          </View>
          <View style={{ paddingTop: 6 }}>
            <RowGroup rows={above} onOpen={props.onOpen} />
          </View>
        </If>
      </If>

      <Sheet open={aboutOpen()} onOpenChange={(event) => aboutOpen.set(event.open)}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>这条线怎么算</SheetTitle>
            <SheetDescription>
              季 K 的 MA10 = 最近 10 个季度收盘价的均值，约 2 年半。收盘低于它就算进入买点区间，偏离 =（最新价 −
              季 MA10）/ 季 MA10，负数表示向下偏离。清单由你自己导入维护，只是候选池，不构成推荐。
            </SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    </View>
  );
}
