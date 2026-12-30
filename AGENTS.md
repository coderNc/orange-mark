# OrangeMark 工程协作

- 请先阅读 docs/README.md 和 TODO.md，区分当前功能和规划。用户最新明确指示优先。
- 前端用 Vue 3 组合式 API、TypeScript strict、pnpm，按功能组织。保留脚手架的锁文件，新增依赖时说明具体用途。
- 文档以原始 Markdown 为主。不要为了切换视图重写整篇文本。不要让 Vue 深度代理 EditorState。
- 新增通用操作接入 CommandRegistry，说明键盘入口。颜色遵循 src/styles/main.css 变量，验证浅色、深色和小窗口。
- Rust 权限保持最小化。默认不联网读取文档资源，不将内容或凭据记录到日志。新增上传或覆盖操作必须明确用户意图和失败恢复路径。
- 修改后运行相关检查，参见 docs/development/testing.md。更新涉及的文档，明确没有验证的行为。不要提交缓存、机器路径、凭据、构建目录或用户笔记。
