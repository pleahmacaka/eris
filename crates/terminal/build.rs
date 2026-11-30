const COMMANDS: &[&str] = &[
    "spawn",
    "write",
    "resize",
    "kill",
    "attach",
    "detach",
    "input",
    "pointer",
    "scroll",
    "focus",
    "show",
    "theme",
    "copy",
    "shells",
    "serial_ports",
    "take_intent",
    "new_window",
    "register_host",
    "tear_off",
    "drag_hover",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).build();
}
