#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
mod ai;
mod files;
use files::{storage, workspace};
use tauri::Manager;

#[tauri::command]
async fn detach_tab(app: tauri::AppHandle, token: String) -> Result<(), String> {
    if token.len() != 36 || !token.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') {
        return Err("无效的窗口标识".into());
    }
    tauri::WebviewWindowBuilder::new(
        &app,
        format!("tab-{token}"),
        tauri::WebviewUrl::App("index.html".into()),
    )
    .title("OrangeMark")
    .inner_size(1100., 780.)
    .min_inner_size(800., 540.)
    .decorations(false)
    .disable_drag_drop_handler()
    .build()
    .map(|_| ())
    .map_err(|_| "无法创建新窗口".into())
}

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.manage(ai::Jobs::default());
    builder
        .setup(|app| {
            let dir = std::env::var_os("WEBVIEW2_USER_DATA_FOLDER")
                .map(std::path::PathBuf::from)
                .unwrap_or(app.path().app_local_data_dir()?);
            app.manage(files::Files::new(dir));
            Ok(())
        })
        .manage(workspace::Workspace::default())
        .invoke_handler(tauri::generate_handler![
            detach_tab,
            #[cfg(windows)]
            ai::ai_has_key,
            #[cfg(windows)]
            ai::ai_models,
            #[cfg(windows)]
            ai::ai_key,
            #[cfg(windows)]
            ai::ai_chat,
            #[cfg(windows)]
            ai::ai_cancel,
            files::open_documents,
            files::launch_documents,
            files::export_html,
            workspace::choose_workspace,
            workspace::close_workspace,
            workspace::search::search_workspace,
            workspace::workspace_tree,
            workspace::workspace_file,
            workspace::workspace_change,
            workspace::check_documents,
            workspace::reload_document,
            workspace::inspect_document,
            storage::remember_session,
            storage::resume_session,
            storage::versions,
            storage::record_recent,
            storage::recent_files,
            storage::open_recent,
            storage::clear_recent,
            storage::revision,
            storage::clear_versions,
            files::images::local_image,
            files::images::attach_image,
            files::save_document
        ])
        .run(tauri::generate_context!())
        .expect("无法启动 OrangeMark");
}
