# 架构：DDD + Clean Architecture

这个项目按 DDD（领域驱动设计）划业务边界，按 Clean Architecture（整洁架构）约束依赖方向：
**依赖只许从外往里指，领域层和应用层不知道界面、存储和行情 SDK 的存在。**

为什么这么分：规则和用例不依赖界面、网络和存储，所以能在普通 TypeScript 测试里直接跑，换 UI 框架或行情源不动业务代码。

## 各层放什么

- `src/domain/`：规则与值对象，纯 TypeScript，零框架依赖。
- `src/application/`：用例编排、端口接口、摘要装配。
- `src/infrastructure/`：`stock-sdk` 与 NSH Storage 的适配器，端口只在 `src/application/ports/` 定义。
- `src/presentation/`：信号 store、视图模型、壳层、页面和组件。
- `App.tsx` 与 `src/app/container.ts`：组合根，唯一知道具体实现（NSH、stock-sdk、Storage）的地方。

每层允许引用哪层、`domain` 和 `application` 不许引用哪些框架包，都以 `tools/check-layers.mjs` 为准（`npm run check` 会跑它），本文不另列表。

## 约定

- `src/app/container.ts` 只做一件事：创建基础设施适配器，组装用例；`App.tsx` 在挂载前把用例门面注入表现层。
- `src/presentation/state/store.ts` 只 import 应用层的类型和领域纯函数，不 import 容器或基础设施；它负责信号、loading/error 标记，并把用例结果放回信号。
- 「屏幕该显示什么」的纯函数留在 `src/presentation/state/view-models.ts`，算展示层读模型，不混进应用用例。
- 同一只股票的日线和月线刷新在应用层按代码串行；股票池和设置的读改写各自串行。原因见 [data.md](data.md)。
- 测试与源码同目录（`*.test.ts`）。领域规则用纯函数单测；用例测试用内存假仓储和假行情网关，不启动界面也不碰真实网络与存储；展示读模型单独测缓存、实时、失败和设置变更下的显示结果。

## 新增一个功能时

1. 规则先放 `src/domain/` 并补领域测试；
2. 需要网络或存储时在 `src/application/ports/` 定义端口，在 `src/application/use-cases/` 编排用例；
3. 在 `src/infrastructure/` 实现端口，在 `src/app/container.ts` 接线；
4. 表现层 `store.ts` 调用用例，`selectors.ts` / `view-models.ts` 生成只读模型，页面只渲染和分发事件；
5. 跑 `nsh test .` 和 `npm run check`。
