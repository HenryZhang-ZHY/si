import { computed, effect, mount, platform, safeArea, signal, View, windowSize } from "nsh";
import { Window } from "nsh/desktop";
import { promptForUpdate } from "nsh/updater";
import { createNavStack } from "@/components/ui/nav-stack";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { colors } from "@/lib/ui/theme";
import { configureStore, homeTab, hydrate, importDividends, importFavorites } from "./src/presentation/state/store";
import { createAppContainer } from "./src/app/container";
import type { Route } from "./src/presentation/state/route";
import { WideShell } from "./src/presentation/shells/wide-shell";
import { MobileShell } from "./src/presentation/shells/mobile-shell";
import { ImportSymbols } from "./src/presentation/ui/ImportSymbols";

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

  // NSH 原生更新提示：Android 上检查 GitHub Release 的 latest.json，
  // 有新版本时弹出系统样式提示并打开下载链接；Web / 开发环境自动跳过。
  effect(() => {
    if (platform.os === "android") {
      void promptForUpdate({ quiet: true, locale: "zh-CN" });
    }
  });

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
            <WideShell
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
              <SheetTitle>{homeTab() === "dividend" ? "导入季 K 买点" : "导入自选"}</SheetTitle>
            </SheetHeader>
            <View style={{ paddingTop: 12 }}>
              <ImportSymbols
                run={(text, onProgress) =>
                  homeTab() === "dividend" ? importDividends(text, onProgress) : importFavorites(text, onProgress)
                }
                onClose={() => addOpen.set(false)}
                hint={
                  homeTab() === "dividend"
                    ? "季 K 的 MA10 = 最近 10 个季度收盘均值，低于它就是买点区。加进来的股票会自动更新行情；一行一个代码，也可以粘贴一整段。"
                    : "加进自选后按「离触发多近」排，行情会自动更新；一行一个代码，也可以粘贴一整段。"
                }
              />
            </View>
          </SheetContent>
        </Sheet>

        {/* 原生端顶部状态栏挡住滚动内容；Web 端由页面页头自己让出刘海区。 */}
        <If when={compact() && platform.os !== "web" && safeArea().top > 0}>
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

configureStore(createAppContainer());
mount(App);
