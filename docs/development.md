# 开发指南

本地开发、校验和打包需要的环境与命令；改完之后做什么见文末的提交前检查。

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

nsh test .                  # 单元测试
npm run check               # 类型检查 + 分层守卫
npm run package:web         # 打 Web 静态站 → .nsh/out/si（或 -o 指定目录）
npm run package:android     # 打 arm64 APK → .nsh/out/si.apk
python3 tools/make_icon.py  # 从 assets/icon.svg 重新生成 icon.png（需要 rsvg-convert）
```

其余脚本见 `package.json`。

> 本地 `npm run package:android` 默认使用机器上的 debug key；正式发布由 GitHub Actions 用固定密钥签名，见 [release.md](release.md)。

## 代码结构

四层 + 组合根，各层放什么见 [architecture.md](architecture.md)。目录里的具体文件读源码即得，这里不列清单；测试与源码同目录（`*.test.ts`）。

## 测试与分层守卫

```bash
nsh test .                  # 跑全部单元测试
node tools/check-layers.mjs # 依赖方向 + domain/application 禁框架依赖
```

分层规则以 `tools/check-layers.mjs` 为准，本文不抄表。要新增跨层依赖时：接口放 `application/ports/`，实现放 `infrastructure/`，在 `src/app/container.ts` 接线。

## 界面栈与组件

界面用 [shadcn-nsh](https://shadcn-nsh.aning.dev/)（shadcn/ui 的「源码归项目」模型，但画的是 NSH 原生视图，不是 DOM）。组件源码在 `components/ui/` 和 `lib/ui/`，主题 token 在 `theme.json`，设计说明见 [design.md](design.md)。

```bash
npx shadcn-nsh@latest add <component>   # 添加组件
npx shadcn-nsh@latest diff              # 查看对已装组件的本地修改
```

- 新图标：在 `lib/ui/icons.tsx` 里加 lucide 同款的图标节点。
- 颜色、圆角、间距、按压反馈：一律从 `lib/ui/theme` 读取，不在页面里写死。
- 主题是 `shadcn neutral`（`theme.json` + `themes/shadcn.ts`），`nsh.json` 的 `theme` 指向它；也可以用 CLI 换主题后 `selectTheme`。

## 图标

- 源稿：`assets/icon.svg`（可编辑的矢量）
- 生成：`python3 tools/make_icon.py` → 根目录 `icon.png`（1024×1024，NSH 打包使用）
- 依赖：`rsvg-convert`（Ubuntu 可装 `librsvg2-bin`）
- 设计说明与安全区考虑见 [design.md](design.md)

## 本地 mock、静态服务与截图

浏览器里行情接口可能受跨域或 WAF 影响，`tools/mock-api.mjs` 提供确定性的 mock 数据：

```js
import { installMocks } from "./tools/mock-api.mjs";
await installMocks(page); // Playwright page.route 拦截行情请求
```

- `tools/serve.mjs <构建目录> [端口]`：本地静态服务器
- `tools/mobile-shots.mjs [url] [outDir]`：用 `playwright-core` 截图；需要 `CHROME_PATH`（Chrome/Chromium 路径）
- `tools/mock-api.mjs`：mock 行情网关

应用内更新使用 NSH 原生 `nsh/updater` 的 `promptForUpdate`（见 `App.tsx`），Release 的 `latest.json` 由 `nsh update-manifest` 生成；发布与更新行为见 [release.md](release.md)。

## 提交前检查

```bash
npm run check && nsh test .
```

发布新版本按 [release.md](release.md) 执行。
