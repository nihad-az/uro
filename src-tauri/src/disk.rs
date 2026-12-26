//! Files, in Uro's folders only (see uro-sys/src/files.rs).

use serde::Serialize;
use tauri::State;
use uro_sys::{b64 as base64, files};

use crate::state::{blocking, s, Uro};

#[derive(Serialize)]
pub(crate) struct Entry {
    name: String,
    mtime: f64,
}

#[tauri::command]
pub(crate) async fn fs_read(st: State<'_, Uro>, path: String) -> Result<Option<String>, String> {
    let p = st.guard.check(&path)?;
    blocking(move || files::read(&p).map_err(s)).await
}

#[tauri::command]
pub(crate) async fn fs_write(st: State<'_, Uro>, path: String, text: String) -> Result<(), String> {
    let p = st.guard.check(&path)?;
    blocking(move || files::write_atomic(&p, text.as_bytes()).map_err(s)).await
}

#[tauri::command]
pub(crate) async fn fs_write_b64(st: State<'_, Uro>, path: String, b64: String) -> Result<(), String> {
    let p = st.guard.check(&path)?;
    let bytes = base64::decode(&b64)?;
    blocking(move || files::write_atomic(&p, &bytes).map_err(s)).await
}

#[tauri::command]
pub(crate) async fn fs_remove(st: State<'_, Uro>, path: String) -> Result<(), String> {
    let p = st.guard.check(&path)?;
    blocking(move || files::remove(&p).map_err(s)).await
}

#[tauri::command]
pub(crate) async fn fs_list(st: State<'_, Uro>, dir: String) -> Result<Vec<Entry>, String> {
    let d = st.guard.check_dir(&dir)?;
    blocking(move || Ok(files::list(&d).map_err(s)?.into_iter().map(|(name, mtime)| Entry { name, mtime }).collect())).await
}

#[tauri::command]
pub(crate) async fn fs_copy(st: State<'_, Uro>, from: String, to: String) -> Result<(), String> {
    let (a, b) = (st.guard.check(&from)?, st.guard.check(&to)?);
    blocking(move || files::copy(&a, &b).map_err(s)).await
}
