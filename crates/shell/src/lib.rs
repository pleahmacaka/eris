mod commands;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod components;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod eris;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod files;

#[cfg(windows)]
pub mod apps;
#[cfg(windows)]
pub mod clipboard;
#[cfg(windows)]
pub mod notifications;
#[cfg(windows)]
pub mod shell;
#[cfg(windows)]
pub mod system;

#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::Manager;

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub use components::Components;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri_plugin_atrix_files::Host;

// a second launch forwards to the running instance, which may only raise its window with this grant
#[cfg(windows)]
pub fn allow_foreground() {
    use windows::Win32::UI::WindowsAndMessaging::{ASFW_ANY, AllowSetForegroundWindow};

    let _ = unsafe { AllowSetForegroundWindow(ASFW_ANY) };
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub fn plugins(
    builder: tauri::Builder<tauri::Wry>,
    components: Components,
    headless: bool,
    host: Host,
) -> tauri::Builder<tauri::Wry> {
    let builder = builder
        .plugin(atrix_window_kit::init(headless))
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_atrix_terminal::init("/shell/terminal"));

    #[cfg(windows)]
    let builder = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());

    // a dev build in the Run key starts at login without its dev server and outranks the installed shell
    #[cfg(all(windows, not(debug_assertions)))]
    let builder = builder.plugin(tauri_plugin_autostart::init(
        tauri_plugin_autostart::MacosLauncher::LaunchAgent,
        None,
    ));

    if components.files {
        tauri_plugin_atrix_files::log_panics();

        builder.plugin(tauri_plugin_atrix_files::init(host))
    } else {
        builder
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub fn setup(app: &tauri::AppHandle, components: Components, host: &Host) {
    let args: Vec<String> = std::env::args().skip(1).collect();

    if components.files && tauri_plugin_atrix_files::claims(host, &args) {
        // Explorer starts the debug exe directly once tauri dev is gone, so give the folder back to the owner
        if cfg!(debug_assertions) && tauri_plugin_atrix_files::hand_back(host, &args) {
            app.exit(0);

            return;
        }

        let cwd = std::env::current_dir().unwrap_or_default();

        if let Some(main) = app.get_webview_window("main") {
            let _ = main.hide();
        }

        tauri_plugin_atrix_files::start(app, args, &cwd);
    }

    #[cfg(windows)]
    if components.shell {
        shell::start(app);
    } else {
        shell::appbar::recover_taskbar(app);

        // the plain setup.exe installs without the component choice the installer offers
        if !Components::chosen() && !atrix_window_kit::headless() {
            shell::windowing::show(app, "onboarding");
        }
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub fn forward(
    app: &tauri::AppHandle,
    components: Components,
    host: &Host,
    args: &[String],
    cwd: &str,
) -> bool {
    if !components.files || !tauri_plugin_atrix_files::claims(host, args) {
        return false;
    }

    tauri_plugin_atrix_files::forward(app, args.to_vec(), cwd.to_string());

    true
}
