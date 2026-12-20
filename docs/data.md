# 数据与存储

## 行情来源

适配器在 `src/infrastructure/stock-market-gateway.ts`，通过 `stock-sdk` 取公开接口：

| 数据 | 接口 | 说明 |
| --- | --- | --- |
| 日线 | `sdk.kline.cn(code, { period: "daily", adjust: "qfq" })` | 前复权，失败重试一次 |
| 月线 | `sdk.kline.cn(code, { period: "monthly", adjust: "qfq" })` | 用于聚合季 K，失败重试一次 |
| 名称 / 主力净流入 | `sdk.quotes.fundFlow([code])` | 名称从东财 UTF-8 JSON 资金流接口取 |

价格一律使用**最后一根日线的收盘**，这样界面上显示的数字和算信号用的数字相同，不会出现一个实时价、一个收盘价。

### 两个坑

1. **`sdk.quotes.cn()` 在 NSH 里不可用**：腾讯行情返回 GBK，而 NSH 的 `TextDecoder` 只支持 UTF-8，会抛 `The encoding "gbk" is not supported`。因此名称改从东财资金流接口拿，绝不拿代码冒充名字；拿不到时按可信度回源。
2. **前复权会让十几年前的价格变成负数**（例如 601288 分红多）。算 MA 没问题（同一尺度），看到负价格不用惊讶；想贴原始价可以把 `adjust` 改成 `""` 或 `"hfq"`。

另外，时间轴使用 `Intl`；NSH 只带设备时区 + `nsh.json` 的 `timeZones`，所以配置了 `["Asia/Shanghai"]`，否则 Android 上 stock-sdk 会报时区错误。

数据来自公开接口，有延迟，不适合高频交易；仅作研究，不构成投资建议。

## 什么时候刷新

只有一份**股票池**（`ma.pool.v1`）。自选屏和季 K 买点屏都读它，各自只看自己的规则。**是否收藏（在池子里）不影响该不该刷新**：

- **启动（hydrate）**：先读本地设置、股票池和摘要缓存铺屏；随后对池子里每只票拉日线，也拉月线。
- **打开个股页**：若本次运行还没拉过且没在请求中，自动补拉日线。
- **导入**：只有一个入口，一次导入进池子；每只先拉日线再拉月线，全部跑完才写一次池子；没取到日线的返回原因且不阻塞其他只。
- **手动刷新 / 下拉刷新**：自选屏重拉池子的日线；季 K 屏重拉池子的月线和日线；个股页重拉该股票日线。
- 行情返回的中文名会同步更新回池子并落盘。

### 并发与防覆盖

- 单次批量导入并发 3 只，避免打满接口。
- **同一只股票**的日线和月线请求在应用层按代码串行（`src/application/use-cases/symbols.ts`）：月线只替换季线和价格，日线替换整份均线和 K 线；如果同时跑，后回来的那份可能拿着旧摘要把新数据盖掉。
- 股票池和设置的读改写也各有串行队列（`pool.ts` / `settings.ts`），避免并发丢更新。

## 本地存储

没有后端和账号。清单、设置和行情缓存全部存在 **NSH Storage**（`nsh/storage`）里，值只能是字符串，单应用上限 5 MB：

| 平台 | 存储位置 |
| --- | --- |
| Android | 应用私有目录（`filesDir`）下的 `storage.json` |
| Web | 浏览器 `localStorage`（按 app id 加前缀 `nsh:dev.si.madivergence:`） |

Android 端是引擎的 FileStorage：所有键值存成一个 JSON 对象，改动后整份重写（临时文件 + 原子替换），写崩了只留旧版或新版。Web 前缀隔离同源下的多个应用。

### 键名

| 键 | 内容 |
| --- | --- |
| `ma.pool.v1` | 股票池 `[{ code, name }]`，有序，顺序就是导入顺序 |
| `ma.favorites.v1` | 0.7.0 的自选列表；升级时并入池子后删除 |
| `ma.dividend.v1` | 0.7.0 的季 K 买点清单；升级时并入池子后删除 |
| `ma.periods.v1` | 均线天数数组 `[10, 20, 50, 200]` |
| `ma.cancelReclaim.v1` | 「回到 MA 上方作废」开关（`"0"` / `"1"`） |
| `ma.homeTab.v1` | 上次停在 `watch` 还是 `dividend` |
| `ma.cache.v2.<code>` | 一只股票的行情摘要（带版本号 `version: 2`） |

### 从 0.7.0 迁移

读到 `ma.pool.v1` 就用它；没有就合并两张旧清单（自选在前，按代码去重，保留名字），写进池子，再删两个旧键。写池子失败时旧键保留，下次打开再迁。

### 摘要缓存

`src/application/summarise.ts` 把一次拉取压成摘要，`src/infrastructure/nsh-storage.ts` 按代码落盘：

```text
{ code, name, price, changePercent, mainNet, mainNetRatio,
  firstDate, lastDate, loadedAt, fetchedAt, periods,
  ma: [{ ma, phase, maValue, close, distancePercent, keyLevel,
         armedDate, lastSignalDate, lastBreachPercent, signalCount }],
  quarter: { ma, deviation, lastQuarter },
  signals: [...最近 24 条], signalTotal,
  bars: [...最后 320 根日线] }
```

行为约定：

- 打开 App 先用缓存铺满屏幕（名字、价格、涨跌幅、均线状态、季线），再用网络结果覆盖；
- 网络挂了**不清屏**：继续显示缓存，时间戳停在上次成功那一刻，并标记失败；
- 报价没回来时不拿 `null` 覆盖缓存里的涨跌幅和资金流，涨跌幅可从最后两根日线推算；
- 名字永远不退回代码（按 接口 > 池子 > 缓存 > 代码 取）；
- 一只摘要约 15 KB，十几只不到 200 KB，远低于 5 MB。

坏数据兜底在适配器里：版本不符、代码对不上、字段缺失的摘要会被丢弃；池子记录缺少 code 或重复的条目也会被过滤。

## 本地 mock 数据

`tools/mock-api.mjs` 提供确定性行情响应，支持 stock-sdk 当前使用的东财 K 线接口，用于本地截图和 UI 调试；用法见 [development.md](development.md)。
