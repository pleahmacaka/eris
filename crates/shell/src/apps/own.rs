use tauri::{AppHandle, Manager};

use crate::Components;

const FILES: &str = "eris:files";

const TERMINAL: &str = "eris:terminal";

pub fn icon(path: &str) -> Option<&'static [u8]> {
    match path {
        FILES => Some(tauri_plugin_eris_files::ICON),
        TERMINAL => Some(tauri_plugin_eris_terminal::ICON),
        _ => None,
    }
}

pub fn launch(app: &AppHandle, path: &str) -> Option<Result<(), String>> {
    let components = app.state::<Components>();

    match path {
        FILES if components.files => {
            tauri_plugin_eris_files::show(app, None, false);

            Some(Ok(()))
        }
        TERMINAL if components.terminal => Some(
            tauri_plugin_eris_terminal::open_window(app, None)
                .map(|_| ())
                .map_err(|e| e.to_string()),
        ),
        FILES | TERMINAL => Some(Ok(())),
        _ => None,
    }
}

pub fn location(path: &str) -> Option<String> {
    icon(path)?;

    std::env::current_exe()
        .ok()
        .map(|exe| exe.to_string_lossy().into_owned())
}
