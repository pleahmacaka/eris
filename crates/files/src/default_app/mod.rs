mod registry;
#[cfg(windows)]
mod win;

#[cfg(windows)]
use std::path::PathBuf;

use serde::Serialize;
use tauri::State;

use crate::error::{Error, Result};
use crate::Host;

pub use registry::{
    disable_with, enable_with, forget_lend_with, hand_back_with, lend_with, register_with,
    registered_with, remember_with, status_with, unregister_with, DefaultState, Handback, Registry,
    MODEL_TYPES,
};

pub(crate) use registry::launcher;

#[derive(Serialize)]
pub struct DefaultApp {
    supported: bool,
    enabled: bool,
}

#[cfg(windows)]
fn exe() -> Result<PathBuf> {
    Ok(std::env::current_exe()?)
}

#[cfg(windows)]
fn report() -> DefaultApp {
    let enabled = exe()
        .map(|exe| status_with(&win::WinRegistry::current_user(), &exe) == DefaultState::Enabled)
        .unwrap_or(false);

    DefaultApp {
        supported: true,
        enabled,
    }
}

#[cfg(not(windows))]
fn report() -> DefaultApp {
    DefaultApp {
        supported: false,
        enabled: false,
    }
}

#[cfg(windows)]
fn register(
    registry: &mut win::WinRegistry,
    host: &Host,
    exe: &std::path::Path,
) -> std::io::Result<()> {
    if registered_with(registry, host, exe) {
        return Ok(());
    }

    register_with(registry, host, exe)?;
    win::associations_changed();

    Ok(())
}

pub fn enabled() -> bool {
    report().enabled
}

#[tauri::command]
pub fn default_app_status() -> DefaultApp {
    report()
}

#[cfg(windows)]
#[tauri::command]
pub fn set_default_app(host: State<'_, Host>, enabled: bool) -> Result<DefaultApp> {
    let exe = exe()?;
    let mut registry = win::WinRegistry::current_user();

    if enabled {
        if cfg!(debug_assertions) {
            remember_with(&mut registry, &exe)?;
        }

        register(&mut registry, &host, &exe)?;
        enable_with(&mut registry, &host, &exe)?;
    } else {
        disable_with(&mut registry)?;
    }

    Ok(report())
}

#[cfg(not(windows))]
#[tauri::command]
pub fn set_default_app(_host: State<'_, Host>, _enabled: bool) -> Result<DefaultApp> {
    Err(Error::Unsupported)
}

#[cfg(windows)]
fn open_settings(host: &Host) -> Result<()> {
    let exe = exe()?;

    register(&mut win::WinRegistry::current_user(), host, &exe)?;

    win::open_default_apps(host.app_name)
        .then_some(())
        .ok_or(Error::Unsupported)
}

#[cfg(windows)]
#[tauri::command(async)]
pub fn open_default_apps(host: State<'_, Host>) -> Result<()> {
    open_settings(&host)
}

#[cfg(not(windows))]
#[tauri::command(async)]
pub fn open_default_apps(_host: State<'_, Host>) -> Result<()> {
    Err(Error::Unsupported)
}

#[cfg(windows)]
pub fn repoint(host: &Host) {
    let Ok(exe) = exe() else {
        return;
    };
    let mut registry = win::WinRegistry::current_user();

    let _ = register(&mut registry, host, &exe);

    // only follow our own host after a reinstall; the standalone app and Eris must not steal from each other
    if let DefaultState::EnabledForOtherExe(other) = status_with(&registry, &exe) {
        if other.file_name() == exe.file_name() {
            let _ = enable_with(&mut registry, host, &exe);
        }
    }

    let _ = forget_lend_with(&mut registry);
}

#[cfg(not(windows))]
pub fn repoint(_host: &Host) {}

#[cfg(windows)]
pub fn lend(host: &Host) {
    let Ok(exe) = exe() else {
        return;
    };
    let mut registry = win::WinRegistry::current_user();

    let _ = register(&mut registry, host, &exe);

    if lend_with(&mut registry, host, &exe).is_ok() {
        win::associations_changed();
    }
}

#[cfg(not(windows))]
pub fn lend(_host: &Host) {}

#[cfg(windows)]
pub fn hand_back(host: &Host, args: &[String]) -> bool {
    let mut registry = win::WinRegistry::current_user();

    let (program, rest): (PathBuf, Vec<&String>) = match hand_back_with(&mut registry, host) {
        Ok(Handback::Restored(owner)) => (owner, args.iter().collect()),
        Ok(Handback::Disabled) => (
            PathBuf::from("explorer.exe"),
            args.iter()
                .filter(|arg| host.marker != Some(arg.as_str()))
                .collect(),
        ),
        _ => return false,
    };

    win::associations_changed();

    std::process::Command::new(program)
        .args(rest)
        .spawn()
        .is_ok()
}

#[cfg(not(windows))]
pub fn hand_back(_host: &Host, _args: &[String]) -> bool {
    false
}

#[cfg(windows)]
pub fn cli(host: &Host, args: &[String]) -> Option<i32> {
    let [flag, action] = args else {
        return None;
    };

    if flag != "--default-app" {
        return None;
    }

    let exe = exe().ok()?;
    let mut registry = win::WinRegistry::current_user();
    let applied = match action.as_str() {
        "on" => register(&mut registry, host, &exe)
            .and_then(|_| enable_with(&mut registry, host, &exe))
            .map_err(Error::from),
        "off" => disable_with(&mut registry).map_err(Error::from),
        "register" => register(&mut registry, host, &exe).map_err(Error::from),
        "unregister" => disable_with(&mut registry)
            .and_then(|_| unregister_with(&mut registry, host))
            .map(|_| win::associations_changed())
            .map_err(Error::from),
        "settings" => open_settings(host),
        "status" => Ok(()),
        _ => return Some(2),
    };

    let state = match status_with(&registry, &exe) {
        DefaultState::Enabled => "enabled",
        DefaultState::Disabled => "disabled",
        DefaultState::EnabledForOtherExe(_) => "other",
        DefaultState::Conflict(_) => "conflict",
    };

    println!("{state}");

    Some(if applied.is_ok() { 0 } else { 1 })
}

#[cfg(not(windows))]
pub fn cli(_host: &Host, _args: &[String]) -> Option<i32> {
    None
}
