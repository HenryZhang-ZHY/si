# 开发指南

## 环境准备

- [NSH](https://nsh.dev/docs/installation) **0.10.x**（`nsh.json` 要求 `>=0.10, <0.11`）
- Node.js（安装 `stock-sdk` 依赖；CI 用 Node 22）
- 打 Android 包时还需要 Android SDK（platforms;android-35、build-tools;35.0.0）和 JDK
- 重新生成图标需要 `rsvg-convert`（librsvg）
- 本地截图工具需要 Chrome/Chromium 和 `playwright-core`（可选，按需 `npm i --no-save playwright-core`）

## 常用命令

```bash
npm install                 # 安装依赖（shadcn-nsh 组件已在仓库里，不用重新 init）

nsh run .                   # 本机窗口开发（热更新）
nsh run . --target web      # 浏览器调试
nsh run . --target android  # 装到手机/模拟器调试

nsh test .                  # 单元测试（78 个）
npm run check               # 类型检查 + 分层守卫
npm run package:web         # 打 Web 静态站 → .nsh/out/si（或 -o 指定目录）
npm run package:android     # 打 arm64 APK → .nsh/out/si.apk
python3 tools/make_icon.py  # 从 assets/icon.svg 重新生成 icon.png（需要 rsvg-convert）
```

> 本地 `npm run package:android` 默认使用机器上的 debug key；正式发布由 GitHub Actions 用固定密钥签名，见 [release.md](release.md)。

## 代码结构

四层 + 组合根，详细依赖规则见 [architecture.md](architecture.md)：

| 目录 | 职责 |
| --- | --- |
| `src/domain/` | 纯规则、值对象、领域服务；零框架依赖 |
| `src/application/` | 用例、端口接口、摘要装配、纯辅助 |
| `src/infrastructure/` | `stock-sdk` 和 NSH Storage 适配器 |
| `src/presentation/` | 信号 store、selectors、视图模型、壳层、页面、组件 |
| `src/app/container.ts` | 组合根：把适配器接到端口并组装用例 |
| `App.tsx` | 应用入口：Window、导航栈、添加弹层，挂载前 `configureStore` |
| `components/ui/`, `lib/ui/` | shadcn-nsh 设计系统（已复制进仓库，归项目所有） |
| `assets/icon.svg`, `icon.png` | 图标源稿与 1024×1024 位图 |
| `tools/` | 分层守卫、图标渲染、mock API、静态服务器、截图脚本 |

## 测试与分层守卫

```bash
nsh test .                  # 领域 / 用例 / 视图模型 / 摘要 / 导入
node tools/check-layers.mjs # 依赖方向 + domain/application 禁框架依赖
```

测试布局：

- `src/domain/*.test.ts`：纯领域规则；
- `src/application/application.test.ts`、`import.test.ts`：摘要、名称、并发池、去重；
- `src/application/use-cases/use-cases.test.ts`：用内存仓储和假行情网关测用例流程与并发顺序；
- `src/presentation/state/view-models.test.ts`：展示读模型。

`tools/check-layers.mjs` 会扫描 `src/` 下非测试源码，强制：

- `domain` 只能依赖 `domain`；
- `application` 只能依赖 `domain` / `application`，且不能 import `nsh`、`stock-sdk`、`@/`；
- `presentation` 不能依赖 `app` 或 `infrastructure`；
- 新增跨层依赖时优先把接口放 `application/ports/`，实现放 `infrastructure/`，在 `src/app/container.ts` 接线。

## 界面栈与组件

界面用 [shadcn-nsh](https://shadcn-nsh.aning.dev/)（shadcn/ui 的「源码归项目」模型，但画的是 NSH 原生视图，不是 DOM）。组件源码在 `components/ui/` 和 `lib/ui/`，主题 token 在 `theme.json`，设计说明见 [design.md](design.md)。

```bash
npx shadcn-nsh@latest add <component>   # 添加组件
npx shadcn-nsh@latest diff              # 查看对已装组件的本地修改
```

常用组件：

| 组件 | 用在哪 |
| --- | --- |
| `Sidebar`（`SidebarProvider` / `SidebarInset` / `SidebarMenu…`） | 宽窗口左侧栏 + `Ctrl/⌘+B` 折叠 |
| `NavStack` + `NavPage` | 手机导航；原生端用系统页头，Web/桌面端用 `PageHeader` |
| `Button` / `IconButton` / `Input` | 添加、收藏、刷新、导入、MA 输入 |
| `Segmented` | 全部 / 要看的筛选、60/120/250 日区间 |
| `Sheet` | 导入弹层、均线设置、季线说明 |
| `Badge` / `Empty` / `Card` 等 | 状态标签、空状态、内容卡片 |
| `lib/ui/icons` 的 `Icon` + `IconNode` | lucide 同款图标；加新图标在 `lib/ui/icons.tsx` 加节点 |
| `lib/ui/theme` 的 `colors` / `surface` / `motion` 等 | 所有颜色、圆角、间距、按压反馈从主题读取 |

主题是 `shadcn neutral`（`theme.json` + `themes/shadcn.ts`），`nsh.json` 的 `theme` 指向它；也可以用 CLI 换主题后 `selectTheme`。

## 图标

- 源稿：`assets/icon.svg`（可编辑的矢量）
- 生成：`python3 tools/make_icon.py` → 根目录 `icon.png`（1024×1024，NSH 打包使用）
- 依赖：`rsvg-convert`（Ubuntu 可装 `librsvg2-bin`）
- 设计说明与安全区考虑见 [design.md](design.md)

## 本地 mock、静态服务与截图

浏览器里行情接口可能受跨域或 WAF 影响，`tools/mock-api.mjs` 提供确定性的 mock 数据（包括 stock-sdk 当前使用的东财 K 线接口）：

```js
import { installMocks } from "./tools/mock-api.mjs";
await installMocks(page); // Playwright page.route 拦截行情请求
```

- `tools/serve.mjs <构建目录> [端口]`：本地静态服务器
- `tools/mobile-shots.mjs [url] [outDir]`：用 `playwright-core` 截图；需要 `CHROME_PATH`（Chrome/Chromium 路径）
- `tools/mock-api.mjs`：mock 行情网关（日线/月线/资金流）

应用内更新使用 NSH 原生 `nsh/updater` 的 `promptForUpdate`（见 `App.tsx`），Release 的 `latest.json` 由 `nsh update-manifest` 生成；发布与更新行为见 [release.md](release.md)。

文档截图使用的 mock 代码：`601288 农业银行`、`600036 招商银行`、`600900 长江电力`、`601006 大秦铁路`、`600028 中国石化`、`600690 海尔智家`、`601088 中国神华`。

## 提交前检查

```bash
npm run check && nsh test .
```

发布新版本按 [release.md](release.md) 执行。
