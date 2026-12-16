# 架构：DDD + Clean Architecture

这个项目按 DDD（领域驱动设计）划分业务边界，按 Clean Architecture（整洁架构）约束依赖方向：
**依赖只许从外往里指，领域层和应用层不知道界面、存储和行情 SDK 的存在。**

```text
App.tsx / src/app/container.ts        组合根：唯一知道具体实现（NSH、stock-sdk、Storage）的地方
        │  构造用例并注入表现层状态（configureStore）
        ▼
src/presentation/                     表现层 / 界面适配器
  state/store.ts                        响应式信号 + 触发用例 + 同步结果
  state/selectors.ts                    从信号读状态
  state/view-models.ts                  ★ 缓存 + 实时数据 + 请求状态 → 屏幕只读模型（纯函数）
  screens/ shells/ ui/                  NSH 页面、壳层、组件
        │  只依赖 application 的用例接口 / domain 的类型与规则
        ▼
src/application/                      应用层（用例编排 + 端口）
  use-cases/workspace.ts                启动恢复：设置 + 两张清单 + 摘要缓存
  use-cases/symbols.ts                  拉日线/月线 → 摘要 → 落盘 → 同步名称；同代码串行
  use-cases/imports.ts                  批量导入：解析、并发、失败逐条、写清单
  use-cases/watchlists.ts               清单增删改、收藏切换（串行队列避免丢更新）
  use-cases/settings.ts                 均线、作废开关、首页标签页设置
  ports/                                驱动端口：MarketGateway / 三个 Repository 接口
  summarise.ts                          一次拉取 → 摘要（应用层读模型装配，纯函数）
  import.ts                             并发池、去重等纯辅助
  dto.ts                                用例进出数据与缓存摘要形状
        │  只依赖 domain
        ▼
src/domain/                           领域层（零框架依赖，纯 TypeScript）
  divergence.ts                         ★ 均线背离状态机（领域服务）
  quarterly.ts                          ★ 季 K 聚合与季 MA10 偏离
  distance.ts                           ★ 距离规则：还差多少触发、破多深、离均线多远
  ma-periods.ts                         均线周期值对象规则：2–500、最多 6 条、排序去重
  symbol-code.ts                        股票代码值对象与粘贴文本解析
  symbol-name.ts                        名称可信度规则：接口 > 收藏 > 缓存 > 季 K 清单 > 代码
  analysis-settings.ts                  分析设置值对象（均线 + 是否回到 MA 上方作废）
  watchlist.ts                          自选 / 季 K 清单领域模型：追加、移除、改名、在跟代码合集
  chart.ts / bar.ts / sma.ts            纯数据模型与计算

src/infrastructure/                   基础设施层（实现 application 的端口）
  stock-market-gateway.ts               MarketGateway ← stock-sdk（日线/月线/名称/资金流，重试）
  nsh-storage.ts                        三个 Repository ← NSH Storage（键名、版本、坏数据兜底）
```

## 依赖规则（`tools/check-layers.mjs` 强制）

| 层 | 允许依赖 |
| --- | --- |
| `domain` | 只允许 `domain` |
| `application` | 只允许 `domain`、`application` |
| `infrastructure` | 只允许 `domain`、`application`、`infrastructure` |
| `presentation` | 只允许 `domain`、`application`、`presentation`（以及根目录设计系统组件） |
| `app` / `App.tsx` | 组合根，负责把实现接到端口上并注入表现层 |

额外的硬约束：`domain` 和 `application` **不能 import `nsh`、`stock-sdk` 或 `@/` 设计系统**。
所以规则和用例可以在普通 TypeScript 里直接测试，换 UI 框架或行情源不动业务代码。

## 组合根与依赖注入

- `src/app/container.ts` 只做一件事：创建基础设施适配器，组装 `AppUseCases`。
- `App.tsx` 在挂载前调用 `configureStore(createAppContainer())`，把用例门面注入表现层。
- `src/presentation/state/store.ts` 只 import 应用层的**类型**和领域纯函数，不 import 容器或基础设施；
  它负责信号、loading/error 标记、把用例结果放回信号。
- `symbolView` / `dividendView` 等「屏幕该显示什么」的纯函数在 `presentation/state/view-models.ts`，
  属于展示层读模型适配器，不混进应用用例。

## 领域规则与用例如何协作

```text
用户点刷新 / 打开 App
  → store.ts（信号 + pending/failure）
  → application/use-cases/symbols.refreshSymbol(code, settings)
       ├─ MarketGateway.fetchDaily(code)             ← infrastructure/stock-sdk
       ├─ summarise(snapshot, settings, previous)    ← application 装配 + domain 规则
       ├─ SummaryRepository.write(summary)           ← infrastructure/nsh-storage
       └─ WatchlistUseCases.renameSymbol(code, name) ← 领域改名规则 + 仓储落盘
  → store.ts 把 SymbolUpdate 写进 signals
  → selectors.ts + view-models.ts 得到只读模型
  → screens/* 渲染
```

同一只股票的日线和月线刷新在应用层用 per-code 串行锁保护，避免两份摘要互相覆盖；
清单和设置的读改写也各自有串行队列，避免并发丢失更新。

## DDD 概念映射

- **值对象**：`SymbolCode`（`symbol-code.ts`）、`AnalysisSettings`（`analysis-settings.ts`）、均线周期规则（`ma-periods.ts`）、`QuarterBar`（`quarterly.ts`）。
- **领域模型**：`WatchlistEntry` / `Watchlists`（`watchlist.ts`）及清单纯操作；`Bar`（`bar.ts`）、`ChartModel`（`chart.ts`）。
- **领域服务**：`analyzeMa` / `analyzeAll` / `recentSignals`（背离状态机）、`toQuarterly` / `analyseQuarters`（季 K）、`fallToTrigger` / `breachDepth` / `nearestBelow`（距离）。
- **应用用例**：恢复工作区、刷新个股、刷新季线、导入自选、导入季 K、增删清单、切换收藏、更新设置。
- **端口 / 适配器**：`MarketGateway`、`SummaryRepository`、`WatchlistRepository`、`SettingsRepository` 定义在 `application/ports/`；`stock-sdk` 和 NSH Storage 只在 `infrastructure/` 实现。
- **读模型**：`SymbolSummary` 是落盘的行情摘要（应用层装配）；`SymbolState` / `DividendState` 是展示层视图模型。

## 测试

- **领域规则**：`src/domain/*.test.ts`，纯函数单测（背离状态机、季线、距离、周期、代码、清单、名字）。
- **应用用例**：`src/application/use-cases/use-cases.test.ts`，用内存假仓储 + 假行情网关测试 restore / 刷新 / 导入 / 收藏 / 设置 / 并发顺序，不启动界面也不碰真实网络与存储。
- **展示读模型**：`src/presentation/state/view-models.test.ts`，测缓存/实时/失败/设置变更下的显示结果。
- 每次跑 `npm run check` 会先过 `nsh check` 再过 `node tools/check-layers.mjs` 的分层守卫。

## 新增一个功能时

1. 规则先放 `src/domain/` 并补领域测试；
2. 需要网络/存储时在 `application/ports/` 定义端口，在 `application/use-cases/` 编排用例；
3. 在 `infrastructure/` 实现端口，在 `src/app/container.ts` 接线；
4. 表现层 `store.ts` 调用用例，`selectors.ts` / `view-models.ts` 生成只读模型，页面只渲染和分发事件；
5. 跑 `nsh test .` 和 `npm run check`。
