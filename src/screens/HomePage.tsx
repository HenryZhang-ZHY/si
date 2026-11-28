import { computed, Text, View } from "nsh";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { IconButton } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { CircleX, Heart, Icon } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import { analyzeAll } from "../lib/divergence";
import { cancelOnReclaim, failures, favorites, pending, periods, removeFavorite, snapshots, type Favorite } from "../lib/store";
import { fmtPercent, fmtPrice } from "../lib/format";
import { AddSymbol } from "../ui/AddSymbol";

/** A favourite with the numbers its row draws. */
interface Row {
  favorite: Favorite;
  /** `price · change`, or why there is no price yet. */
  line: string;
  armed: number;
  confirmed: number;
}

/** The home screen: every favourite, and the way to add one. */
export function HomePage(props: { compact: () => boolean; onOpen: (code: string) => void }) {
  /**
   * Every row, in one computed: its reads of `favorites`, `snapshots` and the
   * MA setting are what the list follows.
   */
  const rows = computed<Row[]>(() =>
    favorites().map((favorite) => {
      const snapshot = snapshots()[favorite.code];
      if (snapshot === undefined) {
        const failure = failures()[favorite.code];
        const line =
          failure !== undefined && failure !== ""
            ? failure
            : pending()[favorite.code] === true
              ? "读取中…"
              : "还没有数据";
        return { favorite, line, armed: 0, confirmed: 0 };
      }
      const analyses = analyzeAll(snapshot.bars, periods(), { cancelOnReclaim: cancelOnReclaim() });
      const armed = analyses.filter((item) => item.phase === "armed").length;
      const confirmed = analyses.filter((item) => item.phase === "confirmed").length;
      const price = snapshot.quote?.price ?? snapshot.bars[snapshot.bars.length - 1].close;
      const line = `${fmtPrice(price)} · ${fmtPercent(snapshot.quote?.changePercent ?? null)}`;
      // The badge already says how many warn or confirm; the row adds the quiet case.
      return {
        favorite,
        line: armed > 0 || confirmed > 0 ? line : `${line} · ${periods().length} 条均线全在上方`,
        armed,
        confirmed,
      };
    }),
  );

  const summary = () =>
    rows().reduce(
      (total, row) => ({ armed: total.armed + row.armed, confirmed: total.confirmed + row.confirmed }),
      { armed: 0, confirmed: 0 },
    );

  return (
    <View class="gap-4">
      <View class="gap-1">
        <Text
          class={props.compact() ? "text-lg font-semibold text-foreground" : "text-xl font-semibold text-foreground"}
        >
          自选
        </Text>
        <Text class="text-xs text-muted-foreground">
          {rows().length === 0
            ? "收藏几只股票，下次打开就能直接看它们的均线背离。"
            : `共 ${rows().length} 只 · 待确认 ${summary().armed} 条 · 已确认 ${summary().confirmed} 条`}
        </Text>
      </View>

      <AddSymbol onAdded={props.onOpen} label={props.compact() ? "收藏" : "收藏并查看"} />

      <If
        when={rows().length > 0}
        else={
          <Empty class="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon icon={Heart} size={24} tint={colors.mutedForeground} />
              </EmptyMedia>
              <EmptyTitle>还没有收藏</EmptyTitle>
              <EmptyDescription>在上面填一个代码，收藏后就能在这里快速切换。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      >
        <ItemGroup>
          <Each of={rows()} key={(row: Row) => row.favorite.code}>
            {(row) => (
              <Item variant="outline" onPress={() => props.onOpen(row().favorite.code)}>
                <ItemContent>
                  <View class="flex-row items-baseline gap-2">
                    <ItemTitle>{row().favorite.name}</ItemTitle>
                    <Text class="text-xs text-muted-foreground">{row().favorite.code}</Text>
                  </View>
                  <ItemDescription>{row().line}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <If when={row().armed > 0}>
                    <Badge tone="warning">{`待确认 ${row().armed}`}</Badge>
                  </If>
                  <If when={row().armed === 0 && row().confirmed > 0}>
                    <Badge tone="destructive">{`已确认 ${row().confirmed}`}</Badge>
                  </If>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    icon={CircleX}
                    accessibilityLabel={`取消收藏 ${row().favorite.name}`}
                    onPress={() => removeFavorite(row().favorite.code)}
                  />
                </ItemActions>
              </Item>
            )}
          </Each>
        </ItemGroup>
      </If>
    </View>
  );
}
