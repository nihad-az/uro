//! Updates: signed, from GitHub releases (latest.json).

use std::sync::atomic::Ordering;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::UpdaterExt;

use crate::state::{lock, s, Uro};

#[tauri::command]
pub(crate) async fn update_check(app: AppHandle, st: State<'_, Uro>) -> Result<Option<Value>, String> {
    let updater = app.updater().map_err(s)?;
    match updater.check().await.map_err(s)? {
        Some(u) => {
            let info = json!({ "version": u.version.clone(), "notes": u.body.clone() });
            *lock(&st.update) = Some(u);
            Ok(Some(info))
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub(crate) async fn update_download(app: AppHandle, st: State<'_, Uro>) -> Result<(), String> {
    let Some(u) = lock(&st.update).clone() else {
        return Err("No update to download.".into());
    };
    let (mut got, mut last) = (0u64, u64::MAX);
    let h = app.clone();
    let bytes = u
        .download(
            move |n, total| {
                got += n as u64;
                if let Some(t) = total.filter(|t| *t > 0) {
                    let pct = (got * 100 / t).min(100);
                    if pct != last {
                        last = pct;
                        let _ = h.emit("uro-update-progress", pct);
                    }
                }
            },
            || {},
        )
        .await
        .map_err(s)?;
    *lock(&st.ready) = Some((u, bytes));
    Ok(())
}

/// Installs the downloaded update. Windows: Uro closes and the installer takes over (and starts Uro
/// again). Linux AppImage: the file is replaced, then Uro restarts.
#[tauri::command]
pub(crate) async fn update_install(app: AppHandle, st: State<'_, Uro>) -> Result<(), String> {
    let Some((u, bytes)) = lock(&st.ready).take() else {
        return Err("The update isn't downloaded yet.".into());
    };
    st.quitting.store(true, Ordering::SeqCst);
    u.install(bytes).map_err(s)?;
    app.restart();
}
