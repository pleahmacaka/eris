mod browse;
pub mod commands;
mod net;
mod store;
mod wire;

use std::fs::File;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex, OnceLock};

use tauri::AppHandle;
use tokio::sync::watch;

use crate::error::Result;
use net::Net;
use store::Saved;

pub use net::mount;

struct Node {
    dir: PathBuf,
    app: AppHandle,
    saved: Mutex<Saved>,
    attention: AtomicBool,
    net: OnceLock<Net>,
    gate: Mutex<browse::Gate>,
    transfers: watch::Sender<usize>,
    _lock: File,
}

struct Transfer(Arc<Node>);

impl Node {
    fn transfer(self: &Arc<Self>) -> Transfer {
        self.transfers.send_modify(|active| *active += 1);

        Transfer(self.clone())
    }
}

impl Drop for Transfer {
    fn drop(&mut self) {
        self.0.transfers.send_modify(|active| *active -= 1);
    }
}

fn node(app: &AppHandle) -> Result<Arc<Node>> {
    static NODE: Mutex<Option<Arc<Node>>> = Mutex::new(None);

    let mut slot = NODE.lock().unwrap();

    if let Some(node) = slot.as_ref() {
        return Ok(node.clone());
    }

    let node = Arc::new(Node::load(app)?);

    *slot = Some(node.clone());

    Ok(node)
}

pub fn start(app: &AppHandle) {
    let _ = node(app);
}
