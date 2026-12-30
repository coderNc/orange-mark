# 开发约定

- Vue 单文件组件使用 script setup 和 TypeScript strict。组件通过 props、事件和受控 model 交互。Pinia 管元数据，CodeMirror 管原文和历史。
- 共享操作注册稳定命令 ID。挂载的监听器、定时器与编辑器视图在失活时回收。跨文件异步回调按文档 ID 归属。
- 界面采用语义颜色变量。图标按钮需要明确名称。布局调整支持键盘与窄窗口。图片和原文默认不向外部服务传输。
- Rust 新服务先定义清晰的类型与错误边界，再开发命令适配层。持久化命令写入前检查授权路径和文件版本。不得直接覆盖未确认的外部修改。
- 使用 Oxfmt、Oxlint、ESLint Vue 规则、vue-tsc、rustfmt 与 Clippy。约定 Conventional Commits。CI 及发布工作流见[发布流程](release.md)。
- 文档中区分目标和已实现行为，保留设计原型用于回归。
