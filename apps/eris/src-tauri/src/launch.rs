const HEADLESS: &str = "--headless";

pub struct Launch {
    pub headless: bool,
}

#[cfg(windows)]
pub fn one_shot(args: &[String]) -> Option<i32> {
    tauri_plugin_eris_files::default_app::cli(
        &crate::files_host::HOST,
        args.get(1..).unwrap_or_default(),
    )
}

impl Launch {
    pub fn parse(args: &[String]) -> Self {
        Self {
            headless: args.iter().any(|arg| arg == HEADLESS),
        }
    }
}
