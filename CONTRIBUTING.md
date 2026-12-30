# 参与 OrangeMark

请先阅读[当前能力](docs/product/features.md)、[待办事项](TODO.md)和[开发约定](docs/development/conventions.md)。大范围交互或存储格式变更建议先通过 Issue 讨论兼容性。

## 开发流程

1. 从 `main` 创建一条短期分支，按[环境搭建](docs/development/setup.md)安装锁定依赖。
2. 保持 Markdown 原文和撤销历史完整。文件操作使用受限的 Rust 文件服务。不要让预览自动向外部服务发送内容。
3. 补充与修改直接相关的单测或界面回归，更新使用指南。改动依赖时同步更新对应锁文件和第三方声明。
4. 在仓库根运行下列检查。桌面功能还需按[测试清单](docs/development/testing.md)验证。

```sh
pnpm release:check
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --locked -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --locked
```

## 提交与评审

提交信息使用 Conventional Commits，例如 `fix(tabs): 保留未保存正文`。每次 PR 说明目的、影响平台、复现方式、验证结果和尚未覆盖的行为。界面变更建议附浅色、深色和窄窗口截图。

提交前执行 `git diff --cached --check` 和 `git diff --cached --stat`。检查截图、日志和示例文档，移除真实个人路径、私有笔记和凭据。构建包走 [Release 工作流](docs/development/release.md)。安全问题请按[安全说明](SECURITY.md)私下报告。
