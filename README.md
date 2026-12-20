# si

> **si** 取自《聪明的投资者》（*The Intelligent Investor*）—— 先看买点，再看风险，别追高。

一个 A 股盯盘小工具，用 **季 K 的 MA10** 找红利股买点，用 **均线背离状态机** 跟踪日线预警与确认信号。
Native Shell（TSX）写界面，[stock-sdk](https://github.com/chengzuopeng/stock-sdk) 取行情，[shadcn-nsh](https://shadcn-nsh.aning.dev/) 做设计系统；只发手机（Android）和浏览器两个形态，宽窗口自动切两栏布局。

<p>
  <img src="docs/shots/mobile-watch.png" width="240" alt="手机自选页" />
  <img src="docs/shots/mobile-dividend.png" width="240" alt="手机季 K 买点页" />
  <img src="docs/shots/mobile-detail.png" width="240" alt="手机个股详情页" />
</p>

## 能做什么

- **一个股票池，两个视图**：只维护一份股票池，导入一次两张屏都出现；自选屏按均线状态看，季 K 买点屏按季线 MA10 偏离看。
- **自选**：按「离触发多近」排序，一眼看出待确认、已确认和距触发幅度。
- **季 K 买点**：按季线 MA10 算偏离，低于季线的排在最前面，买点区一眼可见。
- **个股详情**：报价、每条均线的状态与距离、可拖动读数的日 K 与均线图、季线结论、背离信号和规则说明。
- **池子可以删**：两张屏页头进入编辑态，勾选后一次删掉；数据始终跟随池子，打开 App、下拉刷新或点刷新都会更新日线和季线。
- **手机 / 宽屏各自原生**：手机用系统页头 + 底部两个标签页（自选 / 季 K 买点）；平板和桌面浏览器用左侧栏 + 宽内容区。

## 下载与安装

| 平台 | 获取方式 |
| --- | --- |
| Android（arm64，Android 8+） | 从 [Releases](https://github.com/HenryZhang-ZHY/si/releases/latest) 下载 `si-<version>-arm64.apk` |
| Web | https://henryzhang-zhy.github.io/si/ |

更细的安装、从源码运行和首次上手见 [docs/getting-started.md](docs/getting-started.md)。

> 从 0.5.0 起 Android 包使用固定发布签名，以后新版本可以直接覆盖安装并保留数据。0.4.0 及更早版本使用临时调试签名，升级到 0.5.0 时需要最后卸载一次。
>
> 从 0.6.0 起 Android 端接入 NSH 原生更新提示：启动时静默检查 GitHub Releases 的 `latest.json`，有新版本时弹出系统提示，点更新会打开 APK 下载；Web 版随部署自动更新。详见 [docs/release.md](docs/release.md)。

## 三分钟上手

1. 打开 App，点页头右上角的 **+**（宽屏在侧栏底部「添加代码」），把代码或一整段列表粘进去（一行一个，也支持 markdown、表格、带名称的列表），一次导入进股票池。
2. 在「自选」看均线状态，切到底部「季 K 买点」看季线偏离：同一批股票，低于季线 MA10 的排在「在季线下方」。
3. 点任意一行进入个股页：看均线状态、拖动 K 线读数；「设置」里可以增删均线，「怎么算的」里可以关掉「回到 MA 上方作废」。
4. 点页头「编辑」可以勾选删除池子里的股票；列表下拉刷新或点刷新按钮重新拉取行情，断网或接口失败时保留上次缓存并标出失败状态。

完整说明见 [docs/usage.md](docs/usage.md)。

## 文档

文档按「先能用，再理解，再开发」组织；不确定从哪看，从 [docs/README.md](docs/README.md) 开始。

| 想了解 | 文档 |
| --- | --- |
| 下载、安装、从源码跑起来 | [docs/getting-started.md](docs/getting-started.md) |
| 一个股票池两个视图、批量导入、池子管理、个股页、图表、均线设置 | [docs/usage.md](docs/usage.md) |
| 背离状态机、季 MA10、距离与排序规则 | [docs/rules.md](docs/rules.md) |
| 行情来源、刷新策略、缓存与本地存储 | [docs/data.md](docs/data.md) |
| DDD + Clean Architecture 分层与依赖规则 | [docs/architecture.md](docs/architecture.md) |
| 开发、测试、组件与主题、工具、图标生成 | [docs/development.md](docs/development.md) |
| 版本号、tag、发布流程、Android 签名与更新兼容 | [docs/release.md](docs/release.md) |
| 视觉语言、移动端交互、图标设计 | [docs/design.md](docs/design.md) |

## 数据与声明

- 行情来自腾讯 / 东方财富公开接口，有延迟，**仅作研究，不构成投资建议**。
- 股票池和设置只存在本机（NSH Storage / 浏览器 localStorage），没有账号和后端。
- 应用图标以 `assets/icon.svg` 为源稿，`icon.png` 由 `tools/make_icon.py` 生成。

## License

MIT，见 [LICENSE](LICENSE)；第三方声明见 [NOTICE](NOTICE)。
