# 安装与运行

三个入口：Android 安装包、Web 版、从源码运行。装好后第一次怎么用见文末。

## 直接装 Android 版

1. 打开 [Releases](https://github.com/HenryZhang-ZHY/si/releases/latest)，下载最新的 `si-<version>-arm64.apk`。
2. 手机打开 APK 安装；第一次需要允许「安装未知应用」。
3. 或者用 adb：

```bash
adb install -r si-<version>-arm64.apk
```

- 只发 **arm64-v8a**，要求 Android 8（API 26）及以上。
- 包名固定为 `dev.si.madivergence`。
- 从 **0.5.0** 起所有 Android 包使用同一把发布签名密钥：
  - 0.5.0 及之后的版本可以直接覆盖安装，数据保留；
  - 从 0.4.0 或更早版本升级到 0.5.0 需要**最后卸载一次**旧版（旧版是临时调试签名，无法覆盖）。之后不再需要。
- 签名密钥与安全说明见 [release.md](release.md)。
- 从 **0.6.0** 起内置 NSH 原生更新提示：Android App 启动时静默检查 GitHub Releases 的 `latest.json`，发现新版本会弹出系统提示；点更新会打开 APK 下载链接，下载后覆盖安装即可（签名不变，数据保留）。Android 侧载应用不能静默自安装，仍需用户确认安装。0.5.0 用户需要手动安装一次 0.6.0，之后才能在 App 内看到更新提示。

## 直接开 Web 版

https://henryzhang-zhy.github.io/si/

支持 Safari 16.4+ / Chrome 97+ / Firefox 108+。Web 版没有后端，行情通过浏览器侧的 JSONP 请求；数据存在浏览器 `localStorage`，键名带有应用 id 前缀。

## 从源码运行

需要：

- [NSH](https://nsh.dev/docs/installation) **0.10.x**（`nsh.json` 要求 `>=0.10, <0.11`）
- Node.js（安装 `stock-sdk` 依赖）

```bash
git clone https://github.com/HenryZhang-ZHY/si.git
cd si
npm install

nsh run .                  # 本机窗口，开发热更新
nsh run . --target web     # 浏览器调试
nsh run . --target android # 装到手机/模拟器调试（需要 Android SDK + JDK）
nsh test .                 # 单元测试
npm run check              # 类型检查 + 分层守卫
```

打包与发布命令见 [development.md](development.md) 和 [release.md](release.md)。

## 第一次打开

应用不预置任何股票，首次打开是空状态：

1. 点页头右上角 **+**（宽窗口在侧栏底部「添加代码」），粘贴代码或一整段列表，点「导入 N 只」；一次导入进股票池，自选屏和季 K 屏都会出现这批股票。
2. 在底部标签（宽窗口在左侧栏）切换「自选」和「季 K 买点」，两张屏各自看自己的规则。
3. 点任意股票进入详情页；数据加载完成后会自动缓存，下次打开先显示缓存再刷新。

更完整的功能说明在 [usage.md](usage.md)。
