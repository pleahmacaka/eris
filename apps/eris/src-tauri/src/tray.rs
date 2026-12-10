use std::sync::Mutex;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Runtime, State};

use crate::error::Result;
use eris_shell::components::open_settings;

const SETTINGS: &str = "tray-settings";

const QUIT: &str = "tray-quit";

struct Items<R: Runtime> {
    settings: MenuItem<R>,
    quit: MenuItem<R>,
}

pub struct Tray<R: Runtime>(Mutex<Option<Items<R>>>);

impl<R: Runtime> Default for Tray<R> {
    fn default() -> Self {
        Self(Mutex::new(None))
    }
}

pub fn install<R: Runtime>(app: &AppHandle<R>) -> Result<()> {
    let settings = MenuItem::with_id(app, SETTINGS, "Eris settings", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&settings, &quit])?;
    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("Eris")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            SETTINGS => open_settings(app, None),
            QUIT => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                open_settings(tray.app_handle(), None);
            }
        });

    #[cfg(debug_assertions)]
    {
        builder = builder.icon(crate::dev_icon());
    }

    #[cfg(not(debug_assertions))]
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    *app.state::<Tray<R>>().0.lock()? = Some(Items { settings, quit });

    Ok(())
}

#[tauri::command]
pub fn tray_labels(
    tray: State<'_, Tray<tauri::Wry>>,
    settings: Option<String>,
    quit: Option<String>,
) -> Result<()> {
    let items = tray.0.lock()?;

    let Some(items) = items.as_ref() else {
        return Ok(());
    };

    for (item, label) in [(&items.settings, settings), (&items.quit, quit)] {
        if let Some(label) = label {
            item.set_text(label)?;
        }
    }

    Ok(())
}
