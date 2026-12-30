# 验证清单

## 自动检查

GitHub Actions 和本地均使用 Playwright 驱动 Edge。如需复现 CI，在终端设置环境变量 `CI=1` 和 `OM_PREVIEW=1`，确保已安装 Edge 后再执行浏览器测试。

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

Playwright 当前使用本机 Edge，默认端口 1420。构建后再验证一次生产资源，防止仅在生产分包时出现模块初始化顺序问题。在 PowerShell 中运行以下命令，使用 1421 端口预览 dist。

```powershell
$env:OM_PREVIEW = '1'
try { pnpm test:e2e } finally { Remove-Item Env:OM_PREVIEW }
```

Vitest 验证文档隔离、标签生命周期、命令、保存队列、链接限制和滚动插值。Playwright 验证独立撤销、导入导出、外部图片阻断、主题、任务列表、命令面板、布局、长文锚点、模拟组合事件与同名草稿恢复。Rust 使用隔离临时目录验证文件读写、外部冲突、附件写入和路径边界。

## 桌面冒烟

从无开发服务的目录启动内嵌资源的 OrangeMark.exe，检查文档标题、三个示例标签和主窗口按钮。验证设置页只打开一份，切换深色后返回工作区。修改文档后关闭应弹出确认，取消后仍能编辑。核对系统窗口关闭、最小化、双击标题栏和多显示器缩放。

## 后续验收

真实中文输入法候选框、系统剪贴板、长文键入性能、非 UTF-8 编码、进程被强制终止、断电恢复、并发访问、AI 修改权限及跨平台安装尚需单独验证。

## 0.7.0 本机记录

- vue-tsc、Oxlint、ESLint、Clippy、Vite 和 Windows GNU release 构建通过。Vitest 21 项、Rust 13 项、Edge 生产环境 15 项通过。Vite 仍有大于 500 kB 的分包提示。
- 验证了加粗与斜体组合、撤销、选区计数、预览编辑单元格、原位右键添加列、暖色纸张开关、小窗口和字体持久化。修正了 CodeMirror 默认 Ctrl+I 拦截斜体的问题。
- Windows 最终便携版在独立数据目录中用含中文和空格的 .markdown 绝对路径启动，验证 Ctrl+I 和撤销。本机 SSE 模拟服务验证了跨标签全文引用、工作区片段引用、不发送未选中的其他行、独立会话、清除和重启恢复。两次退出码均为 0。
- 已生成 NSIS 安装包，核对脚本中安装和卸载钩子的调用。未实际安装、修改默认程序或在资源管理器双击验证。未接入真实外部模型。

## 0.6.0 本机记录

- vue-tsc、Oxlint、ESLint、Clippy、Vite、Windows GNU release 构建通过。Vitest 20 项、Rust 13 项、Edge 生产构建 12 项通过。Vite 对超过 500 kB 的分包给出体积提示。
- Edge 验证导出图片、公式、图表、高亮、远程资源占位和正文打印布局。通过 Playwright 生成 A4 PDF 校验文件头和体积，未操作 Windows 打印驱动。
- Windows 独立 WebView2 测试目录实测批量迁移两张图片、系统保存框导出 HTML 并检查两张内嵌图片、模拟拖入 PNG、自动保存和重启恢复。未使用资源管理器真实拖放。
- 本机模拟 SSE 服务验证收藏与切换模型、Markdown 回答和图片隔离、两处修改只接受第一处、单步撤销、文档变化保护、停止与历史重启恢复。未请求真实外部模型或图床。
- NSIS 当前用户版已生成，核对生成脚本中的安装语言、主程序、加载库与许可文件。尚未实际安装、卸载或签名。

## 0.5.0 本机记录

- Vue 类型检查、Oxlint、ESLint、Rust 格式、Clippy、Windows GNU release 通过。Vitest 18 项、Rust 13 项、Edge 生产环境 10 项通过。
- Windows 便携版在独立 WebView2 目录下连接回环模拟 SSE 服务，验证临时密钥保存与删除、无引用问答、仅发送选区、生成后接受与撤销、原文变化拒绝替换、取消时断开连接和多文档隔离。
- 清除落盘历史后新增一轮问答，重新启动只恢复新增的一轮。清空单篇对话后确认记录移除。两次退出码均为 0。
- 测试只使用随机测试密钥和临时文档。尚未验证外部服务的鉴权、代理、额度与实际生成质量。

## 0.4.0 本机记录

- 锁文件校验、vue-tsc、Oxlint、ESLint、Vite 和 Windows GNU release 构建通过。高亮语言包按需加载，构建有超过 500 kB 的分包提示。
- Vitest 15 项、生产构建下 Edge Playwright 10 项通过。新增公式、中文图表、明暗代码颜色、模拟剪贴板复制、表格写回和撤销、图床协议与错误返回测试。
- 独立 WebView2 目录下运行便携版。实测图片复制到共享目录并替换引用、公式显示、代码高亮和图表显示。保存、自动保存、冲突另存、图片插入与模拟粘贴、重启草稿恢复通过，两次进程退出码均为 0。
- 图床通过模拟 fetch 测试，未向真实服务发送图片。具体服务的跨域、鉴权与存储行为仍需联调。

## 0.3.0 本机记录

- Vue 类型检查、Oxlint、ESLint、Vite、rustfmt、Clippy 和 Windows GNU release 构建通过。Vitest 12 项、Rust 单元测试 10 项通过。Edge 开发与生产环境各通过 9 项 Playwright 测试。
- 在独立 WebView2 数据目录中启动便携版。通过系统文件夹对话框打开含中文文件名、多层子目录和相对路径图片的测试工作区，展开多级目录。用两个汉字查找多份文档并跳转。
- 编辑并保存文档，选取旧版恢复，保存后逐字核对磁盘原文。新建目录和文档，移动并重命名，移入工作区回收站，再恢复并核对内容。
- 从另一个进程更改文档，等待变化提示后对照并载入。重新启动后检查工作区、展开目录、活动标签、标签数量、编辑模式、版本历史与最近文件。关闭目录后已打开标签仍可访问。
- 使用同一便携版和全新 WebView2 配置重跑单文件流程。打开、保存、BOM 与 CRLF 保留、自动保存、冲突另存、图片插入和预览、模拟粘贴到共享目录、重启恢复草稿均通过，两次进程退出码均为 0。

## 0.2.0 本机记录

- vue-tsc、Oxlint、ESLint、Vite 生产构建、Rust 格式检查、Clippy 和 Windows GNU release 构建通过。
- Vitest 9 项、Rust 单元测试 5 项通过。Edge 开发服务和生产资源分别通过 9 项 Playwright 回归。
- Windows x64 便携程序用隔离 WebView2 配置和临时文档验证。Ctrl+O 打开中文文件名，Ctrl+S 保存并检查 BOM、CRLF 与正文。开启自动保存并核对文件内容，从外部修改文件后触发对照窗口，另存后分别核对原文件和新文件。
- 用 PNG 插入测试文档，核对相对路径及落盘字节，检查分栏和原位图片。切换共享目录后用模拟剪贴板事件粘贴图片并核对新链接。
- 取消关闭后继续编辑，保留草稿退出，第二次启动恢复未命名正文，放弃修改退出。两次进程退出码均为 0。

## 0.1.0 本机记录

- vue-tsc、Oxlint、ESLint 和 Vite 构建通过。Rust GNU 通过 rustfmt、Clippy 和 release 构建。
- Vitest 4 项通过。Edge 同一组 5 项回归用例分别在开发服务和生产资源上通过。
- Windows x64 便携目录的 OrangeMark.exe 从内嵌页面启动，实测三个文档标签、设置单例、深色切换、修改后取消退出、确认退出，进程退出码为 0。
- 生产分包曾因强制大小切分出现初始化错误。现已按依赖边界独立打包 Lezer，后续升级打包器时保留生产资源启动测试。

## 0.8.0 模型平台

24 项前端单测、15 项 Rust 测试、15 项 Edge 回归通过。隔离的 Windows 便携版使用回环模拟服务验证认证失败、两页目录去重、搜索选用、流式对话使用所选 ID、密钥删除、重启恢复、删除平台及浅色和深色窄窗口布局。未连接真实 DeepSeek 账号，未执行安装包。

## 0.9.0 连接与会话

28 项前端单测、15 项 Rust 测试、15 项 Edge 回归通过。Windows 便携版以本机模拟服务检查独立测试消息、取消、流式成功、保留原模型和会话改名后重启恢复。超时使用模拟计时器验证。未连接真实 DeepSeek 账号或运行安装包。

## 0.10.0 标签页

30 项前端单测、15 项 Rust 测试和 18 项 Edge 回归通过。覆盖批量关闭范围、固定保护、四向拆分双向编辑和撤销、深色窄窗口。Windows 便携版对临时文件验证 Ctrl+W、重载冲突确认、重启恢复固定、未保存正文和 AI 草稿移交后保存回原文件，最终构建连续两次通过。未执行安装包。

## 首次 GitHub 提交前验证

本地 Windows 使用 pnpm 冻结锁文件、前端检查、30 项 Vitest、18 项 Edge 生产回归和 15 项 Rust 测试。Rust 格式与 Clippy 检查通过。使用 Windows GNU 工具链和 Tauri CLI 生成 NSIS 测试包。两个工作流通过 actionlint。产物收集脚本使用本机 Windows 安装包及 macOS、Linux 文件名样本检查，错误标签被拦截。此记录不代表 GitHub 托管运行器、MSVC、macOS 或 Linux 的实机结果。
