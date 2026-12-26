//! The desktop: notifications, global hotkeys, the clipboard, links, folders and the file picker.

use std::path::Path;
use std::sync::atomic::Ordering;

use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use uro_sys::b64 as base64;

use crate::state::{blocking, lock, s, Uro};

#[tauri::command]
pub(crate) async fn notify(app: AppHandle, st: State<'_, Uro>, title: String, body: String, url: Option<String>) -> Result<(), String> {
    let id = st.note_id.fetch_add(1, Ordering::Relaxed);
    if let Some(u) = url.filter(|u| u.starts_with("https://")) {
        let mut urls = lock(&st.note_urls);
        if urls.len() > 50 {
            urls.clear();
        }
        urls.insert(id, u); // clicking the notification opens the video / stream
    }
    app.notification().builder().id(id).title(title).body(body).show().map_err(s)
}

/// Registers Uro's global hotkeys ("CommandOrControl+Alt+4", "CommandOrControl+Alt+num4", ...);
/// a press is sent to the window as "uro-hotkey". Returns the ones another program already uses.
#[tauri::command]
pub(crate) async fn set_hotkeys(app: AppHandle, keys: Vec<String>) -> Result<Vec<String>, String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let mut failed = vec![];
    for k in keys {
        let name = k.clone();
        let r = gs.on_shortcut(k.as_str(), move |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let _ = app.emit("uro-hotkey", name.clone());
            }
        });
        if r.is_err() {
            failed.push(k);
        }
    }
    Ok(failed)
}

#[tauri::command]
pub(crate) async fn copy_text(app: AppHandle, text: String) -> Result<(), String> {
    app.clipboard().write_text(text).map_err(s)
}

/// The streak picture (a PNG the window drew): to the clipboard...
#[tauri::command]
pub(crate) async fn copy_picture(app: AppHandle, png: String) -> Result<(), String> {
    let img = tauri::image::Image::from_bytes(&picture(&png)?).map_err(s)?.to_owned();
    app.clipboard().write_image(&img).map_err(s)
}

/// ...or to a file of the player's choosing. Returns false when they close the window that asks where.
#[tauri::command]
pub(crate) async fn save_picture(app: AppHandle, name: String, png: String) -> Result<bool, String> {
    let bytes = picture(&png)?;
    let mut d = app
        .dialog()
        .file()
        .set_title("Save the picture")
        .set_file_name(&name)
        .add_filter("Picture", &["png"]);
    if let Ok(dir) = app.path().picture_dir() {
        d = d.set_directory(dir);
    }
    let (tx, rx) = std::sync::mpsc::channel();
    d.save_file(move |p| {
        let _ = tx.send(p);
    });
    let picked = blocking(move || Ok(rx.recv().ok().flatten())).await?;
    let Some(fp) = picked else { return Ok(false) };
    let mut path = fp.into_path().map_err(s)?;
    if !path.extension().is_some_and(|e| e.eq_ignore_ascii_case("png")) {
        path.as_mut_os_string().push(".png");
    }
    std::fs::write(path, bytes).map_err(s)?;
    Ok(true)
}

/// Only a real PNG of a sensible size gets through.
fn picture(b64: &str) -> Result<Vec<u8>, String> {
    let bytes = base64::decode(b64)?;
    if bytes.len() > 10_000_000 || !bytes.starts_with(b"\x89PNG") {
        return Err("not a picture".into());
    }
    Ok(bytes)
}

#[tauri::command]
pub(crate) async fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("only https links".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(s)
}

#[tauri::command]
pub(crate) async fn reveal(app: AppHandle, st: State<'_, Uro>, path: String) -> Result<(), String> {
    let p = st.guard.check(&path)?;
    app.opener().reveal_item_in_dir(p).map_err(s)
}

#[tauri::command]
pub(crate) async fn open_folder(app: AppHandle, st: State<'_, Uro>, path: String) -> Result<(), String> {
    let p = st.guard.check_dir(&path)?;
    std::fs::create_dir_all(&p).map_err(s)?;
    app.opener().open_path(p.to_string_lossy().into_owned(), None::<&str>).map_err(s)
}

/// "Restore logs from a backup": the file picker. The picked file may then be read.
#[tauri::command]
pub(crate) async fn pick_backup(app: AppHandle, st: State<'_, Uro>, dir: String) -> Result<Option<String>, String> {
    let mut d = app.dialog().file().set_title("Restore logs from a backup").add_filter("Uro backups", &["json"]);
    if Path::new(&dir).is_dir() {
        d = d.set_directory(&dir);
    }
    let (tx, rx) = std::sync::mpsc::channel();
    d.pick_file(move |p| {
        let _ = tx.send(p);
    });
    let picked = blocking(move || Ok(rx.recv().ok().flatten())).await?;
    let Some(fp) = picked else { return Ok(None) };
    let path = fp.into_path().map_err(s)?;
    st.guard.allow_picked(path.clone());
    Ok(Some(path.to_string_lossy().into_owned()))
}
