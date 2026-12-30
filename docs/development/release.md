# 三平台打包与 GitHub Release

[工作流入口](https://github.com/coderNc/orange-mark/actions) · [检查配置](../../.github/workflows/ci.yml) · [发布配置](../../.github/workflows/release.yml) · [产物脚本](../../scripts/release.mjs)

## 触发方式

| 操作 | 结果 |
| --- | --- |
| 提交到 main，或创建、更新 PR | CI 在 Windows 上检查版本、文件、类型、前端与 Rust 测试，执行生产构建和 Edge 回归 |
| Actions → Desktop release → Run workflow | 复用 CI 并构建三平台。测试包保留 14 天，可从本次运行的 Artifacts 下载。不会发布 Release |
| 推送匹配版本的 `vX.Y.Z` 标签 | 复用 CI，并行构建，收齐四个文件后生成 SHA256SUMS.txt，自动创建公开 GitHub Release |

首次提交前核对 `git remote -v`，应指向 `https://github.com/coderNc/orange-mark.git`。工作流进入默认分支后才能从页面手动运行。仓库需要启用 Actions，允许使用官方 Actions，并允许发布任务获得 `contents: write`。检查和构建任务仅申请读取权限。使用内置 `GITHUB_TOKEN`，不需要个人令牌、AI 密钥或图床密钥。建议为 `v*` 标签设置创建权限规则。

## 平台和产物

| Runner | 目标 | 附件 |
| --- | --- | --- |
| windows-2025 | x86_64-pc-windows-msvc | OrangeMark-X.Y.Z-windows-x64-setup.exe |
| macos-15 | universal-apple-darwin | OrangeMark-X.Y.Z-macos-universal.dmg |
| ubuntu-24.04 | x86_64-unknown-linux-gnu | OrangeMark-X.Y.Z-linux-amd64.deb 和 OrangeMark-X.Y.Z-linux-x86_64.AppImage |

Windows 使用 NSIS 当前用户安装，注册 Markdown 打开方式。macOS 合并 Intel 和 Apple Silicon 目标。Linux 同时构建 Debian 软件包和 AppImage。仅收集当前目标的指定扩展名，缺少文件、文件为空或发现多个同类文件时失败。

## 首次发布清单

1. 核对应用名称、标识和[第三方声明](../../THIRD-PARTY-NOTICES.txt)。现有声明取自 Windows 依赖快照，需复核各系统新增依赖及许可证。默认无开发者签名和公证。
2. 保持 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 的应用版本一致，在 [CHANGELOG](../../CHANGELOG.md) 添加对应标题。
3. 运行 `pnpm release:check` 和[测试清单](testing.md)。推送主分支后手动运行 Desktop release。逐平台安装并验证启动、中文输入、文件导入、保存或下载、退出、卸载。重点确认 macOS 和 Linux 的预览版限制。
4. 确认待发布提交已通过检查，再从同一提交创建标签。以下命令会实际触发公开发布，示例使用当前版本。

```sh
node scripts/release.mjs check v0.10.0
git tag -a v0.10.0 -m "OrangeMark 0.10.0"
git push origin v0.10.0
```

5. 在 [Releases](https://github.com/coderNc/orange-mark/releases) 检查四个附件及校验清单。在下载目录执行 `sha256sum -c SHA256SUMS.txt` 或 `shasum -a 256 -c SHA256SUMS.txt` 检查全部文件。Windows 可用 `Get-FileHash -Algorithm SHA256 文件名` 与清单对应行比较。Linux AppImage 下载后可能需赋予执行权限。

## 失败处理

- 先检查失败的 job。单个平台失败不会取消其他平台，也不会进入发布步骤。网络错误可在 GitHub 重跑失败任务。
- 版本不匹配时修正元数据并创建新的有效标签。不要移动已发布的标签。
- 发布失败时检查 Actions 权限、同名 Release 或残留草稿。工作流不覆盖已有发行版。若安装包内容需要更正，递增版本并重走验收。
- 本地复现可用 `pnpm tauri build --target x86_64-pc-windows-msvc --bundles nsis -- --locked`，其余平台按矩阵替换目标和格式。打包依赖平台原生工具链，详见 [Tauri 官方构建说明](https://v2.tauri.app/distribute/pipelines/github/)。
