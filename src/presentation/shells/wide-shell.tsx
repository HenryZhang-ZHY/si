import { Scroll, signal, Text, View } from "nsh";
import { Button, IconButton } from "@/components/ui/button";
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
import { ChevronLeft, Heart, Leaf, Plus, RefreshCw, Icon, type IconNode } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import { favorites, homeTab, refreshWatchlist, setHomeTab } from "../state/store";
import { titleOf, type Route } from "../state/route";
import { SymbolPage } from "../screens/SymbolPage";
import { HomeSwitch } from "./home-switch";

function SidebarLabel(props: { icon: IconNode; text: string }) {
  return (
    <View class="flex-row items-center gap-2">
      <Icon icon={props.icon} size={16} tint={colors.mutedForeground} />
      <Text class="text-sm">{props.text}</Text>
    </View>
  );
}

/** 宽窗口（平板 / 浏览器）：左边两栏切换，右边是列表或个股。 */
export function WideShell(props: {
  route: () => Route;
  compact: () => boolean;
  onOpen: (code: string) => void;
  onHome: () => void;
  onAdd: () => void;
}) {
  const refreshing = signal(false);

  /** 当前打开的那只股票，没打开就是空串。 */
  const routeCode = () => {
    const current = props.route();
    return current.name === "symbol" ? current.code : "";
  };

  async function refreshWatch() {
    if (refreshing()) return;
    refreshing.set(true);
    try {
      await refreshWatchlist();
    } finally {
      refreshing.set(false);
    }
  }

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
                <SidebarLabel icon={Heart} text="自选" />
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
                <SidebarLabel icon={Leaf} text="季 K 买点" />
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <View style={{ paddingLeft: 12, paddingRight: 12, paddingTop: 8 }}>
            <Text class="text-xs text-muted-foreground">
              点一行打开这只票；列表按「离触发多近」排好。
            </Text>
          </View>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onPress={props.onAdd}>
                <SidebarLabel icon={Plus} text="添加代码" />
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <View
          class="flex-row items-center gap-2"
          style={{ paddingLeft: 12, paddingRight: 12, paddingTop: 8, paddingBottom: 6 }}
        >
          <SidebarTrigger />
          <If when={props.route().name === "symbol"}>
            <Button
              variant="ghost"
              size="sm"
              icon={ChevronLeft}
              onPress={props.onHome}
              accessibilityLabel="返回列表"
            >
              {titleOf({ name: "home" })}
            </Button>
            <Text class="text-sm text-muted-foreground">/</Text>
            <Text class="text-base font-semibold text-foreground" style={{ flexShrink: 1, numberOfLines: 1 }}>
              {titleOf(props.route())}
            </Text>
          </If>
          <If when={props.route().name === "home"}>
            <Text class="text-base font-semibold text-foreground">{titleOf(props.route())}</Text>
          </If>
          <If when={props.route().name === "home" && homeTab() === "watch"}>
            <View class="flex-1" />
            <IconButton
              icon={RefreshCw}
              accessibilityLabel="刷新全部自选"
              disabled={refreshing()}
              onPress={() => void refreshWatch()}
            />
          </If>
        </View>
        <Scroll class="flex-1" keyboardDismissMode="on-drag">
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
