import { safeArea, Scroll, Text, View } from "nsh";
import { NavPage, NavStack, type NavStackState } from "@/components/ui/nav-stack";
import { setHomeTab, homeTab } from "../state/store";
import type { Route } from "../state/route";
import { titleOf } from "../state/route";
import { SymbolPage } from "../screens/SymbolPage";
import { TabBar } from "../ui/TabBar";
import { HomeSwitch } from "./home-switch";

/** 手机形态：底部标签栏，个股页推在列表上面。 */
export function MobileShell(props: {
  nav: NavStackState<Route>;
  compact: () => boolean;
  onOpen: (code: string) => void;
  onAdd: () => void;
}) {
  return (
    <NavStack state={props.nav}>
      {(page) => (
        <NavPage
          title={page.name === "home" ? undefined : titleOf(page)}
          header={page.name === "home" ? <View style={{ height: 0 }} /> : undefined}
        >
          <If
            when={page.name === "home"}
            else={
              <Scroll class="flex-1">
                <View
                  style={{
                    width: "100%",
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 4,
                    paddingBottom: safeArea().bottom + 24,
                  }}
                >
                  <SymbolPage code={() => (page.name === "symbol" ? page.code : "")} compact={props.compact} />
                </View>
              </Scroll>
            }
          >
            <View class="flex-1">
              <Scroll class="flex-1">
                <View style={{ width: "100%", paddingLeft: 16, paddingRight: 16, paddingTop: 12, paddingBottom: 12 }}>
                  <HomeSwitch compact={props.compact} onOpen={props.onOpen} onAdd={props.onAdd} />
                </View>
              </Scroll>
              <TabBar tab={homeTab} onTab={(tab) => setHomeTab(tab)} onAdd={props.onAdd} />
            </View>
          </If>
        </NavPage>
      )}
    </NavStack>
  );
}
