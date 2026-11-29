use std::fs;

use serde::Serialize;
use tauri::{AppHandle, Manager};

const FOLDERS: [&str; 2] = ["com.arixlab.eris.windows", "com.arixlab.eris"];

#[derive(Serialize)]
pub struct ErisData {
    data: String,
    settings: Option<String>,
}

#[tauri::command(async)]
pub fn eris_data(app: AppHandle) -> Result<Option<ErisData>, String> {
    let roaming = app.path().data_dir().map_err(|e| e.to_string())?;

    for folder in FOLDERS {
        let dir = roaming.join(folder);

        if let Ok(data) = fs::read_to_string(dir.join("data.json")) {
            let settings = fs::read_to_string(dir.join("settings.json")).ok();

            return Ok(Some(ErisData { data, settings }));
        }
    }

    Ok(None)
}
