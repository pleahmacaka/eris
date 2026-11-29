#[cfg(windows)]
pub fn open_instead(app: &tauri::AppHandle, reveal: Option<String>) -> bool {
    let select = reveal.is_some();

    tauri_plugin_atrix_files::takes_over() && tauri_plugin_atrix_files::show(app, reveal, select)
}
