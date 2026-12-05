import { computed, signal, Text, View } from "nsh";

import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Icon, Info, Leaf } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import type { DividendState } from "../../application/dto";
import { dividendList, dividendView, latestLoadedAt, loadDividends } from "../state/store";
import { fmtPrice } from "../format";
import { CONFIRMED, QUIET } from "../palette";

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
          : "—"
        : `${deviation < 0 ? "" : "+"}${deviation.toFixed(1)}%`,
    priceText: fmtPrice(view.price),
  };
}

/** 季 K 买点：一条共用的 0 线，低于季线的往左长。 */
export function DividendPage(props: { compact: () => boolean; onOpen: (code: string) => void; onAdd: () => void }) {
  const aboutOpen = signal(false);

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

  return (
    <View class="gap-3">
      <View class="flex-row items-center gap-2">
        <Text class={props.compact() ? "text-lg font-semibold text-foreground" : "text-xl font-semibold text-foreground"}>
          季 K 买点
        </Text>
        <Text class="text-xs text-muted-foreground">{`${dividendList().length} 只`}</Text>
        <View class="flex-1" />
        <If when={updated() !== ""}>
          <Text class="text-xs text-muted-foreground">{`${updated()} 更新`}</Text>
        </If>
        <View
          onPress={() => loadDividends(true)}
          role="button"
          accessibilityLabel="刷新季 K 清单"
          style={{ paddingLeft: 8, paddingRight: 8, paddingTop: 6, paddingBottom: 6 }}
        >
          <Text class="text-xs font-medium" style={{ color: colors.foreground }}>
            刷新
          </Text>
        </View>
        <View onPress={() => aboutOpen.set(true)} role="button" accessibilityLabel="这条线怎么算" style={{ padding: 6 }}>
          <Icon icon={Info} size={16} tint={colors.mutedForeground} />
        </View>
      </View>

      <Text class="text-xs text-muted-foreground">季 MA10 = 最近 10 个季度收盘均值，低于它就在买点区</Text>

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
            <Button onPress={props.onAdd}>导入季 K 买点</Button>
          </Empty>
        }
      >
        <If when={below().length > 0}>
          <View class="flex-row items-baseline gap-2" style={{ paddingTop: 6 }}>
            <Text class="text-xs font-medium text-foreground">在季线下方</Text>
            <Text class="text-xs text-muted-foreground">{`${below().length}`}</Text>
            <View class="flex-1" />
            <Text class="text-xs text-muted-foreground">最深的一只排最前</Text>
          </View>
          <Each of={below()} key={(row: Row) => `b-${row.code}`}>
            {(row) => <DividendRow row={row} onOpen={props.onOpen} />}
          </Each>
        </If>

        <If when={above().length > 0}>
          <View class="flex-row items-baseline gap-2" style={{ paddingTop: 14 }}>
            <Text class="text-xs font-medium text-foreground">在季线上方</Text>
            <Text class="text-xs text-muted-foreground">{`${above().length}`}</Text>
            <View class="flex-1" />
            <Text class="text-xs text-muted-foreground">条越长，离买点越远</Text>
          </View>
          <Each of={above()} key={(row: Row) => `a-${row.code}`}>
            {(row) => <DividendRow row={row} onOpen={props.onOpen} />}
          </Each>
        </If>
      </If>

      <Sheet open={aboutOpen()} onOpenChange={(event) => aboutOpen.set(event.open)}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>这条线怎么算</SheetTitle>
            <SheetDescription>
              季 K 的 MA10 = 最近 10 个季度收盘价的均值，约 2 年半。收盘低于它就算进入买点区间，偏离 =（最新价 −
              季 MA10）/ 季 MA10，负数表示向下偏离。清单是内置的常见高股息股票，只是候选池，不构成推荐。
            </SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    </View>
  );
}

function DividendRow(props: { row: () => Row; onOpen: (code: string) => void }) {
  return (
    <View
      class="border-b border-border"
      style={{ paddingTop: 9, paddingBottom: 9 }}
      onPress={() => props.onOpen(props.row().code)}
      role="button"
      accessibilityLabel={`${props.row().name} ${props.row().code}`}
    >
      <View class="flex-row items-baseline gap-2">
        <Text class="text-sm font-semibold text-foreground">{props.row().name}</Text>
        <If when={props.row().name !== props.row().code}>
          <Text class="text-xs text-muted-foreground">{props.row().code}</Text>
        </If>
        <If when={props.row().below}>
          <View style={{ borderRadius: 4, backgroundColor: CONFIRMED, paddingLeft: 4, paddingRight: 4, paddingTop: 1, paddingBottom: 1 }}>
            <Text class="text-xs font-medium" style={{ color: "#ffffff", fontSize: 10 }}>
              买点区
            </Text>
          </View>
        </If>
        <View class="flex-1" />
        <Text
          class="text-xs font-medium"
          style={{ width: 56, textAlign: "right", color: props.row().below ? CONFIRMED : QUIET }}
        >
          {props.row().deviationText}
        </Text>
        <Text class="text-xs text-muted-foreground" style={{ width: 52, textAlign: "right" }}>
          {props.row().priceText}
        </Text>
      </View>

      {/* 一条共用的 0 线：左半是负偏离，右半是正偏离 */}
      <View class="flex-row items-center" style={{ height: 16, marginTop: 4 }}>
        <View
          style={{
            flexGrow: props.row().below ? 50 - props.row().half : 50,
            height: 3,
            borderRadius: 2,
            backgroundColor: "#eef0f3",
          }}
        />
        <View style={{ width: 1, height: 16, backgroundColor: "#d6dbe1" }} />
        <If
          when={props.row().below}
          else={
            <View style={{ flexGrow: props.row().half, height: 5, borderRadius: 3, backgroundColor: "#c9ced6", minWidth: 2 }} />
          }
        >
          <View style={{ flexGrow: props.row().half, height: 5, borderRadius: 3, backgroundColor: CONFIRMED }} />
        </If>
        <View
          style={{
            flexGrow: props.row().below ? 50 : 50 - props.row().half,
            height: 3,
            borderRadius: 2,
            backgroundColor: "#eef0f3",
          }}
        />
      </View>
    </View>
  );
}
