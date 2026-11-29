use tauri_plugin_atrix_files::Host;

pub const HOST: Host = Host {
    main_route: "/shell/files",
    viewer_route: "/shell/files/viewer",
    marker: Some("--files"),
    app_name: "Atrix",
    prog_prefix: "Atrix",
    peers: Some(crate::net::paired),
};
