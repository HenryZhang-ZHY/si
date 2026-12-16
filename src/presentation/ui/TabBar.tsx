import { computed, safeArea, Text, View } from "nsh";
import { Icon, Heart, Leaf, type IconNode } from "@/lib/ui/icons";
import { colors, focusRing, font, stroke } from "@/lib/ui/theme";
import { dividendList, favorites } from "../state/store";
import { dividendView, symbolView } from "../state/selectors";
import { ARMED, CONFIRMED } from "../palette";

/** 自选里需要盯的只数：有待确认或已确认信号。 */
const watchAlerts = computed(() => {
  let count = 0;
  for (const item of favorites()) {
    const view = symbolView(item.code);
    if (view.ma.some((line) => line.phase === "armed" || line.phase === "confirmed")) count += 1;
  }
  return count;
});

/** 季 K 清单里跌到季线 MA10 下方的只数。 */
const dividendZones = computed(() => {
  let count = 0;
  for (const item of dividendList()) {
    const view = dividendView(item.code);
    if (view.deviation !== null && view.deviation < 0) count += 1;
  }
  return count;
});

function TabItem(props: {
  active: boolean;
  label: string;
  icon: IconNode;
  badge: number;
  badgeColor: string;
  onPress: () => void;
}) {
  const badgeText = () => (props.badge > 99 ? "99+" : String(props.badge));
  return (
    <View
      role="tab"
      accessibilityLabel={props.badge > 0 ? `${props.label}，${props.badge} 条提示` : props.label}
      accessibilityState={{ selected: props.active }}
      onPress={props.onPress}
      activeStyle={{ opacity: 0.68 }}
      focusVisibleStyle={focusRing()}
      style={{
        flex: 1,
        minHeight: 56,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
      }}
    >
      <View
        style={{
          width: 60,
          height: 30,
          borderRadius: 15,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: props.active ? colors.muted : "transparent",
        }}
      >
        <Icon icon={props.icon} size={22} tint={props.active ? colors.foreground : colors.mutedForeground} />
        <If when={props.badge > 0}>
          <View
            style={{
              position: "absolute",
              top: -2,
              right: 6,
              minWidth: 16,
              height: 16,
              borderRadius: 8,
              paddingLeft: 4,
              paddingRight: 4,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: props.badgeColor,
            }}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              style={{
                fontSize: 10,
                fontWeight: font.weight("label"),
                color: "#ffffff",
                numberOfLines: 1,
                fontVariant: ["tabular-nums"],
              }}
            >
              {badgeText()}
            </Text>
          </View>
        </If>
      </View>
      <Text
        maxFontSizeMultiplier={1.2}
        style={{
          fontSize: 11,
          fontWeight: props.active ? font.weight("label") : "400",
          color: props.active ? colors.foreground : colors.mutedForeground,
          numberOfLines: 1,
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

/**
 * 底部标签栏：只放两个顶层去处——自选、季 K 买点。
 *
 * 「添加」是动作不是页面，放在页面头部的 + 按钮里；这里像系统标签栏一样有
 * 选中态的胶囊底、足够大的触摸区和底部安全区。
 */
export function TabBar(props: {
  tab: () => "watch" | "dividend";
  onTab: (tab: "watch" | "dividend") => void;
}) {
  return (
    <View
      role="tablist"
      accessibilityLabel="主导航"
      style={{
        flexDirection: "row",
        alignItems: "stretch",
        backgroundColor: colors.background,
        borderTopWidth: stroke.hairline,
        borderTopColor: colors.border,
        paddingTop: 6,
        paddingBottom: safeArea().bottom + 6,
        paddingLeft: 8,
        paddingRight: 8,
      }}
    >
      <TabItem
        active={props.tab() === "watch"}
        label="自选"
        icon={Heart}
        badge={watchAlerts()}
        badgeColor={ARMED}
        onPress={() => props.onTab("watch")}
      />
      <TabItem
        active={props.tab() === "dividend"}
        label="季 K 买点"
        icon={Leaf}
        badge={dividendZones()}
        badgeColor={CONFIRMED}
        onPress={() => props.onTab("dividend")}
      />
    </View>
  );
}
