import { Text, View } from "nsh";
import { safeArea } from "nsh";
import { Heart, Icon, Leaf, Plus } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";

/** 底部标签栏：拇指够得到的三格——自选、季 K 买点、添加。 */
export function TabBar(props: {
  tab: () => "watch" | "dividend";
  onTab: (tab: "watch" | "dividend") => void;
  onAdd: () => void;
}) {
  const bottom = () => safeArea().bottom;

  return (
    <View
      class="border-t border-border"
      style={{
        backgroundColor: colors.background,
        paddingBottom: bottom() + 8,
        paddingTop: 8,
      }}
    >
      <View class="flex-row">
        <View
          class="flex-1 items-center gap-1"
          onPress={() => props.onTab("watch")}
          role="tab"
          accessibilityLabel="自选"
          style={{ paddingTop: 2, paddingBottom: 2 }}
        >
          <Icon
            icon={Heart}
            size={20}
            tint={props.tab() === "watch" ? colors.foreground : colors.faint}
          />
          <Text
            class={props.tab() === "watch" ? "text-xs font-medium" : "text-xs"}
            style={{ color: props.tab() === "watch" ? colors.foreground : colors.mutedForeground }}
          >
            自选
          </Text>
        </View>

        <View
          class="flex-1 items-center gap-1"
          onPress={() => props.onTab("dividend")}
          role="tab"
          accessibilityLabel="季 K 买点"
          style={{ paddingTop: 2, paddingBottom: 2 }}
        >
          <Icon
            icon={Leaf}
            size={20}
            tint={props.tab() === "dividend" ? colors.foreground : colors.faint}
          />
          <Text
            class={props.tab() === "dividend" ? "text-xs font-medium" : "text-xs"}
            style={{ color: props.tab() === "dividend" ? colors.foreground : colors.mutedForeground }}
          >
            季 K 买点
          </Text>
        </View>

        <View
          class="flex-1 items-center gap-1"
          onPress={props.onAdd}
          role="button"
          accessibilityLabel="添加"
          style={{ paddingTop: 2, paddingBottom: 2 }}
        >
          <Icon icon={Plus} size={20} tint={colors.faint} />
          <Text class="text-xs" style={{ color: colors.mutedForeground }}>
            添加
          </Text>
        </View>
      </View>
    </View>
  );
}
