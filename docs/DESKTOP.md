# 一隅桌面版：构建与分发

一隅的桌面版由两层组成：

- 根目录：React + Vite 前端，构建到 `dist/`；
- `electron/`：Electron 主进程、preload 和 electron-builder 配置。

桌面安装包会包含 Electron 运行时和构建后的前端资源，拿到安装包的电脑不需要 Node.js，也不需要再执行 `npm install`。

## 产物

构建完成后在根目录的 `release/` 下：

| 文件 | 用途 |
|---|---|
| `yiyu-<version>-setup-x64.exe` | Windows 安装包，推荐分发 |
| `yiyu-<version>-portable-x64.exe` | 便携版，单个 exe |
| `win-unpacked/` | 解压后的应用目录，用于本机快速验证 |

安装包默认按当前用户安装，不要求管理员权限，可以选择安装目录，并创建桌面 / 开始菜单快捷方式。

## 环境要求

- Windows 10 / 11 x64；
- Node.js 20 或更高版本；
- npm；
- 首次构建需要联网下载 Electron、NSIS 等构建依赖；
- 当前配置只生成 Windows x64 产物。macOS / Linux 需要在对应系统上单独构建。

## 首次准备

在项目根目录执行：

```bash
npm install
npm run desktop:install
```

`desktop:install` 会安装 `electron/` 下的开发依赖：

- `electron`
- `electron-builder`

## 本机运行

```bash
npm run desktop:dev
```

等价于：

1. `npm run build` 构建前端；
2. 启动 Electron 窗口。

只想启动已经构建过前端的应用：

```bash
npm run desktop
```

## 构建分发版本

```bash
npm run desktop:dist
```

会生成：

- NSIS 安装包；
- 便携版 exe；
- `win-unpacked/` 目录。

只构建便携版：

```bash
npm run desktop:portable
```

只构建未压缩目录（推荐先跑这个做验证）：

```bash
npm run desktop:pack
```

`npm run desktop:build` 是 `desktop:dist` 的别名。

## 构建后验证

1. 打开 `release/win-unpacked/`；
2. 运行目录里的主 exe（通常为 `一隅.exe`）；
3. 确认：
   - 应用能正常打开，不出现空白页；
   - 应用库能启动本地 `.exe` / `.lnk`；
   - 应用图标提取、网站 favicon 获取正常；
   - 关闭再打开后数据还在；
   - 在设置页导出 / 导入备份正常。

确认无误后再把安装包或便携版发给别人。

## 分发方式

### 推荐：安装包

发送 `release/yiyu-<version>-setup-x64.exe`。

用户可以：

- 双击安装；
- 选择安装目录；
- 从桌面或开始菜单启动；
- 在「应用和功能」里卸载。

卸载默认**不会删除**本地数据，避免误删待办、课表和备份。

### 便携版

发送 `release/yiyu-<version>-portable-x64.exe`，双击即可运行。

便携版数据保存在 exe 同目录的 `yiyu-data/` 文件夹中。移动 exe 时请把 `yiyu-data/` 一起移动；如果放在只读目录，应用可能无法保存数据。

## 数据位置

安装版：

```text
%APPDATA%\yiyu-workbench
```

便携版：

```text
<便携版 exe 所在目录>\yiyu-data
```

数据主要是 Chromium 的 `localStorage`。建议在设置页定期导出 JSON 备份；换电脑时用备份导入。

便携版、安装版和 PWA 的数据彼此独立，不会自动迁移；在它们之间切换时请使用设置页的备份导出 / 导入。

## Windows SmartScreen 与代码签名

当前配置没有代码签名证书，因此 Windows 可能显示：

> Windows 已保护你的电脑

这是未签名应用的常见提示。可以点「更多信息」→「仍要运行」。

如果要对其他用户正式分发，建议购买 Windows 代码签名证书，然后在构建环境中配置 electron-builder 的签名变量，例如：

```powershell
$env:CSC_LINK = 'C:\path\to\certificate.pfx'
$env:CSC_KEY_PASSWORD = 'your-password'
npm run desktop:dist
```

签名后 SmartScreen 提示会减少，但证书需要自行申请和保管。

## 版本与更新

发布新版本时：

1. 修改 `electron/package.json` 的 `version`；
2. 同步修改根目录 `package.json` 的 `version`（可选，便于记录）；
3. 重新执行 `npm run desktop:dist`；
4. 把新安装包发给用户。

安装版覆盖安装会保留 `%APPDATA%\yiyu-workbench` 中的数据。当前没有内置自动更新，需要手动分发新安装包。

## 配置位置

打包配置在 [electron/package.json](../electron/package.json) 的 `build` 字段：

- `appId`: `com.yiyu.workbench`
- `productName`: `一隅`
- Windows target: `nsis` + `portable`
- 图标：`build/icon.ico`
- 前端资源：`dist/` 通过 `extraResources` 复制到 `resources/dist`
- 输出目录：`release/`

主进程在打包后会从 `process.resourcesPath/dist/index.html` 加载前端。

## 常见问题

### 打开后是空白页

先确认根目录执行过：

```bash
npm run build
```

然后重新打包。`win-unpacked` 中必须有 `resources/dist/index.html`。

### 构建时报下载失败

electron-builder 首次构建需要下载 Electron 和 NSIS。检查网络、代理或 npm 镜像，然后重试。

如果 Electron 或 builder 的二进制下载慢，可以在 PowerShell 里临时使用镜像：

```powershell
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
npm run desktop:dist
```

### 安装后打不开

- 确认是 x64 版本；
- 查看 Windows 事件查看器；
- 先用 `win-unpacked` 版本运行，观察是否有错误弹窗；
- 如果是 SmartScreen 拦截，点「更多信息」→「仍要运行」。

### 想让别人免安装

直接分发便携版 exe，并提醒对方不要单独移动 exe，或把 `yiyu-data/` 一起移动。
