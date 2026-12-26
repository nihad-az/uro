//! About this copy of Uro, and its switches: the overlay's data, closing to the tray, start with the computer, quitting.

use std::sync::atomic::Ordering;

use serde_json::{json, Value};
use tauri::{AppHandle, State};
use uro_sys::{autostart, install, media};

use crate::state::{blocking, Uro};

#[tauri::command]
pub(crate) async fn app_info(app: AppHandle, st: State<'_, Uro>) -> Result<Value, String> {
    let startup = blocking(|| Ok(autostart::is_enabled())).await?;
    Ok(json!({
        "version": app.package_info().version.to_string(),
        "os": if cfg!(windows) { "windows" } else { "linux" },
        "sep": std::path::MAIN_SEPARATOR.to_string(),
        "dataDir": st.data_dir,
        "docsDir": st.docs_dir,
        "overlayUrl": st.overlay.as_ref().map(|o| o.url()),
        "installKind": install::kind(),
        "startup": startup,
        "inTray": st.in_tray,
        "spotify": blocking(|| Ok(media::installed())).await?,
    }))
}

#[tauri::command]
pub(crate) async fn overlay_push(st: State<'_, Uro>, json: String) -> Result<(), String> {
    if let Some(o) = &st.overlay {
        o.push(&json);
    }
    Ok(())
}

#[tauri::command]
pub(crate) async fn set_prefs(st: State<'_, Uro>, close_to_tray: bool) -> Result<(), String> {
    st.close_to_tray.store(close_to_tray, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub(crate) async fn set_startup(on: bool) -> Result<bool, String> {
    blocking(move || autostart::set(on)).await
}

#[tauri::command]
pub(crate) async fn quit_now(app: AppHandle) -> Result<(), String> {
    app.exit(0);
    Ok(())
}
