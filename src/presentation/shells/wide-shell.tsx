import { Scroll, Text, View } from "nsh";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { ChevronLeft, Icon } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import { favorites, homeTab, setHomeTab } from "../state/store";
import { titleOf, type Route } from "../state/route";
import { SymbolPage } from "../screens/SymbolPage";
import { HomeSwitch } from "./home-switch";

/** 宽窗口（平板 / 浏览器）：左边两栏切换，右边是列表或个股。 */
export function WideShell(props: {
  route: () => Route;
  compact: () => boolean;
  onOpen: (code: string) => void;
  onHome: () => void;
  onAdd: () => void;
}) {
  /** 当前打开的那只股票，没打开就是空串。 */
  const routeCode = () => {
    const current = props.route();
    return current.name === "symbol" ? current.code : "";
  };

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <View class="flex-row items-center gap-2" style={{ paddingLeft: 8, paddingTop: 4, paddingBottom: 4 }}>
            <Text class="text-base font-semibold text-foreground">si</Text>
            <Text class="text-xs text-muted-foreground">{`${favorites().length} 只自选`}</Text>
          </View>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={props.route().name === "home" && homeTab() === "watch"}
                onPress={() => {
                  setHomeTab("watch");
                  props.onHome();
                }}
              >
                自选
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={props.route().name === "home" && homeTab() === "dividend"}
                onPress={() => {
                  setHomeTab("dividend");
                  props.onHome();
                }}
              >
                季 K 买点
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <View style={{ paddingLeft: 12, paddingRight: 12, paddingTop: 8 }}>
            <Text class="text-xs text-muted-foreground">
              列表在右边。点一行打开这只票，回到列表按「离触发多近」排好。
            </Text>
          </View>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onPress={props.onAdd}>添加代码</SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <View class="flex-row items-center gap-2" style={{ paddingLeft: 12, paddingRight: 12, paddingTop: 10, paddingBottom: 4 }}>
          <SidebarTrigger />
          <If when={props.route().name === "symbol"}>
            <View class="flex-row items-center gap-1" onPress={props.onHome} role="button" accessibilityLabel="返回列表">
              <Icon icon={ChevronLeft} size={16} tint={colors.mutedForeground} />
              <Text class="text-xs text-muted-foreground">{titleOf({ name: "home" })}</Text>
            </View>
          </If>
          <Text class="text-sm text-muted-foreground">{props.route().name === "home" ? titleOf(props.route()) : ""}</Text>
        </View>
        <Scroll class="flex-1">
          <View class="flex-row" style={{ width: "100%" }}>
            <View style={{ flexGrow: 1 }} />
            <View style={{ width: "100%", maxWidth: 960, paddingLeft: 20, paddingRight: 20, paddingTop: 8, paddingBottom: 24 }}>
              <If
                when={props.route().name === "home"}
                else={<SymbolPage code={routeCode} compact={props.compact} />}
              >
                <HomeSwitch compact={props.compact} onOpen={props.onOpen} onAdd={props.onAdd} />
              </If>
            </View>
            <View style={{ flexGrow: 1 }} />
          </View>
        </Scroll>
      </SidebarInset>
    </SidebarProvider>
  );
}
