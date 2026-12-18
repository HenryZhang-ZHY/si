import { platform, safeArea, Scroll, signal, View } from "nsh";
import { IconButton } from "@/components/ui/button";
import { NavPage, NavStack, type NavStackState } from "@/components/ui/nav-stack";
import { Plus, RefreshCw } from "@/lib/ui/icons";
import { header } from "@/lib/ui/theme";
import { titleOf, type Route } from "../state/route";
import {
  favorites,
  homeTab,
  loadSymbol,
  refreshDividends,
  refreshWatchlist,
  setHomeTab,
} from "../state/store";
import { SymbolPage } from "../screens/SymbolPage";
import { TabBar } from "../ui/TabBar";
import { HomeSwitch } from "./home-switch";

/**
 * 手机形态：底部两个标签页 + 推入的个股页。
 *
 * 每个页面都带自己的原生页头（Android/iOS）或应用页头（Web/桌面窄窗）：
 * 首页显示当前标签名和添加入口，个股页显示返回按钮与股票中文名。
 */
export function MobileShell(props: {
  nav: NavStackState<Route>;
  compact: () => boolean;
  onOpen: (code: string) => void;
  onAdd: () => void;
}) {
  const homeRefreshing = signal(false);
  const detailRefreshing = signal(false);

  async function refreshHome() {
    if (homeRefreshing()) return;
    homeRefreshing.set(true);
    try {
      if (homeTab() === "dividend") await refreshDividends();
      else await refreshWatchlist();
    } finally {
      homeRefreshing.set(false);
    }
  }

  async function refreshDetail(code: string) {
    if (detailRefreshing()) return;
    detailRefreshing.set(true);
    try {
      await loadSymbol(code, true);
    } finally {
      detailRefreshing.set(false);
    }
  }

  return (
    <NavStack
      state={props.nav}
      style={{
        flex: 1,
        // Web/PWA 的刘海区域由页面自己的页头让出来；原生由系统页头处理。
        paddingTop: platform.os === "web" ? safeArea().top : 0,
      }}
    >
      {(page) => (
        <NavPage
          title={titleOf(page)}
          headerStyle={header.headerStyle}
          headerRight={
            page.name === "home" ? (
              <View class="flex-row items-center">
                <If when={homeTab() === "watch" && favorites().length > 0}>
                  <IconButton
                    icon={RefreshCw}
                    accessibilityLabel="刷新全部自选"
                    disabled={homeRefreshing()}
                    onPress={() => void refreshHome()}
                  />
                </If>
                <IconButton icon={Plus} accessibilityLabel="添加代码" onPress={props.onAdd} />
              </View>
            ) : undefined
          }
        >
          <If
            when={page.name === "home"}
            else={
              <Scroll
                class="flex-1"
                keyboardDismissMode="on-drag"
                refreshing={detailRefreshing()}
                onRefresh={() => {
                  if (page.name === "symbol") void refreshDetail(page.code);
                }}
              >
                <View
                  style={{
                    width: "100%",
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 8,
                    paddingBottom: safeArea().bottom + 24,
                  }}
                >
                  <SymbolPage
                    code={() => (page.name === "symbol" ? page.code : "")}
                    compact={props.compact}
                  />
                </View>
              </Scroll>
            }
          >
            <View class="flex-1">
              <Scroll
                class="flex-1"
                keyboardDismissMode="on-drag"
                refreshing={homeRefreshing()}
                onRefresh={() => void refreshHome()}
              >
                <View
                  style={{
                    width: "100%",
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 12,
                    paddingBottom: 16,
                  }}
                >
                  <HomeSwitch compact={props.compact} onOpen={props.onOpen} onAdd={props.onAdd} />
                </View>
              </Scroll>
              <TabBar tab={homeTab} onTab={(tab) => setHomeTab(tab)} />
            </View>
          </If>
        </NavPage>
      )}
    </NavStack>
  );
}
