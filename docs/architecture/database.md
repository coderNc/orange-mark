# 数据存储规划

原始 Markdown 和附件保存在本地，用户可以独立读取与迁移。界面偏好写入 WebView 本地存储，键名 orangemark.preferences.v1。0.2 在 IndexedDB 的 orangemark.recovery / drafts 中缓存未保存的文档名、模式、正文、更新时间和随机标识。内容未加密，不包含原文件路径和 AI 草稿。停止输入 350 ms 后排队写入。下次打开时恢复为无原文件写权限的副本。保存、撤销至原文、明确丢弃时清除对应记录。关闭恢复将清空缓存。

## 0.3 本机数据库

Windows 桌面版通过 rusqlite 使用内嵌 SQLite。在应用本地数据目录保存 workspace.sqlite3。测试用独立 WebView2 用户目录隔离缓存和数据库。数据库使用 PRAGMA user_version 迁移，v1 建立会话与历史表，v2 增加最近文件表。serde_json 用于会话的结构化字段。恢复文档路径来自之前经过授权的 Rust 文件句柄。路径及历史正文未加密。

- session 保存工作区、展开目录、文档顺序、活动项、模式和光标。启动时重新从磁盘读取正文。recent 按访问顺序保留 20 条记录。
- revisions 保存写回之前的文档字节，按路径关联。写入或打开数据库时清理过期历史，每份文档保留 30 天内的最近 50 版。恢复会将所选版本的正文交给编辑器，文件编码与行尾仍以当前文件为准。
- 搜索使用独立的内存 SQLite 连接。首次搜索建立 FTS5 trigram 索引，后续按修改时间与文件大小更新。少于 3 个字符时使用子串匹配。按已保存内容检索，单文件最多 2 MB，总计最多 64 MB 文本，每次最多列出 100 份文档。关闭工作区释放索引。

## 后续规划

| 介质 | 责任 |
|---|---|
| settings.json、keybindings.json | 全局偏好、键位和配置版本 |
| workspace.json | 工作区、窗口、标签顺序、模式及光标 |
| .orangemark/settings.json | 白名单工作区覆盖，不允许授予权限 |
| SQLite | 文档元数据、检索扩展、AI 会话 |
| 系统凭据库 | 服务商、图床和同步凭据 |

建议表按 workspaces、documents、revisions、drafts、sessions、messages 建模。文档使用稳定 ID 和工作区内规范路径，索引可重建，草稿与历史单独管理。数据库迁移通过版本化 SQL，异常恢复先校验文件版本。搜索先解决中文分词，再评估向量检索和重排。
