use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread;
use std::time::{Duration, Instant};

use ghostty_vt::mouse::{self, EncoderSize};
use ghostty_vt::screen::Screen;
use ghostty_vt::selection::gesture::{DragEvent, Geometry, Gesture, PressEvent, ReleaseEvent};
use ghostty_vt::selection::FormatOptions;
use ghostty_vt::style::Palette;
use ghostty_vt::terminal::{Event, Mode, Point, PointCoordinate, ScrollViewport};
use ghostty_vt::{focus, key, paste, Terminal, TerminalOptions};
use serde::Deserialize;
use tauri::ipc::Channel;

use crate::frame::{color, Builder, Extra, Frame, Selection};
use crate::input::{KeyInput, Pointer, PointerKind};

const FRAME: Duration = Duration::from_millis(12);
const REPEAT_CLICK: Duration = Duration::from_millis(500);

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Theme {
    foreground: u32,
    background: u32,
    cursor: u32,
    selection_foreground: u32,
    selection_background: u32,
    ansi: Vec<u32>,
}

#[derive(Clone, Copy)]
pub struct Cell {
    pub width: f64,
    pub height: f64,
}

pub enum Command {
    Output(Vec<u8>),
    Attach {
        frames: Channel<Frame>,
        exit: Channel<u32>,
        shown: bool,
    },
    Detach(u32),
    Shown(bool),
    Exit(u32),
    Resize {
        cols: u16,
        rows: u16,
        cell: Cell,
    },
    Theme(Theme),
    Key(KeyInput, Sender<Vec<u8>>),
    Text(String, Sender<Vec<u8>>),
    Paste(String, Sender<Vec<u8>>),
    Focus(bool),
    Pointer(Pointer),
    Scroll(isize),
    Copy(Sender<String>),
}

struct View {
    frames: Channel<Frame>,
    exit: Channel<u32>,
    shown: bool,
}

struct Engine {
    terminal: Terminal,
    builder: Builder,
    keys: key::Encoder,
    mouse: mouse::Encoder,
    gesture: Gesture,
    input: Sender<Vec<u8>>,
    view: Option<View>,
    cell: Cell,
    selection: Selection,
    title: String,
    clipboard: Option<String>,
    pressed: bool,
    selecting: bool,
    started: Instant,
    force: bool,
}

fn fault(error: ghostty_vt::Error) -> String {
    error.to_string()
}

pub fn spawn(cols: u16, rows: u16, input: Sender<Vec<u8>>) -> Result<Sender<Command>, String> {
    let (commands, queue) = mpsc::channel();
    let (ready, started) = mpsc::channel();

    thread::spawn(move || match Engine::new(cols, rows, input) {
        Ok(engine) => {
            let _ = ready.send(Ok(()));

            engine.run(&queue);
        }
        Err(error) => {
            let _ = ready.send(Err(error));
        }
    });

    started
        .recv()
        .map_err(|e| e.to_string())
        .and_then(|result| result)?;

    Ok(commands)
}

impl Engine {
    fn new(cols: u16, rows: u16, input: Sender<Vec<u8>>) -> Result<Self, String> {
        let mut terminal = Terminal::new(TerminalOptions {
            cols: cols.max(1),
            rows: rows.max(1),
            ..TerminalOptions::default()
        })
        .map_err(fault)?;

        // the C API starts with prompt redraw off, so a resize stacks the shell's redrawn prompt under the old one
        terminal.vt_write(b"\x1b]133;A;redraw=1\x07\x1b]133;C\x07");

        Ok(Self {
            terminal,
            builder: Builder::new().map_err(fault)?,
            keys: key::Encoder::new().map_err(fault)?,
            mouse: mouse::Encoder::new().map_err(fault)?,
            gesture: Gesture::new().map_err(fault)?,
            input,
            view: None,
            cell: Cell {
                width: 8.0,
                height: 16.0,
            },
            selection: Selection {
                fg: 0xff_ffff,
                bg: 0x44_4444,
            },
            title: String::new(),
            clipboard: None,
            pressed: false,
            selecting: false,
            started: Instant::now(),
            force: true,
        })
    }

    fn run(mut self, queue: &Receiver<Command>) {
        let mut due: Option<Instant> = None;
        let mut last = Instant::now() - FRAME;

        loop {
            let next = match due {
                Some(at) => {
                    match queue.recv_timeout(at.saturating_duration_since(Instant::now())) {
                        Ok(command) => Some(command),
                        Err(RecvTimeoutError::Timeout) => None,
                        Err(RecvTimeoutError::Disconnected) => break,
                    }
                }
                None => match queue.recv() {
                    Ok(command) => Some(command),
                    Err(_) => break,
                },
            };

            if let Some(command) = next {
                if self.handle(command) && due.is_none() {
                    due = Some((last + FRAME).max(Instant::now()));
                }
            }

            if due.is_some_and(|at| Instant::now() >= at) {
                due = None;
                last = Instant::now();
                self.publish();
            }
        }
    }

    fn handle(&mut self, command: Command) -> bool {
        match command {
            Command::Output(bytes) => {
                self.terminal.vt_write(&bytes);
                self.drain();
            }
            Command::Attach {
                frames,
                exit,
                shown,
            } => {
                self.view = Some(View {
                    frames,
                    exit,
                    shown,
                });
                self.force = true;
            }
            Command::Detach(channel) => {
                if self
                    .view
                    .as_ref()
                    .is_some_and(|view| view.frames.id() == channel)
                {
                    self.view = None;
                }

                return false;
            }
            Command::Shown(shown) => {
                if let Some(view) = &mut self.view {
                    view.shown = shown;
                }

                self.force = shown;
            }
            Command::Exit(code) => {
                if let Some(view) = &self.view {
                    let _ = view.exit.send(code);
                }

                return false;
            }
            Command::Resize { cols, rows, cell } => {
                self.cell = cell;

                let _ = self.terminal.resize(
                    cols.max(1),
                    rows.max(1),
                    pixels(cell.width),
                    pixels(cell.height),
                );
                self.drain();
                self.force = true;
            }
            Command::Theme(theme) => {
                self.theme(&theme);
                self.force = true;
            }
            Command::Key(input, reply) => {
                let bytes = self.key(&input).unwrap_or_default();

                self.send(&bytes);
                let _ = reply.send(bytes);
            }
            Command::Text(text, reply) => {
                let bytes = text.into_bytes();

                self.send(&bytes);
                let _ = reply.send(bytes);
            }
            Command::Paste(text, reply) => {
                let bytes = self.paste(text).unwrap_or_default();

                self.send(&bytes);
                let _ = reply.send(bytes);
            }
            Command::Focus(focused) => {
                if self.mode(Mode::FOCUS_EVENT) {
                    let event = if focused {
                        focus::Event::Gained
                    } else {
                        focus::Event::Lost
                    };
                    let mut buf = [0u8; 8];

                    if let Ok(written) = event.encode(&mut buf) {
                        self.write(buf[..written].to_vec());
                    }
                }

                return false;
            }
            Command::Pointer(pointer) => return self.pointer(pointer),
            Command::Scroll(lines) => return self.scroll(lines),
            Command::Copy(reply) => {
                let _ = reply.send(self.copy());
            }
        }

        true
    }

    fn mode(&self, mode: Mode) -> bool {
        self.terminal.mode(mode).unwrap_or(false)
    }

    fn write(&self, bytes: Vec<u8>) {
        if !bytes.is_empty() {
            let _ = self.input.send(bytes);
        }
    }

    fn send(&mut self, bytes: &[u8]) {
        if bytes.is_empty() {
            return;
        }

        self.write(bytes.to_vec());
        self.terminal.scroll_viewport(ScrollViewport::Bottom);
        let _ = self.terminal.set_selection(None);
    }

    fn drain(&mut self) {
        let events: Vec<Event> = self.terminal.events().collect();

        for event in events {
            match event {
                Event::PtyWrite(bytes) => self.write(bytes),
                Event::TitleChanged(title) => self.title = title,
                Event::ClipboardWrite(write) => {
                    self.clipboard = write
                        .contents
                        .into_iter()
                        .find(|content| content.mime.starts_with("text/"))
                        .and_then(|content| String::from_utf8(content.data).ok());
                }
                _ => {}
            }
        }
    }

    fn theme(&mut self, theme: &Theme) {
        let mut palette = Palette::default();

        for (slot, value) in palette.0.iter_mut().zip(&theme.ansi) {
            *slot = color(*value);
        }

        self.selection = Selection {
            fg: theme.selection_foreground,
            bg: theme.selection_background,
        };

        let _ = self
            .terminal
            .set_default_fg_color(Some(color(theme.foreground)))
            .and_then(|t| t.set_default_bg_color(Some(color(theme.background))))
            .and_then(|t| t.set_default_cursor_color(Some(color(theme.cursor))))
            .and_then(|t| t.set_default_color_palette(Some(palette)));
    }

    fn key(&mut self, input: &KeyInput) -> ghostty_vt::error::Result<Vec<u8>> {
        let event = input.event()?;
        let mut out = Vec::new();

        if input.releases() && self.terminal.kitty_keyboard_flags()?.is_empty() {
            return Ok(out);
        }

        self.keys.set_options_from_terminal(&self.terminal);
        self.keys.encode_to_vec(&event, &mut out)?;

        Ok(out)
    }

    fn paste(&self, text: String) -> ghostty_vt::error::Result<Vec<u8>> {
        let bracketed = self.mode(Mode::BRACKETED_PASTE);
        let mut data = text.into_bytes();
        let mut out = vec![0u8; data.len() + 16];
        let written = match paste::encode(&mut data, bracketed, &mut out) {
            Err(ghostty_vt::Error::OutOfSpace { required }) => {
                out.resize(required, 0);
                paste::encode(&mut data, bracketed, &mut out)?
            }
            other => other?,
        };

        out.truncate(written);

        Ok(out)
    }

    fn reports_mouse(&self, pointer: &Pointer) -> bool {
        !pointer.mods.shift() && self.terminal.is_mouse_tracking().unwrap_or(false)
    }

    fn point(&self, x: f64, y: f64) -> PointCoordinate {
        let cols = self.terminal.cols().unwrap_or(1);
        let rows = self.terminal.rows().unwrap_or(1);
        let column = (x / self.cell.width)
            .floor()
            .clamp(0.0, f64::from(cols - 1));
        let row = (y / self.cell.height)
            .floor()
            .clamp(0.0, f64::from(rows - 1));

        PointCoordinate {
            x: column as u16,
            y: row as u32,
        }
    }

    fn geometry(&self) -> Geometry {
        let cols = self.terminal.cols().unwrap_or(1);
        let rows = self.terminal.rows().unwrap_or(1);

        Geometry {
            columns: u32::from(cols),
            cell_width: pixels(self.cell.width),
            padding_left: 0,
            screen_height: u32::from(rows) * pixels(self.cell.height),
        }
    }

    fn surface(&self, x: f64, y: f64) -> (f64, f64) {
        (
            x / self.cell.width * f64::from(pixels(self.cell.width)),
            y / self.cell.height * f64::from(pixels(self.cell.height)),
        )
    }

    fn pointer(&mut self, pointer: Pointer) -> bool {
        if self.reports_mouse(&pointer) {
            self.report(&pointer);

            return false;
        }

        match pointer.kind {
            PointerKind::Down if pointer.button == Some(0) => self.press(&pointer),
            PointerKind::Move if self.selecting => self.drag(&pointer),
            PointerKind::Up if self.selecting => {
                self.selecting = false;

                let at = self.point(pointer.x, pointer.y);
                let grid = self.terminal.grid_ref(Point::Viewport(at)).ok();

                if let Ok(mut release) = ReleaseEvent::new() {
                    let _ = release.apply(&mut self.gesture, &self.terminal, grid);
                }

                false
            }
            _ => false,
        }
    }

    fn press(&mut self, pointer: &Pointer) -> bool {
        let at = self.point(pointer.x, pointer.y);
        let (x, y) = self.surface(pointer.x, pointer.y);
        let Ok(grid) = self.terminal.grid_ref(Point::Viewport(at)) else {
            return false;
        };
        let Ok(mut press) = PressEvent::new() else {
            return false;
        };

        self.selecting = true;

        let _ = press
            .set_position(x, y)
            .and_then(|p| p.set_time(self.started.elapsed()))
            .and_then(|p| p.set_repeat_interval(REPEAT_CLICK))
            .and_then(|p| p.set_repeat_distance(f64::from(pixels(self.cell.width))));

        let selection = press
            .apply(&mut self.gesture, &self.terminal, grid)
            .ok()
            .flatten();
        let _ = self.terminal.set_selection(selection.as_ref());

        true
    }

    fn drag(&mut self, pointer: &Pointer) -> bool {
        let at = self.point(pointer.x, pointer.y);
        let (x, y) = self.surface(pointer.x, pointer.y);
        let geometry = self.geometry();
        let Ok(grid) = self.terminal.grid_ref(Point::Viewport(at)) else {
            return false;
        };
        let Ok(mut drag) = DragEvent::new() else {
            return false;
        };

        let _ = drag.set_position(x, y);

        if let Ok(Some(selection)) = drag.apply(&mut self.gesture, &self.terminal, grid, geometry) {
            let _ = self.terminal.set_selection(Some(&selection));
        }

        true
    }

    fn report(&mut self, pointer: &Pointer) {
        match pointer.kind {
            PointerKind::Down => self.pressed = true,
            PointerKind::Up => self.pressed = false,
            PointerKind::Move => {}
        }

        let button = match (pointer.kind, pointer.button) {
            (PointerKind::Move, _) | (_, None) => None,
            (_, Some(0)) => Some(mouse::Button::Left),
            (_, Some(1)) => Some(mouse::Button::Middle),
            (_, Some(_)) => Some(mouse::Button::Right),
        };
        let action = match pointer.kind {
            PointerKind::Down => mouse::Action::Press,
            PointerKind::Up => mouse::Action::Release,
            PointerKind::Move => mouse::Action::Motion,
        };
        let (x, y) = self.surface(pointer.x, pointer.y);

        self.encode_mouse(action, button, pointer.mods.mods(), x, y);
    }

    fn encode_mouse(
        &mut self,
        action: mouse::Action,
        button: Option<mouse::Button>,
        mods: key::Mods,
        x: f64,
        y: f64,
    ) {
        let geometry = self.geometry();
        let cell_height = pixels(self.cell.height);
        let Ok(mut event) = mouse::Event::new() else {
            return;
        };

        self.mouse
            .set_options_from_terminal(&self.terminal)
            .set_any_button_pressed(self.pressed)
            .set_size(EncoderSize {
                screen_width: geometry.columns * geometry.cell_width,
                screen_height: geometry.screen_height,
                cell_width: geometry.cell_width,
                cell_height,
                padding_top: 0,
                padding_bottom: 0,
                padding_right: 0,
                padding_left: 0,
            });
        event
            .set_action(action)
            .set_button(button)
            .set_mods(mods)
            .set_position(mouse::Position {
                x: x.max(0.0) as f32,
                y: y.max(0.0) as f32,
            });

        let mut out = Vec::new();

        if self.mouse.encode_to_vec(&event, &mut out).is_ok() {
            self.write(out);
        }
    }

    fn scroll(&mut self, lines: isize) -> bool {
        if lines == 0 {
            return false;
        }

        let up = lines < 0;
        let count = lines.unsigned_abs();

        if self.terminal.is_mouse_tracking().unwrap_or(false) {
            let button = if up {
                mouse::Button::Four
            } else {
                mouse::Button::Five
            };

            for _ in 0..count {
                self.encode_mouse(
                    mouse::Action::Press,
                    Some(button),
                    key::Mods::empty(),
                    0.0,
                    0.0,
                );
            }

            return false;
        }

        let alternate = self.terminal.active_screen().ok() == Some(Screen::Alternate);

        if alternate && self.mode(Mode::ALT_SCROLL) {
            let arrow = if self.mode(Mode::DECCKM) {
                if up {
                    "\x1bOA"
                } else {
                    "\x1bOB"
                }
            } else if up {
                "\x1b[A"
            } else {
                "\x1b[B"
            };

            self.write(arrow.repeat(count).into_bytes());

            return false;
        }

        self.terminal.scroll_viewport(ScrollViewport::Delta(lines));

        true
    }

    fn copy(&self) -> String {
        let text = self
            .terminal
            .format_selection_alloc(
                FormatOptions::new()
                    .with_emit_format(ghostty_vt::fmt::Format::Plain)
                    .with_unwrap(true)
                    .with_trim(true),
            )
            .ok()
            .flatten()
            .map(|bytes| String::from_utf8_lossy(&bytes).into_owned())
            .unwrap_or_default();

        let _ = self.terminal.set_selection(None);

        text
    }

    fn publish(&mut self) {
        let Some(view) = self.view.as_ref().filter(|view| view.shown) else {
            return;
        };

        let extra = Extra {
            title: self.title.clone(),
            mouse: self.terminal.is_mouse_tracking().unwrap_or(false),
            alternate: self.terminal.active_screen().ok() == Some(Screen::Alternate),
            clipboard: self.clipboard.take(),
            selection: self.selection,
        };

        if let Ok(Some(frame)) = self.builder.build(&self.terminal, self.force, extra) {
            let _ = view.frames.send(frame);
        }

        self.force = false;
    }
}

fn pixels(size: f64) -> u32 {
    (size.round() as u32).max(1)
}
