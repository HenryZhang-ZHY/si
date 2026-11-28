import { computed, effect, mount, safeArea, Scroll, Text, View, windowSize } from "nsh";
import { Window } from "nsh/desktop";
import { createNavStack, NavPage, NavStack, type NavStackState } from "@/components/ui/nav-stack";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { CircleX, Icon } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import { favorites, homeTab, hydrate, removeFavorite, setHomeTab, snapshots, type Favorite, type Route } from "./src/lib/store";
import { HomeScreen } from "./src/screens/HomeScreen";
import { SymbolPage } from "./src/screens/SymbolPage";
import { AddSymbol } from "./src/ui/AddSymbol";

/** The name a page's header shows. */
function titleOf(route: Route): string {
  if (route.name === "home") return "si";
  return snapshots()[route.code]?.name ?? route.code;
}

/** A symbol page's code, empty for the home screen. */
function codeOf(route: () => Route): string {
  const current = route();
  return current.name === "symbol" ? current.code : "";
}

/** The desktop shell: the favourites column beside the page it drives. */
function DesktopShell(props: { route: () => Route; compact: () => boolean; onOpen: (code: string) => void; onHome: () => void }) {
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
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
                红利买点
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{`收藏 · ${favorites().length}`}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <Each of={favorites()} key={(favorite: Favorite) => favorite.code}>
                  {(favorite: () => Favorite) => (
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        isActive={props.route().name === "symbol" && codeOf(props.route) === favorite().code}
                        onPress={() => props.onOpen(favorite().code)}
                        tooltip={favorite().name}
                      >
                        {favorite().name}
                      </SidebarMenuButton>
                      <SidebarMenuAction
                        accessibilityLabel={`取消收藏 ${favorite().name}`}
                        onPress={() => removeFavorite(favorite().code)}
                      >
                        <Icon icon={CircleX} size={14} tint={colors.mutedForeground} />
                      </SidebarMenuAction>
                    </SidebarMenuItem>
                  )}
                </Each>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <AddSymbol onAdded={props.onOpen} label="收藏" placeholder="添加代码" stack />
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <View class="flex-row items-center gap-2" style={{ paddingLeft: 12, paddingRight: 12, paddingTop: 10 }}>
          <SidebarTrigger />
          <Text class="text-sm text-muted-foreground">{props.route().name === "home" ? (homeTab() === "dividend" ? "红利买点" : "自选") : titleOf(props.route())}</Text>
        </View>
        <Scroll class="flex-1">
          <View
            style={{
              width: "100%",
              paddingLeft: 20,
              paddingRight: 20,
              paddingTop: 8,
              paddingBottom: 24,
            }}
          >
            <If
              when={props.route().name === "home"}
              else={<SymbolPage code={() => codeOf(props.route)} compact={props.compact} />}
            >
              <HomeScreen compact={props.compact} onOpen={props.onOpen} />
            </If>
          </View>
        </Scroll>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** The phone shell: the list is the root page and a symbol is pushed on top of it. */
function MobileShell(props: { nav: NavStackState<Route>; compact: () => boolean; onOpen: (code: string) => void }) {
  return (
    <NavStack state={props.nav}>
      {(page) => (
        <NavPage title={titleOf(page)} headerStyle={undefined}>
          <Scroll class="flex-1">
            <View
              style={{
                width: "100%",
                paddingLeft: 12,
                paddingRight: 12,
                paddingTop: 12,
                paddingBottom: safeArea().bottom + 16,
              }}
            >
              <If
                when={page.name === "home"}
                else={
                  <SymbolPage
                    code={() => (page.name === "symbol" ? page.code : "")}
                    compact={props.compact}
                  />
                }
              >
                <HomeScreen compact={props.compact} onOpen={props.onOpen} />
              </If>
            </View>
          </Scroll>
        </NavPage>
      )}
    </NavStack>
  );
}

/** The app: a favourites list on the home screen, one symbol's analysis behind it. */
function App() {
  const compact = computed(() => windowSize().width < 760);
  const nav = createNavStack<Route>([{ name: "home" }]);
  const route = computed<Route>(() => {
    const routes = nav.routes();
    return routes.length === 0 ? { name: "home" } : routes[routes.length - 1];
  });

  void hydrate();

  // A window narrowed while a symbol was open: give the phone shell a list to go back to.
  effect(() => {
    if (!compact()) return;
    const routes = nav.routes();
    const top = routes[routes.length - 1];
    if (routes.length === 1 && top !== undefined && top.name === "symbol") {
      nav.setRoutes([{ name: "home" }, top]);
    }
  });

  function open(code: string) {
    if (compact()) nav.push({ name: "symbol", code });
    else nav.setRoutes([{ name: "symbol", code }]);
  }
  function goHome() {
    if (compact()) nav.popToRoot();
    else nav.setRoutes([{ name: "home" }]);
  }

  return (
    <Window id="main" title="si" defaultSize={{ width: 1240, height: 920 }}>
      <View class="flex-1" style={{ backgroundColor: colors.background }}>
        <If
          when={compact()}
          else={<DesktopShell route={route} compact={compact} onOpen={open} onHome={goHome} />}
        >
          <MobileShell nav={nav} compact={compact} onOpen={open} />
        </If>
        {/* keeps scrolled content from showing through the status bar */}
        <If when={compact() && safeArea().top > 0}>
          <View
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: safeArea().top,
              backgroundColor: colors.background,
            }}
          />
        </If>
      </View>
    </Window>
  );
}

mount(App);
