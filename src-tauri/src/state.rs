//! What Uro keeps while it runs, and the small helpers every other file uses.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::Update;
use uro_sys::{files, overlay};

pub(crate) const UA: &str = "Uro (DBD tracker by UroWesk; +https://urowesk.com)";

pub(crate) struct Uro {
    pub(crate) data_dir: PathBuf,
    pub(crate) docs_dir: PathBuf,
    pub(crate) guard: files::Guard,
    pub(crate) overlay: Option<overlay::Overlay>,
    pub(crate) http: ureq::Agent,
    pub(crate) in_tray: bool,
    pub(crate) has_tray: AtomicBool,
    pub(crate) close_to_tray: AtomicBool,
    pub(crate) told_tray: AtomicBool,
    pub(crate) quitting: AtomicBool,
    pub(crate) note_id: AtomicI32,
    pub(crate) note_urls: Mutex<HashMap<i32, String>>,
    pub(crate) update: Mutex<Option<Update>>,
    pub(crate) ready: Mutex<Option<(Update, Vec<u8>)>>,
}

pub(crate) fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

pub(crate) fn s<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

/// Runs slow work (disk, network) off the window's thread.
pub(crate) async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(s)?
}

pub(crate) fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Quitting: the window saves first (it answers with quit_now); if it can't, Uro quits anyway after 3 seconds.
pub(crate) fn request_quit(app: &AppHandle) {
    if let Some(st) = app.try_state::<Uro>() {
        st.quitting.store(true, Ordering::SeqCst);
    }
    let _ = app.emit("uro-before-quit", ());
    let h = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(3));
        h.exit(0);
    });
}
