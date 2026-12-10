use tauri_plugin_eris_files::Host;

pub const HOST: Host = Host {
    main_route: "/shell/files",
    viewer_route: "/shell/files/viewer",
    marker: Some("--files"),
    app_name: "Eris",
    prog_prefix: "Eris",
    peers: Some(crate::net::paired),
};
