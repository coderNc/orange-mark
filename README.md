# OrangeMark · 橘记

本地优先的 Markdown 编辑器。用源码、实时分栏或原位编辑写作，在多个标签间切换，也可以把两篇文章并排对照。笔记保留为普通 Markdown 文件，基础写作无需配置 AI。

[下载与版本记录](https://github.com/coderNc/orange-mark/releases) · [使用指南](docs/guide.md) · [快捷键](docs/design/shortcuts.md) · [参与开发](CONTRIBUTING.md) · [发布流程](docs/development/release.md)

![OrangeMark 标签页菜单与分栏预览](docs/design/tabs.png)

## 选择安装包

当前为开发预览。首次自动发布完成前，Releases 页面可能为空。下载对应系统的文件，并与同一版本的 `SHA256SUMS.txt` 校验。安装包暂未配置开发者签名或 macOS 公证。

| 系统 | 计划生成的文件 | 功能范围 |
| --- | --- | --- |
| Windows x64 | `*-windows-x64-setup.exe` | 主开发平台，支持原生文件读写、工作区、历史版本、AI 和独立窗口。需要 WebView2 |
| macOS Intel / Apple Silicon | `*-macos-universal.dmg` | 预览版，支持编辑和预览，文件按副本导入与下载 |
| Linux x86_64 | `*-linux-amd64.deb`、`*-linux-x86_64.AppImage` | 预览版，使用系统 WebKitGTK，文件按副本导入与下载 |

macOS 和 Linux 暂未接入原生工作区、直接写回、附件管理和 AI 密钥存储。两个平台的实际安装与运行仍需验证。

## 开始写作

1. 用 **Ctrl+O** 打开文档，或 **Alt+N** 新建标签。顶部切换源码、分栏预览和原位编辑。
2. 右键标签可固定、批量关闭或[向四个方向拆分](docs/design/split-tabs.png)。选中文字，用浮动工具栏调整格式。按 **Ctrl+Shift+P** 搜索命令。
3. 用 **Ctrl+S** 保存。Windows 下自动保存默认关闭，可在「设置 → 工作区」启用。遇到外部修改可[比较内容](docs/design/conflict.png)。
4. 需要写作建议时，在 Windows 的「设置 → AI 助手」选择 [DeepSeek 或自定义平台](docs/design/providers.png)，填写 API Key，检测并选用模型。可在[审阅区](docs/design/review.png)逐块接受建议。

支持公式、Mermaid 图表、表格、代码高亮、独立 HTML 和打印导出。更多细节见[功能状态](docs/product/features.md)。

## 数据与隐私

草稿、历史版本和最近路径可能以明文保存在本机。发送 AI 请求前请核对引用范围，默认可能包含全文。模型服务和图床由用户配置，第三方可能保留收到的内容。详见[数据与隐私](PRIVACY.md)及[安全问题报告](SECURITY.md)。

## 从源码运行

使用 Node.js 24、pnpm 11.25.0 和 Rust stable。桌面版需先安装[各平台依赖](docs/development/setup.md)。

```sh
git clone https://github.com/coderNc/orange-mark.git
cd orange-mark
pnpm install --frozen-lockfile
pnpm desktop
```

只看前端可单独运行 `pnpm dev`，打开 http://127.0.0.1:1420 。完整检查见[测试清单](docs/development/testing.md)。

## 项目资料

- [文档索引](docs/README.md) · [架构](docs/architecture/overview.md) · [路线图](docs/product/roadmap.md)
- [更新记录](CHANGELOG.md) · [待办事项](TODO.md) · [GitHub Actions](https://github.com/coderNc/orange-mark/actions)
- 项目采用 [Apache-2.0](LICENSE)。[shadcn-vue 许可](LICENSE-shadcn-vue)和[第三方声明](THIRD-PARTY-NOTICES.txt)随仓库提供。
