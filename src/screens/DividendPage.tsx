import { computed, Text, View } from "nsh";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { CircleX, Leaf, Icon } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import { analyseQuarters } from "../lib/quarterly";
import {
  addDividend,
  dividendList,
  loadDividends,
  quarterly,
  quarterlyFailures,
  quarterlyPending,
  removeDividend,
  snapshots,
  type DividendEntry,
} from "../lib/store";
import { fmtPercent, fmtPrice } from "../lib/format";
import { AddSymbol } from "../ui/AddSymbol";

/** One line of the dividend screen. */
interface Row {
  entry: DividendEntry;
  name: string;
  state: "loading" | "ready" | "failed";
  message: string;
  price: number | null;
  ma: number | null;
  deviation: number | null;
  quarter: string | null;
}

const BUY_TONE = "#2f9e77";

/**
 * Where each dividend payer stands against the MA10 of its quarterly closes:
 * below it is the buy zone the user watches.
 */
export function DividendPage(props: { compact: () => boolean; onOpen: (code: string) => void }) {
  const rows = computed<Row[]>(() => {
    const list = dividendList().map((entry): Row => {
      const name = entry.name !== entry.code ? entry.name : (snapshots()[entry.code]?.name ?? entry.code);
      const snapshot = quarterly()[entry.code];
      if (snapshot === undefined) {
        const failure = quarterlyFailures()[entry.code];
        const failed = failure !== undefined && failure !== "";
        return {
          entry,
          name,
          state: failed ? "failed" : "loading",
          message: failed ? failure : quarterlyPending()[entry.code] === true ? "读取中…" : "排队中…",
          price: null,
          ma: null,
          deviation: null,
          quarter: null,
        };
      }
      const analysis = analyseQuarters(snapshot.quarters, 10);
      return {
        entry,
        name,
        state: "ready",
        message: "",
        price: analysis.close,
        ma: analysis.ma,
        deviation: analysis.deviation,
        quarter: analysis.lastQuarter,
      };
    });

    // Below the line first — the closer to the buy point, the higher the row.
    return list.sort((a, b) => {
      if (a.deviation === null) return 1;
      if (b.deviation === null) return -1;
      return a.deviation - b.deviation;
    });
  });

  const below = () => rows().filter((row) => row.deviation !== null && row.deviation < 0).length;

  return (
    <View class="gap-4">
      <View class="gap-1">
        <Text
          class={props.compact() ? "text-lg font-semibold text-foreground" : "text-xl font-semibold text-foreground"}
        >
          红利买点
        </Text>
        <Text class="text-xs text-muted-foreground">
          {`共 ${rows().length} 只 · 低于季线 MA10 的 ${below()} 只 · 由低到高排`}
        </Text>
      </View>

      <Card class="gap-2 p-4">
        <Text class="text-xs text-muted-foreground">
          季 K 的 MA10 = 最近 10 个季度收盘价的均值（约 2 年半）。收盘低于它就算进入买点区间，
          偏离 =（最新价 − 季 MA10）/ 季 MA10，负数表示向下偏离。
        </Text>
        <Text class="text-xs text-muted-foreground">
          清单是内置的常见高股息股票，可以自己增删；它只是候选池，不构成推荐。
        </Text>
      </Card>

      <AddSymbol add={addDividend} onAdded={() => undefined} label="加入清单" placeholder="股票代码，如 600886" />

      <If
        when={rows().length > 0}
        else={
          <Empty class="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon icon={Leaf} size={24} tint={colors.mutedForeground} />
              </EmptyMedia>
              <EmptyTitle>清单是空的</EmptyTitle>
              <EmptyDescription>在上面填一个代码，把它加进红利股清单。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      >
        <ItemGroup>
          <Each of={rows()} key={(row: Row) => row.entry.code}>
            {(row) => (
              <Item variant="outline" onPress={() => props.onOpen(row().entry.code)}>
                <ItemContent>
                  <View class="flex-row items-baseline gap-2">
                    <ItemTitle>{row().name}</ItemTitle>
                    <Text class="text-xs text-muted-foreground">{row().entry.code}</Text>
                  </View>
                  <ItemDescription>
                    {row().state === "ready"
                      ? props.compact()
                        ? `${fmtPrice(row().price)} · 季线 ${fmtPrice(row().ma)}`
                        : `${fmtPrice(row().price)} · 季MA10 ${fmtPrice(row().ma)} · ${row().quarter}`
                      : row().message}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <If when={row().state === "loading"}>
                    <Skeleton class="h-4 w-[72px] rounded-full" />
                  </If>
                  <If when={row().state === "ready" && row().deviation !== null}>
                    <Badge tone={row().deviation! < 0 ? "success" : "neutral"}>
                      {`${row().deviation! < 0 ? "低于" : "高于"} ${Math.abs(row().deviation!).toFixed(1)}%`}
                    </Badge>
                  </If>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    icon={CircleX}
                    accessibilityLabel={`从清单移除 ${row().name}`}
                    onPress={() => removeDividend(row().entry.code)}
                  />
                </ItemActions>
              </Item>
            )}
          </Each>
        </ItemGroup>
      </If>

      <View class="flex-row items-center gap-2">
        <Text class="text-xs text-muted-foreground">
          {`低于季线用绿色标出，表示现价在季 MA10 下方`}
        </Text>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: BUY_TONE }} />
        <View class="flex-1" />
        <View onPress={() => loadDividends(true)} role="button">
          <Text class="text-xs font-medium text-primary">刷新全部</Text>
        </View>
      </View>
    </View>
  );
}
