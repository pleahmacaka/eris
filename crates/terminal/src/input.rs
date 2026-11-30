use ghostty_vt::key::{self, Key, Mods};
use serde::Deserialize;

const CODES: [&str; 176] = [
    "Unidentified",
    "Backquote",
    "Backslash",
    "BracketLeft",
    "BracketRight",
    "Comma",
    "Digit0",
    "Digit1",
    "Digit2",
    "Digit3",
    "Digit4",
    "Digit5",
    "Digit6",
    "Digit7",
    "Digit8",
    "Digit9",
    "Equal",
    "IntlBackslash",
    "IntlRo",
    "IntlYen",
    "KeyA",
    "KeyB",
    "KeyC",
    "KeyD",
    "KeyE",
    "KeyF",
    "KeyG",
    "KeyH",
    "KeyI",
    "KeyJ",
    "KeyK",
    "KeyL",
    "KeyM",
    "KeyN",
    "KeyO",
    "KeyP",
    "KeyQ",
    "KeyR",
    "KeyS",
    "KeyT",
    "KeyU",
    "KeyV",
    "KeyW",
    "KeyX",
    "KeyY",
    "KeyZ",
    "Minus",
    "Period",
    "Quote",
    "Semicolon",
    "Slash",
    "AltLeft",
    "AltRight",
    "Backspace",
    "CapsLock",
    "ContextMenu",
    "ControlLeft",
    "ControlRight",
    "Enter",
    "MetaLeft",
    "MetaRight",
    "ShiftLeft",
    "ShiftRight",
    "Space",
    "Tab",
    "Convert",
    "KanaMode",
    "NonConvert",
    "Delete",
    "End",
    "Help",
    "Home",
    "Insert",
    "PageDown",
    "PageUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "NumLock",
    "Numpad0",
    "Numpad1",
    "Numpad2",
    "Numpad3",
    "Numpad4",
    "Numpad5",
    "Numpad6",
    "Numpad7",
    "Numpad8",
    "Numpad9",
    "NumpadAdd",
    "NumpadBackspace",
    "NumpadClear",
    "NumpadClearEntry",
    "NumpadComma",
    "NumpadDecimal",
    "NumpadDivide",
    "NumpadEnter",
    "NumpadEqual",
    "NumpadMemoryAdd",
    "NumpadMemoryClear",
    "NumpadMemoryRecall",
    "NumpadMemoryStore",
    "NumpadMemorySubtract",
    "NumpadMultiply",
    "NumpadParenLeft",
    "NumpadParenRight",
    "NumpadSubtract",
    "NumpadSeparator",
    "NumpadUp",
    "NumpadDown",
    "NumpadRight",
    "NumpadLeft",
    "NumpadBegin",
    "NumpadHome",
    "NumpadEnd",
    "NumpadInsert",
    "NumpadDelete",
    "NumpadPageUp",
    "NumpadPageDown",
    "Escape",
    "F1",
    "F2",
    "F3",
    "F4",
    "F5",
    "F6",
    "F7",
    "F8",
    "F9",
    "F10",
    "F11",
    "F12",
    "F13",
    "F14",
    "F15",
    "F16",
    "F17",
    "F18",
    "F19",
    "F20",
    "F21",
    "F22",
    "F23",
    "F24",
    "F25",
    "Fn",
    "FnLock",
    "PrintScreen",
    "ScrollLock",
    "Pause",
    "BrowserBack",
    "BrowserFavorites",
    "BrowserForward",
    "BrowserHome",
    "BrowserRefresh",
    "BrowserSearch",
    "BrowserStop",
    "Eject",
    "LaunchApp1",
    "LaunchApp2",
    "LaunchMail",
    "MediaPlayPause",
    "MediaSelect",
    "MediaStop",
    "MediaTrackNext",
    "MediaTrackPrevious",
    "Power",
    "Sleep",
    "AudioVolumeDown",
    "AudioVolumeMute",
    "AudioVolumeUp",
    "WakeUp",
    "Copy",
    "Cut",
    "Paste",
];

const UNSHIFTED: [(&str, char); 12] = [
    ("Backquote", '`'),
    ("Backslash", '\\'),
    ("BracketLeft", '['),
    ("BracketRight", ']'),
    ("Comma", ','),
    ("Equal", '='),
    ("Minus", '-'),
    ("Period", '.'),
    ("Quote", '\''),
    ("Semicolon", ';'),
    ("Slash", '/'),
    ("Space", ' '),
];

#[derive(Deserialize, Clone, Copy, Default)]
pub struct Modifiers {
    #[serde(default)]
    shift: bool,
    #[serde(default)]
    ctrl: bool,
    #[serde(default)]
    alt: bool,
    #[serde(default)]
    meta: bool,
}

impl Modifiers {
    pub fn mods(self) -> Mods {
        let mut mods = Mods::empty();

        mods.set(Mods::SHIFT, self.shift);
        mods.set(Mods::CTRL, self.ctrl);
        mods.set(Mods::ALT, self.alt);
        mods.set(Mods::SUPER, self.meta);

        mods
    }

    pub fn shift(self) -> bool {
        self.shift
    }
}

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum KeyAction {
    Press,
    Repeat,
    Release,
}

#[derive(Deserialize)]
pub struct KeyInput {
    code: String,
    text: Option<String>,
    #[serde(flatten)]
    mods: Modifiers,
    action: KeyAction,
}

fn code(name: &str) -> Key {
    CODES
        .iter()
        .position(|code| *code == name)
        .and_then(|index| i32::try_from(index).ok())
        .and_then(|index| Key::try_from(index).ok())
        .unwrap_or(Key::Unidentified)
}

fn unshifted(name: &str) -> Option<char> {
    let letter = name
        .strip_prefix("Key")
        .or_else(|| name.strip_prefix("Digit"))
        .filter(|rest| rest.len() == 1)
        .and_then(|rest| rest.chars().next())
        .map(|c| c.to_ascii_lowercase());

    letter.or_else(|| {
        UNSHIFTED
            .iter()
            .find(|(code, _)| *code == name)
            .map(|(_, c)| *c)
    })
}

impl KeyInput {
    pub fn event(&self) -> ghostty_vt::error::Result<key::Event> {
        let mut event = key::Event::new()?;

        event
            .set_action(match self.action {
                KeyAction::Press => key::Action::Press,
                KeyAction::Repeat => key::Action::Repeat,
                KeyAction::Release => key::Action::Release,
            })
            .set_key(code(&self.code))
            .set_mods(self.mods.mods())
            .set_utf8(self.text.as_deref().filter(|text| !text.is_empty()));

        if let Some(c) = unshifted(&self.code) {
            event.set_unshifted_codepoint(c);
        }

        Ok(event)
    }

    pub fn releases(&self) -> bool {
        self.action == KeyAction::Release
    }
}

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PointerKind {
    Down,
    Move,
    Up,
}

#[derive(Deserialize, Clone, Copy)]
pub struct Pointer {
    pub kind: PointerKind,
    pub x: f64,
    pub y: f64,
    pub button: Option<u8>,
    #[serde(flatten)]
    pub mods: Modifiers,
}
