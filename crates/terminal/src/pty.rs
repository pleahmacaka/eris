use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::Path;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::Mutex;
use std::thread::{self, JoinHandle};
use std::time::Duration;

use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Deserialize;
use tauri::ipc::Channel;
use tauri::{Manager, Runtime, State, Window};

use crate::engine::{self, Cell, Command, Theme};
use crate::frame::Frame;
use crate::input::{KeyInput, Pointer};
use crate::{serial, shells};

const READ_CHUNK: usize = 64 * 1024;
const REPLY: Duration = Duration::from_secs(1);

enum Device {
    Pty {
        master: Box<dyn MasterPty + Send>,
        killer: Box<dyn ChildKiller + Send + Sync>,
    },
    Serial(serial::Guard),
}

struct Session {
    window: String,
    device: Device,
    input: Sender<Vec<u8>>,
    engine: Sender<Command>,
}

#[derive(Default)]
pub struct Sessions {
    next: AtomicU32,
    open: Mutex<HashMap<u32, Session>>,
}

impl Sessions {
    fn take(&self, id: u32) -> Option<Session> {
        self.open.lock().unwrap().remove(&id)
    }

    fn engine(&self, id: u32) -> Option<Sender<Command>> {
        self.open
            .lock()
            .unwrap()
            .get(&id)
            .map(|session| session.engine.clone())
    }

    fn send(&self, id: u32, command: Command) {
        if let Some(engine) = self.engine(id) {
            let _ = engine.send(command);
        }
    }

    fn ask<T>(&self, id: u32, command: impl FnOnce(Sender<T>) -> Command) -> Option<T> {
        let engine = self.engine(id)?;
        let (reply, answer) = mpsc::channel();

        engine.send(command(reply)).ok()?;
        answer.recv_timeout(REPLY).ok()
    }

    pub fn hand_over(&self, ids: &[u32], label: &str) {
        let mut open = self.open.lock().unwrap();

        for id in ids {
            if let Some(session) = open.get_mut(id) {
                session.window = label.to_string();
            }
        }
    }

    pub fn close_window(&self, label: &str) {
        let closing: Vec<Session> = {
            let mut open = self.open.lock().unwrap();
            let ids: Vec<u32> = open
                .iter()
                .filter(|(_, session)| session.window == label)
                .map(|(id, _)| *id)
                .collect();

            ids.iter().filter_map(|id| open.remove(id)).collect()
        };

        for session in closing {
            close(session);
        }
    }
}

// ClosePseudoConsole can wait on conhost, so it never runs on the main thread
fn close(session: Session) {
    thread::spawn(move || match session.device {
        Device::Pty { mut killer, .. } => {
            let _ = killer.kill();
        }
        Device::Serial(guard) => drop(guard),
    });
}

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        rows: rows.max(1),
        cols: cols.max(1),
        pixel_width: 0,
        pixel_height: 0,
    }
}

fn feed(mut writer: Box<dyn Write + Send>) -> Sender<Vec<u8>> {
    let (input, queue) = mpsc::channel::<Vec<u8>>();

    thread::spawn(move || {
        for data in queue {
            if writer
                .write_all(&data)
                .and_then(|_| writer.flush())
                .is_err()
            {
                break;
            }
        }
    });

    input
}

fn pump(mut reader: Box<dyn Read + Send>, engine: Sender<Command>) -> JoinHandle<()> {
    thread::spawn(move || {
        let mut buffer = vec![0; READ_CHUNK];

        while let Ok(read) = reader.read(&mut buffer) {
            if read == 0
                || engine
                    .send(Command::Output(buffer[..read].to_vec()))
                    .is_err()
            {
                break;
            }
        }
    })
}

#[derive(Deserialize)]
pub struct Spawn {
    shell: String,
    cwd: Option<String>,
    cols: u16,
    rows: u16,
}

#[tauri::command(async)]
pub fn spawn<R: Runtime>(
    window: Window<R>,
    sessions: State<'_, Sessions>,
    spawn: Spawn,
) -> Result<u32, String> {
    if let Some(port) = serial::parse(&spawn.shell) {
        let opened = serial::open(port)?;
        let open = opened.guard.flag();
        let (id, engine, pumping) = register(
            &window,
            &sessions,
            Device::Serial(opened.guard),
            opened.reader,
            opened.writer,
            (spawn.cols, spawn.rows),
        )?;
        let app = window.app_handle().clone();

        thread::spawn(move || {
            let _ = pumping.join();
            let code = if open.load(Ordering::Relaxed) { 1 } else { 0 };

            finish(&app, id, &engine, code);
        });

        return Ok(id);
    }

    let shell = shells::find(&spawn.shell).ok_or("unknown shell")?;
    let cwd = spawn.cwd.filter(|dir| Path::new(dir).is_dir());
    let pair = native_pty_system()
        .openpty(size(spawn.cols, spawn.rows))
        .map_err(|e| e.to_string())?;

    let mut command = CommandBuilder::new(&shell.program);

    command.args(shell.args(cwd.is_some()));
    command.env("TERM_PROGRAM", "Atrix Terminal");
    command.env("COLORTERM", "truecolor");

    let home = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME"));

    if let Some(dir) = cwd.or_else(|| home.ok()) {
        command.cwd(dir);
    }

    let mut child = pair
        .slave
        .spawn_command(command)
        .map_err(|e| e.to_string())?;

    drop(pair.slave);

    let reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    let killer = child.clone_killer();
    let (id, engine, pumping) = register(
        &window,
        &sessions,
        Device::Pty {
            master: pair.master,
            killer,
        },
        reader,
        writer,
        (spawn.cols, spawn.rows),
    )?;
    let app = window.app_handle().clone();

    thread::spawn(move || {
        let code = child.wait().map(|status| status.exit_code()).unwrap_or(1);
        let gone = app.state::<Sessions>().take(id);

        drop(gone);

        let _ = pumping.join();

        finish(&app, id, &engine, code);
    });

    Ok(id)
}

fn register<R: Runtime>(
    window: &Window<R>,
    sessions: &Sessions,
    device: Device,
    reader: Box<dyn Read + Send>,
    writer: Box<dyn Write + Send>,
    (cols, rows): (u16, u16),
) -> Result<(u32, Sender<Command>, JoinHandle<()>), String> {
    let id = sessions.next.fetch_add(1, Ordering::Relaxed);
    let input = feed(writer);
    let engine = engine::spawn(cols, rows, input.clone())?;

    sessions.open.lock().unwrap().insert(
        id,
        Session {
            window: window.label().to_string(),
            device,
            input,
            engine: engine.clone(),
        },
    );

    Ok((id, engine.clone(), pump(reader, engine)))
}

fn finish<R: Runtime>(app: &tauri::AppHandle<R>, id: u32, engine: &Sender<Command>, code: u32) {
    drop(app.state::<Sessions>().take(id));

    let _ = engine.send(Command::Exit(code));
}

#[tauri::command]
pub fn attach<R: Runtime>(
    window: Window<R>,
    sessions: State<'_, Sessions>,
    id: u32,
    frames: Channel<Frame>,
    exit: Channel<u32>,
    shown: bool,
) -> Result<(), String> {
    let mut open = sessions.open.lock().unwrap();
    let session = open.get_mut(&id).ok_or("session ended")?;

    session.window = window.label().to_string();
    session
        .engine
        .send(Command::Attach {
            frames,
            exit,
            shown,
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn detach(sessions: State<'_, Sessions>, id: u32, channel: u32) {
    sessions.send(id, Command::Detach(channel));
}

#[tauri::command]
pub fn write(sessions: State<'_, Sessions>, id: u32, data: String) {
    if let Some(session) = sessions.open.lock().unwrap().get(&id) {
        let _ = session.input.send(data.into_bytes());
    }
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Input {
    Key(KeyInput),
    Text { text: String },
    Paste { text: String },
}

#[tauri::command(async)]
pub fn input(sessions: State<'_, Sessions>, id: u32, input: Input) -> String {
    let bytes = sessions
        .ask(id, |reply| match input {
            Input::Key(key) => Command::Key(key, reply),
            Input::Text { text } => Command::Text(text, reply),
            Input::Paste { text } => Command::Paste(text, reply),
        })
        .unwrap_or_default();

    String::from_utf8_lossy(&bytes).into_owned()
}

#[tauri::command]
pub fn resize(
    sessions: State<'_, Sessions>,
    id: u32,
    cols: u16,
    rows: u16,
    cell_width: f64,
    cell_height: f64,
) {
    let open = sessions.open.lock().unwrap();
    let Some(session) = open.get(&id) else {
        return;
    };

    if let Device::Pty { master, .. } = &session.device {
        let _ = master.resize(size(cols, rows));
    }

    let _ = session.engine.send(Command::Resize {
        cols,
        rows,
        cell: Cell {
            width: cell_width.max(1.0),
            height: cell_height.max(1.0),
        },
    });
}

#[tauri::command]
pub fn pointer(sessions: State<'_, Sessions>, id: u32, pointer: Pointer) {
    sessions.send(id, Command::Pointer(pointer));
}

#[tauri::command]
pub fn scroll(sessions: State<'_, Sessions>, id: u32, lines: isize) {
    sessions.send(id, Command::Scroll(lines));
}

#[tauri::command]
pub fn focus(sessions: State<'_, Sessions>, id: u32, focused: bool) {
    sessions.send(id, Command::Focus(focused));
}

#[tauri::command]
pub fn show(sessions: State<'_, Sessions>, id: u32, shown: bool) {
    sessions.send(id, Command::Shown(shown));
}

#[tauri::command]
pub fn theme(sessions: State<'_, Sessions>, id: u32, theme: Theme) {
    sessions.send(id, Command::Theme(theme));
}

#[tauri::command(async)]
pub fn copy(sessions: State<'_, Sessions>, id: u32) -> String {
    sessions.ask(id, Command::Copy).unwrap_or_default()
}

#[tauri::command]
pub fn kill(sessions: State<'_, Sessions>, id: u32) {
    if let Some(session) = sessions.take(id) {
        close(session);
    }
}
