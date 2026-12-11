mod backdrop;
mod calendar;
mod error;
mod files_host;
mod launch;
mod net;
mod platform;
mod tray;

use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_log::log::LevelFilter;
use tauri_plugin_log::{RotationStrategy, Target, TargetKind, TimezoneStrategy};

const LOG_BYTES: u128 = 5_000_000;

#[cfg(debug_assertions)]
pub(crate) fn dev_icon() -> tauri::image::Image<'static> {
    tauri::include_image!("icons/dev.png")
}

fn logger(app: &tauri::App) -> tauri::Result<()> {
    let folder = app.path().home_dir()?.join(".eris").join("logs");

    let builder = tauri_plugin_log::Builder::new().clear_targets();
    #[cfg(debug_assertions)]
    let builder = builder.target(Target::new(TargetKind::Stdout));

    app.handle().plugin(
        builder
            .target(Target::new(TargetKind::Folder {
                path: folder,
                file_name: Some("eris".into()),
            }))
            .level(LevelFilter::Info)
            .level_for("iroh", LevelFilter::Warn)
            .level_for("iroh_relay", LevelFilter::Warn)
            .level_for("noq", LevelFilter::Warn)
            .level_for("noq_proto", LevelFilter::Warn)
            .level_for("portmapper", LevelFilter::Warn)
            .level_for("tracing::span", LevelFilter::Warn)
            .timezone_strategy(TimezoneStrategy::UseLocal)
            .max_file_size(LOG_BYTES)
            .rotation_strategy(RotationStrategy::KeepSome(5))
            .build(),
    )
}

fn on_close(window: &tauri::Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let _ = window.hide();
        }
        WindowEvent::Destroyed => window.app_handle().exit(0),
        _ => {}
    }
}

fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    logger(app)?;
    backdrop::install(app);

    app.manage(tray::Tray::<tauri::Wry>::default());

    if let Some(window) = app.get_webview_window("main") {
        window.set_skip_taskbar(true)?;
        window.hide()?;
    }

    if app.state::<launch::Launch>().headless {
        println!("eris running headless");
    } else {
        tray::install(app.handle())?;
    }

    Ok(())
}

pub fn run() {
    let args: Vec<String> = std::env::args().collect();

    #[cfg(windows)]
    if let Some(code) = launch::one_shot(&args) {
        std::process::exit(code);
    }

    #[cfg(windows)]
    eris_shell::allow_foreground();

    let launch = launch::Launch::parse(&args);
    let headless = launch.headless;
    let launched = eris_shell::Components::load();
    let components = launched.at_launch(headless);

    let builder = tauri::Builder::default()
        .manage(launch)
        .manage(launched)
        .plugin(tauri_plugin_single_instance::init(move |app, args, cwd| {
            if !eris_shell::forward(app, components, &files_host::HOST, &args, &cwd) {
                eris_shell::components::open_settings(app, None);
            }
        }));

    eris_shell::plugins(builder, components, headless, files_host::HOST)
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .setup(move |app| {
            setup(app)?;
            eris_shell::setup(app.handle(), components, &files_host::HOST);

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                on_close(window, event);
            }
        })
        .manage(net::Net::default())
        .manage(calendar::Calendar::default())
        .invoke_handler(eris_shell::handler![
            backdrop::window_backdrop,
            calendar::calendar_query,
            calendar::calendar_execute,
            net::net_start,
            net::net_roster,
            net::net_info,
            net::net_send,
            net::net_issue,
            net::net_cancel,
            net::net_join,
            net::net_unpair,
            tray::tray_labels,
            eris_shell::components::desktop_components_get,
            eris_shell::components::desktop_components_set,
            eris_shell::components::desktop_components_launched,
            eris_shell::components::desktop_settings_open,
            eris_shell::components::desktop_settings_section,
            #[cfg(windows)]
            eris_shell::components::desktop_shell_start,
            eris_shell::eris::eris_data,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| match event {
            #[cfg(windows)]
            RunEvent::Ready => eris_shell::shell::ready(app),
            #[cfg(windows)]
            RunEvent::Exit => eris_shell::shell::exit(app),
            _ => {}
        });
}
