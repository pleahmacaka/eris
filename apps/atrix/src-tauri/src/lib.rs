mod agents;
mod backdrop;
mod bridge;
mod channels;
#[cfg(windows)]
mod claude_usage;
#[cfg(windows)]
mod console;
mod datasource;
mod error;
mod fetch;
mod files;
#[cfg(desktop)]
mod files_host;
mod float;
mod git;
mod harness;
mod install;
mod kg;
mod launch;
mod net;
mod overlay;
mod pcb;
mod platform;
mod presence;
mod process;
mod secret;
mod stdio;
#[cfg(desktop)]
mod tray;
mod usage;
mod web;

pub use stdio::{FLAG as MCP_STDIO_FLAG, run as mcp_stdio};

use tauri::webview::PageLoadEvent;
use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_log::log::LevelFilter;
use tauri_plugin_log::{RotationStrategy, Target, TargetKind, TimezoneStrategy};

const LOG_BYTES: u128 = 5_000_000;

#[cfg(all(desktop, debug_assertions))]
pub(crate) fn dev_icon() -> tauri::image::Image<'static> {
    tauri::include_image!("icons/dev.png")
}

fn logger(app: &tauri::App) -> tauri::Result<()> {
    #[cfg(desktop)]
    let folder = app.path().home_dir()?.join(".atrix").join("logs");
    #[cfg(mobile)]
    let folder = app.path().app_log_dir()?;

    let builder = tauri_plugin_log::Builder::new().clear_targets();
    #[cfg(debug_assertions)]
    let builder = builder.target(Target::new(TargetKind::Stdout));

    app.handle().plugin(
        builder
            .target(Target::new(TargetKind::Folder {
                path: folder,
                file_name: Some("atrix".into()),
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
        #[cfg(desktop)]
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let _ = window.hide();
        }
        WindowEvent::Destroyed => window.app_handle().exit(0),
        _ => {}
    }
}

fn on_page_load(webview: &tauri::Webview, payload: &tauri::webview::PageLoadPayload) {
    if payload.event() != PageLoadEvent::Started || webview.label() != "main" {
        return;
    }

    webview.state::<agents::Agents>().kill_all();

    #[cfg(desktop)]
    tauri_plugin_atrix_terminal::close_window(webview.app_handle(), "main");
}

fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    logger(app)?;
    backdrop::install(app);

    #[cfg(all(desktop, debug_assertions))]
    if let Some(window) = app.get_webview_window("main") {
        window.set_icon(dev_icon())?;
    }

    #[cfg(desktop)]
    {
        app.manage(tray::Tray::<tauri::Wry>::default());

        let headless = app.state::<launch::Launch>().headless;
        let agent = app.state::<atrix_shell::Components>().agent;

        if let Some(window) = app.get_webview_window("main") {
            if !agent {
                window.set_skip_taskbar(true)?;
            }

            if headless || !agent {
                window.hide()?;
            } else {
                // a launcher without foreground rights (installer, relaunch) leaves the window behind the active app
                #[cfg(windows)]
                atrix_shell::shell::desktop::force_foreground(&window);
            }
        }

        if headless {
            println!("atrix running headless");
        } else {
            tray::install(app.handle())?;
        }
    }

    if let Some(addr) = app.state::<launch::Launch>().web.clone() {
        web::serve(app.handle(), &addr)?;
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();

    #[cfg(windows)]
    if let Some(code) = launch::one_shot(&args) {
        std::process::exit(code);
    }

    #[cfg(windows)]
    atrix_shell::allow_foreground();

    let launch = launch::Launch::parse(&args);

    #[cfg(desktop)]
    let headless = launch.headless;
    #[cfg(desktop)]
    let launched = atrix_shell::Components::load();
    #[cfg(desktop)]
    let components = launched.at_launch(headless);

    let builder = tauri::Builder::default().manage(launch);
    #[cfg(desktop)]
    let builder = builder.manage(launched);

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(move |app, args, cwd| {
        if atrix_shell::forward(app, components, &files_host::HOST, &args, &cwd) {
            return;
        }

        tray::activate(app);

        if let Some(code) = launch::pair_code(&args) {
            let _ = tauri::Emitter::emit(app, "pair-code", code);
        }
    }));

    #[cfg(desktop)]
    let builder = atrix_shell::plugins(builder, components, headless, files_host::HOST)
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());

    let builder = builder
        .setup(move |app| {
            setup(app)?;

            #[cfg(desktop)]
            atrix_shell::setup(app.handle(), components, &files_host::HOST);

            // the installer swaps the exe on rename but leaves the statusLine on the old path
            #[cfg(windows)]
            if components.shell && !cfg!(debug_assertions) {
                claude_usage::repoint_usage_bridge();
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                on_close(window, event);
            }
        })
        .on_page_load(on_page_load)
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_oauth::init());

    #[cfg(mobile)]
    let builder = builder
        .plugin(tauri_plugin_barcode_scanner::init())
        .plugin(tauri_plugin_calendar_sync::init())
        .plugin(tauri_plugin_atrix_files::init(
            tauri_plugin_atrix_files::Host {
                peers: Some(net::paired),
                ..tauri_plugin_atrix_files::STANDALONE
            },
        ));

    builder
        .manage(agents::Agents::default())
        .manage(bridge::Bridge::default())
        .manage(channels::Channels::default())
        .manage(kg::Store::default())
        .manage(net::Net::default())
        .manage(datasource::Datasources::default())
        .manage(harness::Harnesses::default())
        .invoke_handler(atrix_shell::handler![
            #[cfg(windows)]
            console::terminal_type,
            #[cfg(windows)]
            console::terminal_interrupt,
            #[cfg(windows)]
            console::terminal_keys,
            #[cfg(windows)]
            console::terminal_screen,
            #[cfg(windows)]
            console::terminal_paste_image,
            #[cfg(windows)]
            console::clipboard_image,
            #[cfg(windows)]
            claude_usage::claude_usage,
            #[cfg(windows)]
            claude_usage::usage_bridge_installed,
            #[cfg(windows)]
            claude_usage::install_usage_bridge,
            agents::agent_send,
            agents::agent_close,
            bridge::bridge_start,
            bridge::bridge_reply,
            channels::channel_start,
            channels::channel_stop,
            channels::channel_send,
            channels::channel_typing,
            channels::channel_bot_name,
            channels::channel_user_name,
            channels::channel_token_set,
            channels::channel_token_clear,
            channels::channel_token_present,
            usage::usage_graph,
            usage::usage_submit,
            usage::usage_adopt_schedule,
            backdrop::window_backdrop,
            datasource::ds_list,
            datasource::ds_create,
            datasource::ds_delete,
            datasource::ds_tables,
            datasource::ds_query,
            datasource::ds_execute,
            datasource::ds_knowledge_get,
            datasource::ds_knowledge_set,
            files::read_text,
            files::write_text,
            files::save_attachment,
            files::append_text,
            files::read_image,
            files::read_view,
            files::list_dirs,
            files::copy_path,
            files::remove_path,
            files::read_lines,
            files::grep_head,
            files::browse_dirs,
            files::git_remote,
            git::git_run,
            harness::harness_list,
            harness::harness_install,
            harness::harness_uninstall,
            harness::harness_global,
            harness::harness_spawn,
            harness::harness_session,
            kg::kg_start,
            launch::startup_pair_code,
            launch::headless,
            net::net_start,
            net::net_roster,
            net::net_info,
            net::net_send,
            net::net_request,
            net::net_reply,
            net::net_issue,
            net::net_cancel,
            net::net_join,
            net::net_unpair,
            overlay::overlay_open,
            float::float_open,
            #[cfg(desktop)]
            tray::tray_labels,
            pcb::pcb_project,
            pcb::pcb_read,
            pcb::pcb_files,
            pcb::pcb_derive,
            presence::claude_presence,
            presence::claude_subagents,
            presence::codex_presence,
            presence::codex_rollout,
            #[cfg(desktop)]
            atrix_shell::components::desktop_components_get,
            #[cfg(desktop)]
            atrix_shell::components::desktop_components_set,
            #[cfg(desktop)]
            atrix_shell::components::desktop_components_launched,
            #[cfg(desktop)]
            atrix_shell::components::desktop_settings_open,
            #[cfg(desktop)]
            atrix_shell::components::desktop_settings_section,
            #[cfg(windows)]
            atrix_shell::components::desktop_shell_start,
            #[cfg(desktop)]
            atrix_shell::eris::eris_data,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| match event {
            #[cfg(windows)]
            RunEvent::Ready => atrix_shell::shell::ready(app),
            RunEvent::Exit => {
                #[cfg(windows)]
                atrix_shell::shell::exit(app);

                app.state::<agents::Agents>().kill_all();
                app.state::<kg::Store>().kill();
            }
            _ => {}
        });
}
