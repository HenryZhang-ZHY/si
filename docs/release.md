# 发布流程与 Android 签名

发版分三件事：版本号、GitHub Actions 发布产物、Android 签名与更新兼容。

## 版本号规则

- 版本号在 `nsh.json` 的 `version` 和 `package.json` 的 `version`（及 `package-lock.json`）保持一致。
- 每次发版必须递增 `nsh.json` 的 `build`（Android `versionCode`）；否则覆盖安装会失败。
- 语义化版本：修 bug 用 patch，功能和体验更新用 minor，大改版用 major。

当前发布节奏：每个 tag 在 GitHub Releases 产出一个 `si-<version>-arm64.apk`，同时 `main` 的改动由 Pages workflow 发布 Web 版。

## 发版步骤

```bash
# 1. 确认主分支干净且检查通过
git status
npm run check && nsh test .

# 2. 升版本号（示例：0.6.0 / build 9）
npm version 0.6.0 --no-git-tag-version
# 修改 nsh.json："version": "0.6.0", "build": 9
# 检查 README / docs 中硬编码的版本号（如果有）

# 3. 提交并打 tag（tag 正文会作为 Release 说明和 latest.json 的 notes）
git add -A
git commit -m "chore: 0.6.0"
git tag -a v0.6.0 -m "si 0.6.0" -m "$(cat release-notes.md)"
git push origin main
git push origin v0.6.0
```

推送 `main` 触发 [pages.yml](../.github/workflows/pages.yml)（构建 Web 并发布到 GitHub Pages）；推送 `v*` 触发 [release.yml](../.github/workflows/release.yml)（构建 Android APK、生成 `latest.json`、发布 GitHub Release，并同时更新 Release 说明）。

发布后检查：

```bash
gh run list -L 5
gh release view v0.6.0 --json assets,url
# assets 里应包含 si-<version>-arm64.apk 和 latest.json
# release.yml 的 Package 步骤会运行 apksigner verify --print-certs 打印签名证书
gh run view <release-run-id> --log | grep -A3 "SHA-256"
```

Release 说明直接来自 tag 的正文（`git tag -a ... -m "标题" -m "正文"`），workflow 会同时写入 GitHub Release 和 `latest.json` 的 `notes`。**正文必须简短**（会显示在手机应用内更新弹窗里，完整规则见 [AGENTS.md](../AGENTS.md)：最多 3 条短句，每条不超过 24 字，总长不超过 80 字，不写标题、表格或安装说明）。需要纠正时可以再手动更新（同时更新 `latest.json` 资产里的 `notes`）：

```bash
gh release edit v0.6.0 --title "v0.6.0" --notes-file release-notes.md
```

### 应用内更新（NSH 原生 updater）

项目使用 NSH 自带的更新能力，不自建更新 UI 或下载器：

- `nsh.json` 配置：
  ```json
  "updater": {
    "github": "HenryZhang-ZHY/si"
  }
  ```
  App 启动时读取 `https://github.com/HenryZhang-ZHY/si/releases/latest/download/latest.json`。
- `App.tsx` 在 Android 上调用 `promptForUpdate({ quiet: true, locale: "zh-CN" })`：
  - 无更新 / 检查失败 / 用户跳过该版本时静默，不打扰；
  - 有新版本时显示 NSH 原生提示（版本、更新说明、跳过此版本 / 稍后提醒 / 安装更新）；
  - Android 上 `canInstall` 为 false，点「安装更新」会打开 manifest 中 `platforms.android.url` 指向的 APK 链接；下载后由系统安装器覆盖安装；
  - Web 和开发运行自动跳过（Web 由 Pages 部署直接更新）。
- Release workflow 在 `v*` tag 上：
  1. 把 tag 正文（`%(contents:body)`）写到 `release-notes.md`；
  2. 运行 `nsh update-manifest --entry . --link android=<APK URL> --base-url <Release URL> --notes release-notes.md -o out` 生成 `latest.json`；
  3. 把 `si-<version>-arm64.apk`、`latest.json` 一起上传到 GitHub Release，把 `release-notes.md` 作为 Release 正文。
- 当前没有配置 `updater.publicKey`，走 GitHub Releases 的 HTTPS 资产信任（官方支持的无签名 manifest 模式）；如果以后要独立校验 manifest，可以用 `nsh keygen` 生成 update 密钥、把公钥写入 `nsh.json` 的 `updater.publicKey`，并在 workflow 里给 `update-manifest` 加 `--key`（密钥放 GitHub Actions Secret）。

升级兼容注意：

- `updater` 配置是在打包时写进 APK 的；**0.6.0 是第一个支持 App 内更新检查的版本**，0.5.0 用户需要手动装一次 0.6.0，之后才会收到应用内提示。
- 应用内更新仍遵守包名不变、`build` 递增、签名一致；每次发版都要递增 `nsh.json` 的 `build`。
- 当前未启用 NSH OTA（TSX 签名包）。OTA 能免重装更新 TSX，但需要 root / release / update 三套密钥、证书轮换，并在代码里显式调用 `checkForPackage` / `downloadPackage`，与本项目「只用原生整包更新提示」的目标不同；需要时再单独设计。

## Android 签名（固定发布密钥）

正式发布的 Android 包由 GitHub Actions 用同一把固定密钥签名；本地打包默认用机器上的 debug key。

### 为什么需要固定密钥

Android 覆盖安装要求三件事同时满足：

1. 包名一致（`dev.si.madivergence`）；
2. `versionCode` 不倒退（`nsh.json` 的 `build` 递增）；
3. **签名证书一致**。

早期版本让 `nsh package` 使用默认调试钥匙（`~/.android/debug.keystore`），而 GitHub Actions runner 每次都是新环境，会重新生成调试钥匙，所以每个 release 的签名都不同，只能卸载重装。现在 release workflow 使用固定发布密钥。

### 密钥存在哪里

`release.yml` 通过 GitHub Actions Secrets 读取三项配置（不写进仓库）：

| Secret / Variable | 内容 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | 发布 keystore（PKCS12）的 base64 文本 |
| `ANDROID_KEYSTORE_PASSWORD` | keystore / key 密码 |
| `ANDROID_KEY_ALIAS` | 密钥别名（`si`） |

可以这样写入/更新（不要在命令行历史或聊天里暴露密码）：

```bash
base64 -w0 release.p12 | gh secret set ANDROID_KEYSTORE_BASE64
printf '%s' "$KEYSTORE_PASSWORD" | gh secret set ANDROID_KEYSTORE_PASSWORD
printf '%s' "si" | gh secret set ANDROID_KEY_ALIAS
```

当前发布证书 SHA-256 指纹：

```text
A9:49:72:8A:30:84:BE:F9:39:80:13:06:02:E8:5E:C6:23:20:9D:AC:92:C7:43:B8:1B:4E:6D:7A:B3:B6:84:50
```

> 密钥和密码目前只保存在 GitHub Actions Secrets 中。**不要丢失、不要随意轮换**：一旦换钥匙，用户又得卸载重装一次；如果丢失则无法再给已安装用户提供覆盖更新（只能换新包名或让用户卸载重装）。

workflow 里对应命令：

```bash
nsh package . --target android --abi arm64-v8a \
  --keystore "$RUNNER_TEMP/release.keystore" \
  --key-alias "$ANDROID_KEY_ALIAS" \
  -o out
```

密码通过环境变量 `NSH_KEYSTORE_PASSWORD` 传入；随后运行 `apksigner verify --print-certs out/si.apk` 检查签名产物并输出证书指纹，任务结束删除临时 keystore 文件。

### 首次迁移说明

- **0.4.0 及更早版本**：使用临时调试钥匙，无法再用同钥匙签名。
- **0.5.0 起**：固定发布密钥。由于签名变化，从旧版升级到 0.5.0 时需要**最后卸载一次**旧版再装。
- **0.5.0 之后**：只要保持相同 `id`、递增 `build`、使用同一把密钥，就能像普通应用一样直接覆盖更新，数据保留（`adb install -r` 或手机点开新 APK 更新）。

### 首次生成密钥（仅供记录）

当前密钥已经生成并写入 Secrets；如果以后需要为全新的应用重建，可参考：

```bash
keytool -genkeypair -keystore release.p12 -storetype PKCS12 \
  -alias si -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass "$KEYSTORE_PASSWORD" -keypass "$KEYSTORE_PASSWORD" \
  -dname "CN=Henry Zhang, OU=si, O=si, L=Shanghai, ST=Shanghai, C=CN"
```

确认 alias 与证书：

```bash
keytool -list -v -keystore release.p12 -alias si -storepass "$KEYSTORE_PASSWORD"
```

## Web 发布

- `pages.yml` 在 push 到 `main`（路径命中 App、src、components、lib、themes、theme.json、nsh.json、package 文件或 workflow 自身）时运行，也可以手动 `workflow_dispatch`。
- 构建命令：`nsh package . --target web -o site`，发布到 GitHub Pages：https://henryzhang-zhy.github.io/si/
- 本地验证 Web 包：

```bash
npm run package:web          # 输出 .nsh/out/si
node tools/serve.mjs .nsh/out/si 8899
```

生产 CSP 需要：`script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:`（nsh 0.10.1 打包时的提示）。

## 常见问题

- **workflow 报缺少 keystore secret**：检查仓库 Settings → Secrets and variables → Actions 是否配置了三个密钥；fork 的 PR 无法读取仓库 Secrets，这是预期行为。
- **release job 打不开 APK / 签名验证失败**：先用 `keytool -list` 验证本地密钥与 alias、密码是否匹配；确认 `ANDROID_KEY_ALIAS` 是 `si`。
- **覆盖安装提示签名不一致**：确认旧安装是哪个版本签的：≤0.4.0 需要卸载一次；≥0.5.0 应使用同一把发布密钥，并确认 `build` 递增。
- **Android 包体积偏大**：当前使用 NSH 预制运行时（包含全部原生能力），约 22 MB；安装 NDK 后 `nsh package` 可按用到的能力裁剪。
