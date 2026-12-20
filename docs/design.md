# 界面与视觉

## 设计语言

整体方向是 **安静、清晰、为数据让路**：不靠装饰堆叠，用层级、留白、细分隔线和克制的颜色传达状态；遵循 NSH 与移动端平台的交互习惯。

- **布局**：手机/窄窗走 NavStack + 系统页头 + 底部两个顶层标签（自选 / 季 K 买点），两屏共用一份股票池、各自只看自己的规则；平板/桌面浏览器走左侧栏 + 一屏内容，宽度最大 960 居中。窗口宽度 < 760 自动切到手机形态。
- **页头**：首页页头显示当前标签名，右上角放「编辑」、刷新（自选）和添加 `+`；编辑态按钮变成「完成」，隐藏刷新与 `+`。个股页显示返回按钮和股票中文名。Web/桌面端由应用绘制 `PageHeader`，Android/iOS 用系统页头。
- **底部标签栏**：只放两个顶层去处，选中项有胶囊底 + 图标/文字颜色变化 + 数量角标；「添加」是动作，不占标签位。编辑态由底部「删除 N 只」条取代标签栏。
- **卡片与列表**：列表行是整行可点的卡片（按压态背景变化、足够大的触摸区域、名称/代码 + 价格/涨跌 + 状态/距离）；各区用细边线和留白分组，避免卡片套卡片。
- **状态必须可见**：待确认（琥珀）、已确认（墨色）、均线上方（灰）、买点区（墨色）、刷新失败（琥珀提示条 + 重试）；加载、空状态、错误状态都有对应界面。
- **动效**：只用于反馈和状态变化（按压反馈、弹层过渡、Tab 指示），支持系统减少动态效果设置；不做装饰性动画。
- **无障碍**：列表行、按钮、标签、折叠区、开关都有 `role` / `accessibilityLabel` / `accessibilityState`；手机触摸目标遵守 44–48pt 级别；尊重 `safeArea`（刘海/状态栏/底部手势条）。

## 颜色与 token

主题是 shadcn neutral（`theme.json` 和 `themes/shadcn.ts`），完整机器可读规格在根目录 [DESIGN.md](../DESIGN.md)。应用代码通过 `lib/ui/theme` 的 `colors` / `surface` / `font` / `rounded` 等读取，而不是写死颜色；唯一例外是行情专用的 `src/presentation/palette.ts`（A 股涨跌色、状态色、均线固定色）。

| 角色 | 浅色 | 用途 |
| --- | --- | --- |
| `background` / `card` | `#ffffff` | 页面和卡片表面 |
| `foreground` | `#0a0a0a` | 主文字、主要图标 |
| `muted-foreground` | `#737373` | 次要说明、代码、时间 |
| `border` | `#e5e5e5` | 细边线、分隔线 |
| `primary` | `#171717` | 主按钮、选中墨色 |
| `warning` | 琥珀 `#b45309` 系 | 待确认、错误提示 |
| `destructive` | `#e7000b` | 危险/错误语义 |

行情色板（`palette.ts`）：涨红 `#d64541`、跌绿 `#2e8b62`、待确认 `#b45309`（底色 `#fdf1e3`）、已确认 `#14161a`；均线按周期固定配色，加一条均线不会让别的线换色。

## 字号与间距

- 字体：系统字体（`font-sans: system-ui`）。
- 字号层级：caption 11 / detail 12 / body 13 / label 14 / title 16 / headline 20 / display 26；触屏按钮用 14–17，触屏正文可到 16。
- 圆角：control 8px、container 12px、modal 14px；控件和表面同用有限圆角阶梯。
- 触屏目标：按钮默认 40（32/36/44 阶梯，配合 `hitSlop` 补足 44）；列表行最小 48–72；底部标签 56 + 安全区。

## 组件与实现

界面不是手搓控件，基于 [shadcn-nsh](https://shadcn-nsh.aning.dev/) 复制进仓库的组件（`components/ui/`、`lib/ui/`）组合而成：`Button`、`IconButton`、`Input`、`Segmented`、`Sheet`、`Badge`、`Empty`、`Sidebar`、`NavStack`/`NavPage` 等。组件的行为、焦点、键盘、无障碍和返回手势来自 `nsh/base`，shadcn-nsh 负责外观；主题换肤时界面跟着 token 变。

特定于本应用的展示组件在 `src/presentation/ui/`：

- `KLineChart.tsx`：Canvas 手绘蜡烛图 + 拖动读数（最后一根日线的竖虚线和轴上圆手柄，按住横向拖动逐日读数；NSH 没有现成 K 线组件）。
- `DistanceGauge.tsx`：一条距离刻度（● 现价，｜ 关键位/均线）和状态标签。
- `TabBar.tsx`：手机底部两个标签及提示数角标。
- `ImportSymbols.tsx`：添加代码弹层的内容：粘贴按钮、整宽「导入 N 只」、按 加入 / 已在池子里 / 没取到日线 三类的导入结果和两个去处。
- `EditBar.tsx` / `Checkbox.tsx`：编辑态底部「删除 N 只」条和行尾圆形勾选。

## 图标设计

<p align="left">
  <img src="../icon.png" width="220" alt="si 应用图标" />
</p>

- **概念**：以应用名 **si** 为主体的定制字形——圆润的象牙白 `S` 配一条简洁的 `i` 竖笔，`i` 的圆点用暖金色，提亮视觉焦点；像一枚安静、克制的高端品牌印记，而不是堆满蜡烛图的工具图标。
- **底色**：深墨蓝黑径向渐变，中心有极淡的暖色光晕，给象牙白和金色提供足够对比。
- **适配**：完整方形出血背景，核心图形落在中心约 66% 安全区内；经 48px 小尺寸预览验证可读；Android 启动器会按其形状遮罩。
- **源稿与生成**：`assets/icon.svg` 是矢量源稿，`python3 tools/make_icon.py` 通过 `rsvg-convert` 生成 1024×1024 的 `icon.png`。修改图标请改 SVG 而不是直接画位图。
- **启动屏**：`nsh.json` 的 `android.launchScreen.background` 与 App 背景同为 `#f5f6f8`，启动过渡不闪白。

## 截图

新版界面截图（mock 行情，仅作 UI 展示）：

| 手机自选 | 手机季 K 买点 | 手机个股 |
| --- | --- | --- |
| <img src="shots/mobile-watch.png" width="220" alt="手机自选" /> | <img src="shots/mobile-dividend.png" width="220" alt="手机季 K 买点" /> | <img src="shots/mobile-detail.png" width="220" alt="手机个股" /> |

| 宽屏自选 | 宽屏季 K 买点 | 宽屏个股 |
| --- | --- | --- |
| <img src="shots/wide-watch.png" width="300" alt="宽屏自选" /> | <img src="shots/wide-dividend.png" width="300" alt="宽屏季 K 买点" /> | <img src="shots/wide-detail.png" width="300" alt="宽屏个股" /> |

## 移动端与宽屏差异

| | 宽窗口（平板 / 浏览器） | 手机 |
| --- | --- | --- |
| 导航 | 左侧 `Sidebar`：si + 池子只数、自选 / 季 K 买点 + 底部「添加代码」（编辑态隐藏） | 底部两个标签：自选 / 季 K 买点；「添加」在页头右上角 `+` |
| 池子管理 | 顶栏「编辑 / 完成」，行尾勾选列，底部「删除 N 只」条 | 页头「编辑 / 完成」，行尾勾选，底部「删除 N 只」条取代标签栏 |
| 打开个股 | 点行，右侧换成个股页；顶部面包屑回列表 | 推入个股页；系统返回键 / 手势 / 页头返回 |
| 内容宽度 | 960 居中 | 通栏，左右 16 |
| 刷新 | 顶栏右侧刷新按钮 | 页头刷新按钮（自选）+ 列表/详情下拉刷新 |
| 快捷键 | `Ctrl/⌘+B` 折叠侧栏 | — |

状态栏、底部安全区、键盘抬起时的弹层避让和 Android 返回手势均由 NSH 原语与 `safeArea` / `keyboardFrame` 适配。
