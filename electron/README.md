# 一隅 · Electron 桌面壳

网页版可以安装为 PWA，但浏览器不能启动本地 `.exe`。桌面壳负责：

1. 提供独立窗口；
2. 通过系统默认程序打开网址；
3. 启动本地应用 / 选择本地 `.exe` / `.lnk`；
4. 提取本地应用的系统图标，并抓取网站 favicon；
5. 启动局域网文件接收服务，生成带访问密钥的临时链接和二维码；
6. 打包成可分发的 Windows 安装包和便携版。

## 开发运行

在项目根目录：

```bash
npm install
npm run desktop:install
npm run desktop:dev
```

`desktop:dev` 会先构建前端，再启动 Electron。之后如果 `dist/` 没有变化，可以直接：

```bash
npm run desktop
```

## 构建安装包

```bash
npm run desktop:pack      # 只生成未压缩目录，用于验证
npm run desktop:dist      # 生成安装包 + 便携版
npm run desktop:portable  # 只生成便携版
```

产物在根目录 `release/`：

- `yiyu-<version>-setup-x64.exe`：NSIS 安装包；
- `yiyu-<version>-portable-x64.exe`：便携版；
- `win-unpacked/`：未压缩应用目录。

打包前会自动执行 `npm run build`。完整的分发说明见 [../docs/DESKTOP.md](../docs/DESKTOP.md)。

## 打包配置

配置在 [package.json](package.json) 的 `build` 字段：

- `extraResources` 把根目录 `dist/` 复制到安装包的 `resources/dist/`；
- 主进程打包后从 `process.resourcesPath/dist/index.html` 加载；
- 应用图标是根目录 `build/icon.ico`；
- Windows 同时生成 `nsis` 和 `portable` 两种 target；
- 安装包按当前用户安装，不要求管理员权限；
- 卸载默认保留 `%APPDATA%\yiyu-workbench` 中的数据。

## 数据位置

- 安装版：`%APPDATA%\yiyu-workbench`
- 便携版：便携版 exe 同目录的 `yiyu-data\`

迁移或重装前，建议在设置页导出 JSON 备份。

## 安全约定

- `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`；
- preload 只暴露打开链接/路径、应用选择、图标、缩放、局域网传输，以及 B 站登录/读取稍后再看的方法；
- B 站登录使用独立的持久会话分区，Cookie 只保留在主进程和本机会话中，不传给渲染页面；手动 Cookie 只在单次请求中使用；
- 外部链接只允许 `http:` / `https:` / `mailto:`；
- 本地路径必须是绝对路径，并在主进程检查存在性；
- `fetchIcon` 只抓取 http(s) 页面和图标，带超时与体积上限；
- `getFileIcon` 只读取绝对路径且存在的文件；对 `.lnk` 会先解析快捷方式目标、自定义图标，再回退到快捷方式本身；
- `setZoom` 只接受有限数值，并在主进程限制在 90%–150%；
- 局域网传输只绑定随机端口，链接包含随机访问密钥；文件名做路径穿越清理，单文件限制 5GB，写入用户选择的目录；
- B 站稍后再看只在桌面端由主进程请求 bilibili.com 接口，Cookie 只在单次请求中使用，不写入本地存储；
- 页面内的 `window.open` 被拦截后交给系统浏览器；
- 单实例锁，重复启动会聚焦现有窗口。

## 代码签名

当前没有配置证书，Windows 可能显示 SmartScreen 提示。正式分发时配置 electron-builder 的 `CSC_LINK` / `CSC_KEY_PASSWORD`，或直接在 `win` 配置里指定证书。不要把证书提交到仓库。

## 跨平台

当前只配置 Windows x64。若要做 macOS / Linux：

- 在对应系统上构建；
- 在 `build` 中增加 `mac` / `linux` target 和对应图标；
- macOS 还需要 `.icns` 和签名 / 公证。
