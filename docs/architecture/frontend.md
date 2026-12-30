# 前端

Vue 3 Composition API + TypeScript strict，单页工作区。Pinia 的 workspace 和 settings 是当前两个状态入口，VueUse 负责系统外观检测、窗口尺寸和本机偏好。随着文件、插件、搜索和 AI 服务落地再分出对应 Store。

## 组件决策

shadcn-vue 的 Button 源码来自官方 new-york-v4 registry，工具方法接入本地 cn。Reka UI 处理弹窗、下拉菜单和开关的焦点与交互。Tailwind CSS 4 配合 CSS 自定义属性管理主题。图标用 Lucide Vue 的后续包 @lucide/vue。标签栏、分隔条与编辑视图按桌面操作需求定制。

## 交互

文档使用唯一 ID，文件名只用于显示。已打开的文档从左栏再次进入时复用原标签。设置标签 ID 为 :settings。关闭标签只更改标签顺序，保留会话中正文与草稿。拖放排序后，关闭活动项选择右邻项，右侧为空时选左邻项。

快捷键触发前排除输入法组合状态。切换文档后重建当前 EditorView，保留各文档的 EditorState。默认中文，已接入 Vue I18n，剩余中文文案随多语言版本抽取。

## 0.10 标签右键菜单与拆分

右键以触发菜单的标签为操作目标。固定项集中排列在左侧，批量关闭时保留。附加源码视图使用 CodeMirror，与主视图显示同一文档时转发变更并共享撤销，切换主文档后保持自己的文档快照。[向下拆分示例](../design/split-tabs.png)。

Windows 新窗口由 Rust 创建，随机标识用于同源 BroadcastChannel 交接。发送方在收到接收确认并再次核对内容后移除原标签，接收方收到提交确认后取得文件与草稿绑定。独立窗口不覆盖主窗口的恢复列表。
