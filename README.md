# si

> **si** 取自《聪明的投资者》（The Intelligent Investor）—— 名字是那个缩写，做的事也照那句老话：
> 先看买点，再看风险，别追高。

一个 A 股盯盘小工具：

- **季 K 买点**：用**季 K 的 MA10** 找优质红利股的买点——收盘跌到季线以下就是买点区间，并告诉你现价相对它偏离多少；
- **均线背离**：用日 K 按你设定的 MA 天数（10/20/50/200…）判断「均线背离」，并把预警低点、确认信号画在 K 线上；
- **自选**：收藏几只，打开就能看到它们现在有没有预警。

[Native Shell](https://nsh.dev)（TSX）写界面，[stock-sdk](https://github.com/chengzuopeng/stock-sdk) 取行情，
[shadcn-nsh](https://shadcn-nsh.aning.dev/) 做组件。桌面（Windows / macOS / Linux）、手机（Android）、Web 同一份代码。

## 安装

| 想怎么用 | 怎么装 |
| --- | --- |
| 手机（Android 8+，arm64） | [Releases](https://github.com/HenryZhang-ZHY/si/releases/latest) 下 `si-*-arm64.apk`，或 `adb install -r` |
| 桌面 | Releases 里的 `si-windows.zip` / `si-macos.zip` / `si-linux.tar.gz` |
| 浏览器 | https://henryzhang-zhy.github.io/si/ |
| 从源码跑 | `npm install && nsh run .`（见「跑起来」） |

文件清单和各自的系统要求见下面的「下载」。

首次启动是空的：把常看的代码粘进「添加」里（一行一个），应用不替你选股票。

![自选](docs/shots/home-desktop.png)

> 下面这些截图还是 0.1.2 的界面；0.2 的自选是密集表、季 K 买点是一条 0 线，下次发版一起重截。

## 自选与批量导入

- 列表是密集表：`名称 / 现价 / 涨跌 / 状态 / 距触发`，一屏十二行左右；上面两档筛选：`全部 N` / `要看的 M`。
- 排序：待确认在前、已确认其后、均线上方垫底；同组内按「离触发多近」从近到远。
- 状态三种：`待确认`（琥珀，收盘破了 MA、等跌破那天的低点）、`已确认`（墨色，低点已破、信号出过）、`均线上方`（灰，没有要盯的位）。
- `距触发` 一列：待确认是「再跌几个点」，已确认是「已经破几个点」，均线上方是「离最近的 MA 还有几个点」。
- **批量导入**：点「添加」（手机在底部标签栏、桌面在侧栏底部），整段粘进去就行——只认 **6 位数字**，
  别的字（分组、名字、markdown 的 `-`、表格、`sh`/`.SH` 前后缀、日期涨跌幅）一律忽略：

  ```text
  - 银行
      - 601939 建设银行
      - 601398 工商银行
  ```

  页面上实时显示「识别到 N 个代码」，`导入 N 只` 一次拉完，逐只显示成功/失败，失败的写原因。
  已经在清单里的自动跳过，不算失败；导入并发（一次三只），一只失败不影响其他只。
- 装好之后清单是空的：不预置任何股票，第一屏就是「导入自选 / 导入季 K 买点」。
- 收藏存在 `nsh/storage`（键 `ma.favorites.v1`），重开 App 还在；MA 天数和「回到 MA 上方作废」也一起存了。

两个平台的导航按各自的习惯来：

| | 桌面 | 手机 |
| --- | --- | --- |
| 导航 | 左侧 `Sidebar`：自选 / 季 K 买点 + 底部「添加代码」 | 底部标签栏：自选 / 季 K 买点 / 添加 |
| 打开一只票 | 点列表行，右边换成个股页，顶部面包屑回列表 | 点列表行推入个股页，系统返回键 / 手势 / 头部返回都能回 |
| 内容宽度 | 收到 960 居中 | 通栏，左右 16 |
| 个股页 | 报价 + 三行均线状态 + K 线 + 折叠的信号/规则/数据 | 同一套，只是更窄 |

窗口宽度小于 760 自动切到手机形态，拖窄桌面窗口就能看到。

## 季 K 买点（季 K 的 MA10）

把**季 K 的 MA10** 当优质红利股的买入点——收盘跌到它下面就是买点区间。这一屏把它算出来：

![季 K 买点](docs/shots/dividend.png)

手机上是底部标签栏的「季 K 买点」：

![手机上的季 K 买点](docs/shots/dividend-mobile.png)

- **季 MA10** = 最近 10 个季度收盘价的均值（约 2 年半）。季 K 由月线聚合成：季度开盘取首月开盘、收盘取末月收盘、高低取区间极值。
- **偏离** =（最新价 − 季 MA10）/ 季 MA10。`低于 9.9%` 表示现价比季 MA10 低 9.9%，在买点区间；`高于 3.5%` 表示高出 3.5%。
- 列表**按偏离从低到高排**，越靠上越接近/越低于买点；顶部一行是「共 N 只 · 低于季线 M 只」。
- 数据是**月线**（一只约 200 行）聚合的，不是日线，所以一屏 20 多只也拉得动；打开个股页时用日线再聚合一次，数字一致。
- 清单是内置的常见高股息 A 股（银行 / 电力 / 煤炭 / 石化 / 高速 / 家电 / 白酒），可以自己增删，存在 `ma.dividend.v1`。
  它只是候选池，不是「优质」评级——真要筛优质，还得看分红连续性、股息率、自由现金流，这些 stock-sdk 能取到分红数据（`sdk.fund.dividendList` / `sdk.reference.dividendDetail`），后续可以接。

个股页在 K 线下面也显示同一条结论：`季 MA10 5.97 · 高于 31.5% · 2026Q4`，低于季线时多一枚 `买点区` 标签。

实测抽查（2026-11-27 收盘）：

| 股票 | 最新价 | 季 MA10 | 偏离 | 状态 |
| --- | --- | --- | --- | --- |
| 大秦铁路 601006 | 4.91 | 5.45 | −9.9% | 低于季线（买点区间） |
| 海尔智家 600690 | 22.05 | 23.63 | −6.7% | 低于季线（买点区间） |
| 中国石化 600028 | 5.74 | 5.55 | +3.5% | 高于季线 |
| 农业银行 601288 | 7.86 | 5.97 | +31.5% | 高于季线 |

（数字另外用一段独立脚本从月线重算过，和界面一致。）
## 我理解的规则

> 1. 单次收盘于设定的 MA 下方并不算背离
> 2. 直到第二次收盘于首次收盘于 MA 下方当天的盘中低点才算背离，给出信号

代码里落成一台三状态机（每根日线推进一次，`src/domain/divergence.ts`）：

| 状态 | 含义 | 转移 |
| --- | --- | --- |
| `above` | 收盘 ≥ MA | 收盘 < MA → `armed`，**记住当天的盘中低点 `low`** |
| `armed` | 已收盘跌破 MA，但只有一次，**还不算背离** | 收盘 < `low` → 出信号，`confirmed`；收盘 ≥ MA → 回 `above`（作废） |
| `confirmed` | 已经出过信号 | 收盘 ≥ MA → `above`，才会开始下一次预警 |

所以「第二次收盘于首次…当天的盘中低点」= 预警日之后**任意一天**收盘严格低于预警日的 `low`。
触发日是「出信号」那天，不是预警日。

两个规则里没写、我按常规定的补充（都可改）：

1. **回到 MA 上方就作废**：预警之后如果先收盘回到 MA 上方，这次预警作废，等下一次跌破 MA 重新记低点。
   界面上「回到 MA 上方作废」开关可以关掉，关掉后预警一直挂着，直到收盘跌破低点。
2. **同一次下跌不重复报**：出信号后必须先回到 MA 上方，才可能开始新的预警，避免连续跌破时报一串信号。

以下几个细节也按字面实现：比较用**严格小于**（收盘正好等于低点不算破位）；关键位是**盘中最低价**，不是收盘价；
MA 窗口不足时不出结论。

## K 线图

个股页（`601288`）长这样——报价、三行均线状态、K 线、折叠的信号与规则：

![个股页](docs/shots/601288.png)

图上把整条判定过程画出来了：

- **蜡烛**：红涨绿跌（A 股习惯），带上影线/下影线。
- **均线**：每条配置的 MA 一条线，颜色固定（改配置不会互相串色）。
- **虚线 = 关键位**：从「首次跌破当天」一直画到「被跌破那天」；还在等的那次是半透明的，会一直拉到最新一根。
- **空心圆 = 预警日低点**，**菱形 = 确认信号**（收盘跌破该低点的那根）。
- **虚线水平线 = 最新收盘**，右侧带价格。
- **按住拖动**可看任意一天的 OHLC、涨跌幅和当天各条 MA 的值，十字线跟着走。
- 右上角可切 60 / 120 / 250 个交易日。

![招商银行 600036 两条均线待确认](docs/shots/600036-armed.png)

> **NSH 有 K 线组件吗？** 没有现成的蜡烛图组件。NSH 里跟图表有关的就两个：
> `nsh/base/plot` 的 `Plot`（Line / Area / Bar / Rule / Dot / Cell / Grid / Pie… 这些 mark，适合折线、柱状、饼图）
> 和 `Canvas`（原生 2D 绘图：路径、填充、文字、图片、渐变）。
> 所以这里用 `Canvas` 手绘蜡烛图（`src/ui/KLineChart.tsx`，约 250 行），
> 好处是影线、虚位、标记点、十字线都能精确控制，而且 Canvas 记录一次由平台原生回放，
> 数据变了（信号 / MA 配置 / 窗口宽度）会自动重画。

## MA 设置

- 顶部一排标签就是当前生效的均线，点 `×` 删掉一条。
- 右边输入框填天数回车即添加（`2–500`，最多 6 条），也可以一次填多个，如 `30 60`。
- 改完立刻重算：卡片、K 线、信号表同时更新，不需要重新请求网络。

`601288` 的 3972 根日线（2010-07-15 起，前复权）跑下来：

| 均线 | 当前状态 | 最近一次信号 | 累计 |
| --- | --- | --- | --- |
| MA10 | MA 上方（+0.94%） | 2026-11-05：收 7.25 破 7.26（11-04 低点） | 163 次 |
| MA20 | MA 上方（+3.89%） | 2026-06-25：收 6.12 破 6.20 | 116 次 |
| MA50 | MA 上方（+8.49%） | 2026-06-17：收 6.40 破 6.46 | 64 次 |
| MA200 | MA 上方（+18.36%） | 2026-08-04：收 6.48 破 6.59 | 30 次 |

信号表里「首次跌破 / 关键低点 / 触发收盘 / 间隔」四列就是这条规则的完整证据：

| 触发日 | 均线 | 首次跌破 | 关键低点 | 触发收盘 | 幅度 | 间隔 |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-05 | MA10 | 11-04 | 7.26 | 7.25 | -0.14% | 1 日 |
| 2026-09-18 | MA10 | 09-15 | 6.75 | 6.68 | -1.04% | 3 日 |
| 2026-09-08 | MA10 | 09-07 | 6.66 | 6.63 | -0.45% | 1 日 |
| 2026-08-05 | MA10 | 08-04 | 6.48 | 6.35 | -2.01% | 1 日 |
| 2026-08-04 | MA200 | 07-31 | 6.59 | 6.48 | -1.67% | 2 日 |
| 2026-06-25 | MA20 | 06-24 | 6.20 | 6.12 | -1.29% | 1 日 |

## 跑起来

需要两样东西：[nsh](https://nsh.dev/docs/installation)（编译器 + 运行时，**0.8.x**，`nsh.json` 里写着 `>=0.8, <0.9`）和 Node.js（只为装 stock-sdk）。

```bash
git clone https://github.com/HenryZhang-ZHY/si.git && cd si
npm install          # stock-sdk（shadcn-nsh 的组件已经在仓库里，不用再跑 CLI）

nsh run .            # 本机桌面窗口（Windows / macOS / Linux），改代码热更新
nsh run . --target android   # 装到手机 / 模拟器上开发调试
nsh run . --target web
nsh test .           # 纯逻辑单测，60 个（规则 / 图 / 距离 / 摘要 / 导入 / 分层）
nsh check            # 类型检查
nsh package . --target windows   # 打桌面安装包
```

界面上：

- 底部「添加」里填代码 → `收藏`。支持 `601288` / `sh601288` / `601288.SH`。
- 个股页顶部标签改 **MA 天数**（默认 `10,20,50,200`）；右上角 ♥ 收藏、↻ 刷新。
- 右侧「回到 MA 上方作废」开关切换上面补充规则 1。
- K 线上按住拖动看当天数值；右上角切显示区间。
- 快捷键 Ctrl/⌘+B 折叠侧栏（`SidebarProvider` 自带）。

## 界面组件：shadcn-nsh

界面不是手搓的，用的是 [shadcn-nsh](https://shadcn-nsh.aning.dev/)（`shadcn/ui` 那套「复制进项目、组件归你」的模型，
但画的是 NSH 原生视图，不是 DOM）。用它的 CLI 装，组件源码直接落在 `components/ui/`、`lib/ui/`：

```bash
npx shadcn-nsh@latest init --theme shadcn    # 写 theme.json + lib/ui/theme.ts，给 nsh.json 加 theme 和 @/ 别名
npx shadcn-nsh@latest add sidebar nav-stack card empty item button input badge separator skeleton
npx shadcn-nsh@latest diff                    # 看自己改过哪些
```

用到的组件和各自的角色：

| 组件 | 用在哪 |
| --- | --- |
| `Sidebar`（`SidebarProvider` / `SidebarInset` / `SidebarMenu…`） | 桌面左侧栏：自选入口、收藏行、行尾操作、底部添加；Ctrl+B 折叠、窄屏自动变 sheet |
| `NavStack` + `NavPage` | 手机导航：首页为根、个股页推入，桌面自动画带返回的头部 |
| `Item` / `ItemGroup` / `ItemContent` / `ItemActions` | 首页收藏行 |
| `Badge` | 行内 `待确认 N` / `已确认 N`（`tone="warning"` / `"destructive"`） |
| `Empty` | 没有收藏时的空状态 |
| `Card` | 个股页的 K 线卡、信号卡、规则卡 |
| `Button` / `IconButton` / `Input` | 添加、收藏、刷新、MA 输入 |
| `Skeleton` / `Separator` | 备用（行骨架、分隔线） |
| `lib/ui/icons` 的 `Icon` | 图标（`Heart` `Plus` `CircleX` `Replace` `PanelLeft`…），lucide 同款 `IconNode` |
| `lib/ui/theme` 的 `colors` / `toneColor` | 颜色一律从主题读，换主题整站跟着变 |

主题选的 `shadcn`（neutral 黑白），`theme.json` 里就是 shadcn 那套 token；`nsh.json` 指向它，
所以 `bg-card` / `text-muted-foreground` / `rounded-(--radius)` 这些类名在 App 自己的代码里也能用。
想换风格不用改代码：`npx shadcn-nsh@latest add theme-apple` 之后 `selectTheme(apple)`，
或者直接 `init --theme material` 重选。

> 组件里的行为（键盘、焦点、无障碍、返回手势）都来自 `nsh/base`，shadcn-nsh 只加外观，
> 所以 `NavStack` 的返回、`Sidebar` 的 ⌘/Ctrl+B 都是平台原生的，不用自己写。

## 下载

每个版本都在 [Releases](https://github.com/HenryZhang-ZHY/si/releases) 上：

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| Android | `si-*-arm64.apk`（约 51 MB） | **只发 arm64**（arm64-v8a），Android 8（API 26）以上；旧的 32 位 / armeabi-v7a 设备不再支持 |
| Windows | `si-windows.zip`（15.2 MB） | 解压后运行 `si\si.exe`，Windows 10 1809+ |
| macOS | `si-macos.zip`（14.3 MB） | 解压得到 `si.app`，需要 macOS 14+；ad-hoc 签名，首次打开要右键「打开」或 `xattr -dr com.apple.quarantine si.app` |
| Linux | `si-linux.tar.gz`（24.3 MB） | 解压后运行 `si/si`，需要 GTK 4.14+（Ubuntu 24.04 及以上） |
| Web | https://henryzhang-zhy.github.io/si/ | 浏览器直接开（Safari 16.4+ / Chrome 97+ / Firefox 108+） |

Android 装到手机：

```bash
# USB 连着、开了 USB 调试
adb install -r si-0.3.0-arm64.apk
```

或者把 apk 传到手机（微信 / 网盘 / 数据线），点开安装，第一次要允许「安装未知应用」。
包名 `dev.si.madivergence`，用 debug key 签名（侧载够用；上架要自己生成 keystore）。

自己重打（每个桌面目标只能在其自己的系统上打；Windows 版要在 Windows 上打，macOS 版要在 macOS 上打）：

```bash
npm run package:android     # = nsh package . --target android --abi arm64-v8a
npm run package:windows     # 或 package:macos / package:linux / package:web
nsh package . --target android --run   # 打完直接装到连着的设备并启动
```

`nsh package` 输出的 `.nsh/out/`（或 `-o` 指定的目录）里：
Windows 是 `si\` + `si.zip`（装了 Inno Setup 还会给 `si-setup.exe`），macOS 是 `si.app`，Linux 是 `si/` + `si.tar.gz`。

> Android 包没装 NDK，用的是 NSH 预制的运行时（带全部原生能力），所以 50 MB 偏大。
> `sdkmanager "ndk;<version>"` 装好 NDK 后，`nsh package` 会按 app 实际用到的能力裁剪运行时，包会小很多。

## Web 版与 GitHub Pages

仓库里有两个 workflow：

- **[pages.yml](.github/workflows/pages.yml)**：push 到 `main` 就打 web 包并发到 GitHub Pages（https://henryzhang-zhy.github.io/si/）。
- **[release.yml](.github/workflows/release.yml)**：推一个 `v*` tag，在 windows-latest / macos-latest / ubuntu-latest 上分别打 Windows、macOS、Linux，外加 Android（arm64），一起挂到这个 tag 的 release 上。

本机打 web 包看效果：

```bash
npm run package:web            # 输出 dist/web/si
npx http-server dist/web/si    # 或任何静态服务器；CSP 需要 script-src 'self' 'wasm-unsafe-eval' blob: 'unsafe-inline'
```

> Web 版的行情走浏览器那侧的 JSONP（stock-sdk 自带），所以和原生一样能取到数据，不需要后端代理。
> 存储用浏览器 `localStorage`，按 app id 加前缀（`dev.si.madivergence`），同源的其他应用/页面互不影响。

![手机首页](docs/shots/android-home.png)

![手机个股页](docs/shots/android-detail.png)

移动端做了这些适配：

- 宽度 < 760 就切手机形态：底部标签栏、列表通栏、内容左右 16。
- 顶部按 `safeArea` 留状态栏，滚动时状态栏区域有一层实色背景，不会透出下面的内容。
- 状态栏深色图标（`nsh.json` 的 `statusBar`），启动屏背景和 App 背景同色，点图标到出画面不闪。
- K 线在小屏上高度 200、日期标签自动变少；手指在图上拖动可以看图上的数值，竖向滑动还是滚页面。
- 时间轴要用 `Intl`，NSH 只带设备时区 + `nsh.json` 里 `timeZones` 列的时区，所以补了 `"timeZones": ["Asia/Shanghai"]`
  —— 不加的话 stock-sdk 在 Android 上会报 `Invalid time zone specified: Asia/Shanghai`。

## 代码结构

四层，依赖只许往里指：`presentation → application → domain`，`infrastructure` 只被组合根接上去。
`node tools/check-layers.mjs` 守着这条线（31 个源文件，跑一次就知道有没有人往上回指）。

```
App.tsx                         组合根：一个 Window、一份状态、两个形态（桌面 / 手机）
components/ui/*, lib/ui/*       shadcn-nsh 的组件和主题（CLI 装进来的，源码归项目所有）
theme.json                      主题 token（shadcn neutral），nsh.json 指向它

src/domain/                     纯规则，不碰网络、存储、界面
  bar.ts                        一根日线
  sma.ts                        简单移动平均
  divergence.ts                 ★ 状态机：预警 / 确认 / 上行，analyzeMa / analyzeAll / recentSignals
  quarterly.ts                  ★ 季 K：月线折季度、季 MA、偏离
  chart.ts                      图要画什么：窗口、区间、虚线和标记（不含颜色）
  distance.ts                   ★ 距离：还差多少触发、破多深、离均线多远
  ma-periods.ts                 均线天数：解析、增删、2–500、最多 6 条
  symbol-code.ts                代码：去空格之后就是身份

src/application/                用例和端口，仍然不碰 nsh
  dto.ts                        外面进出和屏幕要用的数据形状
  ports.ts                      两扇门：MarketGateway（行情）、SummaryStore / SettingsStore（存储）
  summarise.ts                  ★ 一次拉取 → 一份摘要（纯函数，接口没给的字段沿用旧值）
  resolve.ts                    ★ 缓存 + 新数据 + 请求状态 → 屏幕上该显示什么（纯函数）
  services.ts                   用例：拉日线/月线 → 摘要 → 落盘
  seeds.ts                      新装时的起始自选和红利清单

src/infrastructure/             适配器，唯一知道外部世界长什么样的地方
  stock-market-gateway.ts       stock-sdk：日线、月线、名称/资金流，两次重试
  nsh-storage.ts                NSH Storage：键名、JSON、版本、坏数据兜底

src/presentation/               界面
  state/store.ts                ★ 信号 + 调用例；读模型交给页面
  state/route.ts                现在在哪一屏
  shells/mobile-shell.tsx       底部标签栏 + NavStack
  shells/desktop-shell.tsx      侧栏 + 一栏内容
  shells/home-switch.tsx        列表那一屏切自选 / 季 K 买点
  screens/WatchPage.tsx         自选：密集表（筛选 / 状态轨 / 距触发）
  screens/DividendPage.tsx      季 K 买点：一条共用的 0 线
  screens/SymbolPage.tsx        个股：报价 / 三行均线状态 / K 线 / 折叠证据
  ui/KLineChart.tsx             Canvas 蜡烛图 + 拖动读数
  ui/DistanceGauge.tsx          一条刻度：● 现价，｜ 关键位
  ui/TabBar.tsx                 手机底部标签栏
  ui/ImportSymbols.tsx          批量导入：一行一个代码，失败的逐条列出
  format.ts                     价格 / 百分比 / 日期 / 金额怎么写
  palette.ts                    涨跌色与状态色（全 app 唯一写死颜色的地方）

src/app/container.ts            组合根：把实现接到端口上
tools/check-layers.mjs          分层守卫
```

数据流：`hydrate()` 先读摘要铺屏 → `services.symbol.load()` 拉日线、压成摘要、落盘 →
信号更新 → `symbolView(code)` 把「缓存 + 新数据 + 请求状态」揉成只读模型给页面。
改 MA 设置只是让 `resolveSymbolState` 重算一次，行情不用重拉。

`src/domain/divergence.ts` 是纯函数，不碰网络也不碰 UI，规则被单测直接钉死：

```ts
const analysis = analyzeMa(bars([10, 10, 10, 9.9, 9.8]), 3);
analysis.signals;          // 1 条：armDate 01-04（低点 9.85）→ triggerDate 01-05（收 9.8）
analysis.phase;            // "confirmed"
```

```ts
const analysis = analyzeMa(bars([10, 10, 10, 9.9, 9.88]), 3);
analysis.signals;          // 0 条：第二次收盘也在 MA 下方，但没跌破 9.85，不算背离
```

`src/domain/chart.ts` 也是纯的，所以图上画什么也能测：

```ts
const model = buildChartModel(bars, [analyzeMa(bars, 3)], 120);
model.arms[0];   // { low: 9.8, from: 3, to: 4, confirmed: true } —— 就是那条虚线
```

## 本地存储

没有后端。收藏、红利清单、MA 天数、「回到 MA 上方作废」开关，全部存在 **NSH 自带的 key-value 存储**里
（`nsh/storage`），API 就是 `Storage.getItem / setItem / removeItem`，值只能是字符串，单应用上限 5 MB：

| 平台 | 存储在哪 |
| --- | --- |
| Windows | `%APPDATA%\dev.si.madivergence\storage.json` |
| macOS | `~/Library/Application Support/dev.si.madivergence/storage.json` |
| Linux | `$XDG_DATA_HOME/dev.si.madivergence/storage.json`（默认 `~/.local/share/...`） |
| Android | 应用私有目录（`filesDir`）下的 `storage.json` |
| Web | 浏览器 `localStorage` |

桌面 / 移动端是引擎的 `FileStorage`：所有键值存成一个 JSON 对象，改动后整份重写（先写临时文件再原子替换），
所以写崩了只会留旧版或新版，不会留半份。Web 是 `localStorage`，键名前缀是 app id，所以同一个域下多个应用互不干扰。

用到的键：

| 键 | 内容 |
| --- | --- |
| `ma.favorites.v1` | 自选列表 `[{ code, name }]` |
| `ma.dividend.v1` | 季 K 买点清单 |
| `ma.periods.v1` | 均线天数 `[10, 20, 50, 200]` |
| `ma.cancelReclaim.v1` | 「回到 MA 上方作废」开关 |
| `ma.homeTab.v1` | 上次停在「自选」还是「季 K 买点」 |
| `ma.cache.v2.<code>` | 一只股票的行情摘要（见下） |

### 缓存：先画出来，再更新

行情数据不再「每次启动重新拉、拉到之前空白」。`src/application/summarise.ts` + `src/infrastructure/nsh-storage.ts` 给每只股票存一份摘要：

```
{ code, name, price, changePercent, mainNet, mainNetRatio,
  firstDate, lastDate, loadedAt, fetchedAt, periods,
  ma: [{ ma, phase, maValue, close, distancePercent, keyLevel,
         armedDate, lastSignalDate, lastBreachPercent, signalCount }],
  quarter: { ma, deviation, lastQuarter },
  signals: [...最近 24 条], signalTotal,
  bars: [...最后 320 根日线] }
```

- 打开 App：先读缓存铺满屏幕（名字、价格、涨跌幅、每条均线的状态和距离、季线），再让网络把新的盖上去；
- 网络回来：重新算一遍摘要、写缓存，界面跟着信号自己刷新；
- 网络挂了：**不擦屏**，继续显示缓存，时间戳停在上次成功那一刻；
- 报价那次没回来：不拿 `null` 覆盖缓存里的涨跌幅和资金流，涨跌幅还能从最后两根日线自己算；
- 名字永远不退回代码：接口 > 收藏名 > 缓存名 > 红利清单名。

一只约 15 KB，十二只不到 200 KB，落在 5 MB 的上限里很宽松。

## 数据来源与两个坑

- 日线：`sdk.kline.cn(code, { period: "daily", adjust: "qfq" })`，默认前复权；失败重试一次。
- 名称 / 主力净流入：`sdk.quotes.fundFlow([code])`。
- **坑 1：`sdk.quotes.cn()` 在 NSH 里拿不到。** 腾讯行情接口返回 GBK，SDK 用 `new TextDecoder("gbk")` 解码，
  而 NSH 运行时的 `TextDecoder` 只认 UTF-8，抛 `The encoding "gbk" is not supported`。
  于是名称改从东财（UTF-8 JSON）的资金流接口拿，价格直接用最后一根日线的收盘价——
  这样界面上的数字和算信号用的数字是同一个，不会一个实时价、一个收盘价。
- **坑 2：前复权会让十几年前的价格变成负数**（农行分红多，`601288` 2010 年的前复权价是负的）。
  算 MA 没问题（同一尺度），但看到负价格别惊讶；要贴交易所原始价就把 `market.ts` 里的 `adjust` 改成 `""` 或 `"hfq"`。

数据来自腾讯 / 东方财富公开接口，有延迟，不适合高频。

## 还没做的

- 盘中实时触发（现在按收盘价判定，最后一天是当日最新价）
- 信号推送（收藏页已经能列出多只标的的预警状态，还没做通知）
- 信号胜率统计 / 回测（`stock-sdk/screener` 里有 `backtest`，可以用同一批信号直接接）
- K 线缩放 / 平移（现在是固定区间的最近 N 根）
