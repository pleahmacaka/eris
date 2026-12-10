#[cfg(windows)]
pub fn open_instead(app: &tauri::AppHandle, reveal: Option<String>) -> bool {
    let select = reveal.is_some();

    tauri_plugin_eris_files::takes_over() && tauri_plugin_eris_files::show(app, reveal, select)
}
