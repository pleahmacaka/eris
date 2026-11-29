#![windows_subsystem = "windows"]

const SESSION_VARS: [&str; 5] = [
    "CLAUDECODE",
    "CLAUDE_PID",
    "CLAUDE_EFFORT",
    "CLAUDE_CODE_ENTRYPOINT",
    "CLAUDE_CODE_EXECPATH",
];

const SESSION_PREFIXES: [&str; 5] = [
    "CLAUDE_CODE_SESSION",
    "CLAUDE_CODE_CHILD",
    "CLAUDE_CODE_MESSAGING",
    "CLAUDE_CODE_BRIDGE",
    "CLAUDE_CODE_SSE",
];

fn session_var(key: &str) -> bool {
    SESSION_VARS.contains(&key)
        || SESSION_PREFIXES
            .iter()
            .any(|prefix| key.starts_with(prefix))
}

fn leave_parent_session() {
    let keys: Vec<String> = std::env::vars_os()
        .filter_map(|(key, _)| key.into_string().ok())
        .filter(|key| session_var(key))
        .collect();

    for key in keys {
        // a Claude Code launched from a terminal or harness that inherits these runs as a child session without transcripts
        unsafe { std::env::remove_var(key) };
    }
}

fn main() {
    if std::env::args().nth(1).as_deref() == Some(atrix_lib::MCP_STDIO_FLAG) {
        return atrix_lib::mcp_stdio();
    }

    leave_parent_session();

    atrix_lib::run();
}
