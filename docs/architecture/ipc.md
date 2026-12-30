# 前后端通信

当前通过 @tauri-apps/api/window 实现自定义标题栏、窗口拖动、尺寸调整和关闭请求。capabilities/default.json 只匹配 main 窗口。前端尚无可访问任意路径的文件系统权限。

0.2 的命令由 Rust 限制访问范围。open_documents 按选择结果返回每份文件的元数据与正文。save_document 接受 ID、版本、正文和另存选项，取消返回空值，冲突返回当前磁盘文本或读取失败标记。attach_image 通过二进制请求传递图片，文档 ID、版本和目录策略随请求头传递。local_image 返回验证后的图片字节。

0.3 的 choose_workspace 返回目录句柄和列表，workspace_tree、workspace_file、workspace_change、search_workspace 和 close_workspace 均受当前句柄限制。check_documents、inspect_document 和 reload_document 检查绑定文档的外部变化。remember_session、resume_session、recent_files、record_recent、open_recent、clear_recent、versions、revision 和 clear_versions 管理本机数据。save_document 改用结构化请求。

跨文件写入按文档排队。后续评估原生文件监听和 tauri-specta 生成绑定。模型密钥只在 Rust 内解析，日志不得存储文档、请求凭据或回答原文。
