# 架构

OrangeMark 是本地优先的桌面应用。Vue 处理高频输入和布局，Tauri 提供窗口和系统服务。Windows 支持将文档移到独立窗口。前端由 pnpm 管理，Vite 8 使用 Rolldown 与 Oxc 构建，Rust 使用一个 crate。

工作区通过命令注册表调起操作。Pinia 维护标签顺序、视图状态、设置和会话元数据。DocumentManager 独立持有每份 CodeMirror 状态。编辑只更新当前文档，预览从同一份源文派生。文件列表在会话中持有已关闭的文档。

0.2 通过受限的 Rust 文件服务读写 Windows 用户选定的文档。浏览器保留副本导入与下载。索引、历史、同步均不得成为读取原始笔记的前置依赖。

## 功能边界

- src/features 含 editor、tabs、settings、ai、workspace，公共控件在 src/components。布局编排在 App.vue。workspace 内的 library.ts 负责工作区生命周期、目录操作、搜索、轮询与会话恢复。
- src/services/commands.ts 统一管理命令 ID、键位和执行函数。设置作为特殊标签，无需 Router。
- src-tauri/src/files.rs 管理文档句柄和保存事务，files/picker.rs 处理系统对话框，files/images.rs 处理本地附件。
- files/workspace.rs 管理目录授权及文件操作，workspace/search.rs 负责内存搜索索引，files/storage.rs 管理 SQLite 版本迁移、会话、最近文件及版本历史。
