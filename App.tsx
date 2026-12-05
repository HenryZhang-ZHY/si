import { computed, effect, mount, safeArea, signal, View, windowSize } from "nsh";
import { Window } from "nsh/desktop";
import { createNavStack } from "@/components/ui/nav-stack";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { colors } from "@/lib/ui/theme";
import { addDividend, addFavorite, homeTab, hydrate } from "./src/presentation/state/store";
import type { Route } from "./src/presentation/state/route";
import { DesktopShell } from "./src/presentation/shells/desktop-shell";
import { MobileShell } from "./src/presentation/shells/mobile-shell";
import { AddSymbol } from "./src/presentation/ui/AddSymbol";

/**
 * 组合根：一份状态，两个形态。
 *
 * 手机用底部标签栏 + `NavStack`，桌面用侧栏 + 一栏内容；两边读同一份信号，所以
 * 拖窄拖宽不会丢东西。
 */
function App() {
  const compact = computed(() => windowSize().width < 760);
  const nav = createNavStack<Route>([{ name: "home" }]);
  const addOpen = signal(false);
  const route = computed<Route>(() => {
    const routes = nav.routes();
    return routes.length === 0 ? { name: "home" } : routes[routes.length - 1]!;
  });

  void hydrate();

  // 窄窗里从个股回到列表时，保证栈里有一个列表页可以退。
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
          else={
            <DesktopShell
              route={route}
              compact={compact}
              onOpen={open}
              onHome={goHome}
              onAdd={() => addOpen.set(true)}
            />
          }
        >
          <MobileShell nav={nav} compact={compact} onOpen={open} onAdd={() => addOpen.set(true)} />
        </If>

        <Sheet open={addOpen()} onOpenChange={(event) => addOpen.set(event.open)}>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>{homeTab() === "dividend" ? "加进红利清单" : "加进自选"}</SheetTitle>
            </SheetHeader>
            <View style={{ paddingTop: 12 }}>
              <AddSymbol
                add={homeTab() === "dividend" ? addDividend : addFavorite}
                onAdded={(code) => {
                  addOpen.set(false);
                  if (homeTab() === "dividend") return;
                  open(code);
                }}
                label={homeTab() === "dividend" ? "加入清单" : "收藏"}
                placeholder={homeTab() === "dividend" ? "股票代码，如 600886" : "股票代码，如 600036"}
                hint={
                  homeTab() === "dividend"
                    ? "季 MA10 = 最近 10 个季度收盘均值，低于它就是买点区。"
                    : "加进自选后，列表会按「离触发多近」排。"
                }
              />
            </View>
          </SheetContent>
        </Sheet>

        {/* 顶部状态栏挡住滚动内容 */}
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
