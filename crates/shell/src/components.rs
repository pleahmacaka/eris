use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, Runtime, State};

const SETTINGS: &str = "settings";

const SETTINGS_OPENED: &str = "desktop-settings:open";

static SECTION: Mutex<Option<String>> = Mutex::new(None);

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(default)]
pub struct Components {
    pub agent: bool,
    pub shell: bool,
    pub files: bool,
    pub terminal: bool,
}

impl Default for Components {
    fn default() -> Self {
        Self {
            agent: true,
            shell: false,
            files: false,
            terminal: true,
        }
    }
}

fn path() -> PathBuf {
    std::env::home_dir()
        .unwrap_or_default()
        .join(".atrix")
        .join("desktop.json")
}

impl Components {
    pub fn chosen() -> bool {
        path().exists()
    }

    pub fn load() -> Self {
        let saved: Self = std::fs::read(path())
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();

        Self {
            agent: saved.agent || !(cfg!(windows) && saved.shell),
            ..saved
        }
    }

    pub fn at_launch(self, headless: bool) -> Self {
        Self {
            shell: self.shell && !headless,
            ..self
        }
    }

    fn save(&self) -> Result<(), String> {
        let path = path();

        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder).map_err(|e| e.to_string())?;
        }

        let json = serde_json::to_vec_pretty(self).map_err(|e| e.to_string())?;

        std::fs::write(path, json).map_err(|e| e.to_string())
    }
}

pub fn open_settings<R: Runtime>(app: &AppHandle<R>, section: Option<String>) {
    *SECTION.lock().unwrap_or_else(PoisonError::into_inner) = section;

    let app = app.clone();

    // building a webview inside a main-thread callback deadlocks the event loop
    std::thread::spawn(move || {
        if let Some(window) = app.get_webview_window(SETTINGS) {
            let _ = app.emit_to(SETTINGS, SETTINGS_OPENED, ());

            if !atrix_window_kit::headless() {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }

            return;
        }

        let config = app
            .config()
            .app
            .windows
            .iter()
            .find(|window| window.label == SETTINGS)
            .cloned();

        if let Some(builder) =
            config.and_then(|config| tauri::WebviewWindowBuilder::from_config(&app, &config).ok())
        {
            let _ = atrix_window_kit::build(builder);
        }
    });
}

#[tauri::command]
pub fn desktop_components_get() -> Components {
    Components::load()
}

#[tauri::command]
pub fn desktop_components_set(components: Components) -> Result<(), String> {
    components.save()
}

#[tauri::command]
pub fn desktop_components_launched(launched: State<'_, Components>) -> Components {
    // the settings window starts the shell without a relaunch, so the launched report follows the live state
    #[cfg(not(windows))]
    {
        return *launched;
    }

    #[cfg(windows)]
    {
        let mut launched = *launched;

        if crate::shell::running() {
            launched.shell = true;
        }

        launched
    }
}

// every watcher and window the boot path builds works at runtime too, so enabling the shell never needs a relaunch
#[cfg(windows)]
#[tauri::command]
pub fn desktop_shell_start(app: AppHandle) {
    if crate::shell::running() || atrix_window_kit::headless() {
        return;
    }

    crate::shell::start(&app);
    crate::shell::ready(&app);
}

#[tauri::command]
pub fn desktop_settings_open(app: AppHandle, section: Option<String>) {
    open_settings(&app, section);
}

#[tauri::command]
pub fn desktop_settings_section() -> Option<String> {
    SECTION
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .take()
}
