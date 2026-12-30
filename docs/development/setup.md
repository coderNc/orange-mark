# 开发环境

仓库使用 Node.js 24、pnpm 11.25.0、Rust stable、Tauri 2 和 Vite 8。项目采用单个前端包和一个 Rust crate。首次安装需要访问 npm、crates.io 及对应平台的构建工具下载站。

## 平台准备

- Windows x64 安装 Visual Studio Build Tools 的 C++ 桌面工作负载、Windows SDK、MSVC Rust 工具链和 WebView2 Runtime。使用 PowerShell 时若脚本策略阻止 pnpm，可调用 `pnpm.cmd`。
- macOS 安装 Xcode Command Line Tools。打通用包前运行 `rustup target add aarch64-apple-darwin x86_64-apple-darwin`。
- Ubuntu 24.04 需要 WebKitGTK、GTK 相关开发包和 C/C++ 构建工具。其他发行版请参考 [Tauri 平台依赖](https://v2.tauri.app/start/prerequisites/)。

```sh
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libssl-dev libxdo-dev build-essential file wget curl libfuse2t64
```

## 启动项目

```sh
npm install --global pnpm@11.25.0
rustup component add rustfmt clippy
pnpm install --frozen-lockfile
pnpm desktop
```

在项目根目录运行。Tauri 会通过 `beforeDevCommand` 启动 Vite，请确保 1420 端口空闲。仅调试浏览器时执行 `pnpm dev`。仓库使用项目级 `.pnpm-store`，SQLite 由 rusqlite 的 bundled 特性编译，无需单独部署。

## 构建

| 命令 | 输出 |
| --- | --- |
| `pnpm build` | 类型检查和前端生产目录 dist |
| `pnpm desktop:build` | 当前系统的独立程序，不生成安装包 |
| `pnpm tauri build --bundles nsis -- --locked` | Windows 当前用户安装包，注册 Markdown 打开方式 |
| `pnpm tauri build --target universal-apple-darwin --bundles dmg -- --locked` | macOS 通用 DMG |
| `pnpm tauri build --bundles deb,appimage -- --locked` | Linux DEB 与 AppImage |

未指定目标时输出通常在 `src-tauri/target/release/bundle`，显式目标会在 target 下多一层目标目录。GitHub 发布使用显式目标，详见[发布流程](release.md)。macOS 和 Linux 的文件操作与 AI 限制见[功能状态](../product/features.md)。

`scripts/build-local.ps1` 和 `scripts/bundle-windows.ps1` 是已有 Windows GNU 隔离工具链的辅助脚本，依赖本机忽略目录。全新克隆按上方通用命令运行。Windows 默认关联保持不变，新进程可接收最多 32 个 .md 或 .markdown 绝对路径。
