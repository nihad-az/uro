//! Uro, the desktop app: a small Rust program around the system's own web view (WebView2 on Windows,
//! WebKitGTK on Linux). The window (src/renderer) and Uro's core (src/core) are the same web code as
//! before; this file gives them the computer:
//!   files (Uro's folders only), web requests, cached pictures, notifications, global hotkeys,
//!   the OBS overlay server, the tray, start with the computer, signed updates, and the Spotify panel.
//! The parts that need nothing but the standard library live in uro-sys (tested with `cargo test`).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
mod media_win;

use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::{Update, UpdaterExt};
use uro_sys::{autostart, b64 as base64, files, img, install, media, overlay};

const UA: &str = "Uro (DBD tracker by UroWesk; +https://urowesk.com)";

struct Uro {
    data_dir: PathBuf,
    docs_dir: PathBuf,
    guard: files::Guard,
    overlay: Option<overlay::Overlay>,
    http: ureq::Agent,
    in_tray: bool,
    has_tray: AtomicBool,
    close_to_tray: AtomicBool,
    told_tray: AtomicBool,
    quitting: AtomicBool,
    note_id: AtomicI32,
    note_urls: Mutex<HashMap<i32, String>>,
    update: Mutex<Option<Update>>,
    ready: Mutex<Option<(Update, Vec<u8>)>>,
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

fn s<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

/// Runs slow work (disk, network) off the window's thread.
async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(s)?
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Quitting: the window saves first (it answers with quit_now); if it can't, Uro quits anyway after 3 seconds.
fn request_quit(app: &AppHandle) {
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

/* ---------------- app info ---------------- */

#[tauri::command]
async fn app_info(app: AppHandle, st: State<'_, Uro>) -> Result<Value, String> {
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

/* ---------------- the Spotify panel (see uro-sys/src/media.rs and media_win.rs) ----------------
One background thread looks at Spotify every second while the panel is on screen (the window tells
it when), and sends "uro-media" to the window when something changed. Buttons go to the same thread. */

enum MediaMsg {
    Watch(bool),
    Cmd(String, String),
}
static MEDIA: OnceLock<Mutex<Sender<MediaMsg>>> = OnceLock::new();

fn media_json(n: &media::Now) -> Value {
    json!({
        "state": n.state, "title": n.title, "artist": n.artist, "album": n.album, "playing": n.playing,
        "pos": n.pos, "len": n.len, "posAt": n.pos_at, "shuffle": n.shuffle, "repeat": n.repeat,
        "canSeek": n.can_seek, "volume": n.volume, "art": n.art,
    })
}

/// Linux's reader has no state; Windows keeps its media manager and the current cover.
#[cfg(windows)]
use media_win::Media as Player;
#[cfg(not(windows))]
struct Player;
#[cfg(not(windows))]
impl Player {
    fn new() -> Player {
        Player
    }
    fn snapshot(&mut self) -> media::Now {
        media::linux::snapshot()
    }
    fn command(&mut self, action: &str, value: &str) -> Result<(), String> {
        let tid = if action == "seek" { media::linux::track_id() } else { String::new() };
        media::linux::command(action, value, &tid)
    }
}

fn media_thread(app: AppHandle) -> Sender<MediaMsg> {
    let (tx, rx) = channel::<MediaMsg>();
    std::thread::spawn(move || {
        let mut player = Player::new();
        let mut watching = false;
        let mut last: Option<media::Now> = None;
        let look = |player: &mut Player, last: &mut Option<media::Now>, force: bool| {
            let n = player.snapshot();
            if force || last.as_ref() != Some(&n) {
                let _ = app.emit("uro-media", media_json(&n));
                *last = Some(n);
            }
        };
        loop {
            let wait = if watching { Duration::from_millis(1000) } else { Duration::from_secs(3600) };
            match rx.recv_timeout(wait) {
                Ok(MediaMsg::Watch(on)) => {
                    watching = on;
                    if on {
                        look(&mut player, &mut last, true);
                    }
                }
                Ok(MediaMsg::Cmd(action, value)) => {
                    if let Err(e) = player.command(&action, &value) {
                        let _ = app.emit("uro-media-error", e);
                    }
                    if action == "volume" {
                        continue; // a dragged slider sends many: no waiting, the next look shows it
                    }
                    std::thread::sleep(Duration::from_millis(250)); // let Spotify catch up, then show it
                    look(&mut player, &mut last, false);
                }
                Err(RecvTimeoutError::Timeout) => {
                    if watching {
                        look(&mut player, &mut last, false);
                    }
                }
                Err(RecvTimeoutError::Disconnected) => return,
            }
        }
    });
    tx
}

fn media_send(app: &AppHandle, msg: MediaMsg) -> Result<(), String> {
    let tx = MEDIA.get_or_init(|| Mutex::new(media_thread(app.clone())));
    lock(tx).send(msg).map_err(s)
}

/// The window says whether the Spotify panel is on screen (looked at every second only then).
#[tauri::command]
async fn media_watch(app: AppHandle, on: bool) -> Result<(), String> {
    media_send(&app, MediaMsg::Watch(on))
}

/// A Spotify button: toggle, next, prev, shuffle (value "true"/"false"), repeat ("none"/"list"/"track"), seek (ms), volume (0-100).
#[tauri::command]
async fn media_cmd(app: AppHandle, action: String, value: Option<String>) -> Result<(), String> {
    if !["toggle", "next", "prev", "shuffle", "repeat", "seek", "volume"].contains(&action.as_str()) {
        return Err("unknown action".into());
    }
    media_send(&app, MediaMsg::Cmd(action, value.unwrap_or_default()))
}

/// "Open Spotify": starts (or brings up) the Spotify app.
#[tauri::command]
async fn media_open(app: AppHandle) -> Result<(), String> {
    #[cfg(windows)]
    {
        app.opener().open_url("spotify:", None::<&str>).map_err(s)
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        blocking(media::linux::open).await
    }
}

/// The panel's search box: opens the search in the Spotify app.
#[tauri::command]
async fn media_search(app: AppHandle, query: String) -> Result<(), String> {
    let link = media::search_link(&query).ok_or("Type something to search for")?;
    #[cfg(windows)]
    {
        app.opener().open_url(link, None::<&str>).map_err(s)
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        blocking(move || media::linux::open_link(&link)).await
    }
}

/* ---------------- files (Uro's folders only, see uro-sys/src/files.rs) ---------------- */

#[derive(Serialize)]
struct Entry {
    name: String,
    mtime: f64,
}

#[tauri::command]
async fn fs_read(st: State<'_, Uro>, path: String) -> Result<Option<String>, String> {
    let p = st.guard.check(&path)?;
    blocking(move || files::read(&p).map_err(s)).await
}

#[tauri::command]
async fn fs_write(st: State<'_, Uro>, path: String, text: String) -> Result<(), String> {
    let p = st.guard.check(&path)?;
    blocking(move || files::write_atomic(&p, text.as_bytes()).map_err(s)).await
}

#[tauri::command]
async fn fs_write_b64(st: State<'_, Uro>, path: String, b64: String) -> Result<(), String> {
    let p = st.guard.check(&path)?;
    let bytes = base64::decode(&b64)?;
    blocking(move || files::write_atomic(&p, &bytes).map_err(s)).await
}

#[tauri::command]
async fn fs_remove(st: State<'_, Uro>, path: String) -> Result<(), String> {
    let p = st.guard.check(&path)?;
    blocking(move || files::remove(&p).map_err(s)).await
}

#[tauri::command]
async fn fs_list(st: State<'_, Uro>, dir: String) -> Result<Vec<Entry>, String> {
    let d = st.guard.check_dir(&dir)?;
    blocking(move || Ok(files::list(&d).map_err(s)?.into_iter().map(|(name, mtime)| Entry { name, mtime }).collect())).await
}

#[tauri::command]
async fn fs_copy(st: State<'_, Uro>, from: String, to: String) -> Result<(), String> {
    let (a, b) = (st.guard.check(&from)?, st.guard.check(&to)?);
    blocking(move || files::copy(&a, &b).map_err(s)).await
}

/* ---------------- the web (codes, queues, Steam, game data, UroWesk's channels) ---------------- */

#[derive(Serialize)]
struct HttpResp {
    status: u16,
    body: String,
    /// seconds a busy site asked to wait
    retry_after: Option<u64>,
}

#[tauri::command]
async fn http(
    st: State<'_, Uro>,
    url: String,
    method: String,
    headers: HashMap<String, String>,
    body: Option<String>,
    timeout_ms: Option<u64>,
) -> Result<HttpResp, String> {
    if !url.starts_with("https://") {
        return Err("Uro only fetches https:// addresses.".into());
    }
    let agent = st.http.clone();
    blocking(move || {
        let ms = timeout_ms.unwrap_or(20_000).clamp(1_000, 60_000);
        let mut req = agent.request(&method.to_uppercase(), &url).timeout(Duration::from_millis(ms));
        for (k, v) in &headers {
            req = req.set(k, v);
        }
        let res = match &body {
            Some(b) => req.send_string(b),
            None => req.call(),
        };
        let resp = match res {
            Ok(r) => r,
            Err(ureq::Error::Status(_, r)) => r, // 4xx/5xx: the window reads the status
            Err(e) => return Err(format!("fetch failed: {e}")),
        };
        let status = resp.status();
        let retry_after = resp.header("retry-after").and_then(|v| v.trim().parse().ok());
        let mut buf = Vec::new();
        resp.into_reader().take(20 * 1024 * 1024).read_to_end(&mut buf).map_err(s)?;
        Ok(HttpResp {
            status,
            body: String::from_utf8_lossy(&buf).into_owned(),
            retry_after,
        })
    })
    .await
}

/// A cached picture (portrait or icon) as a data: URL. Not cached yet and a url given: downloads it,
/// keeps it only if it's a real PNG/JPEG/WebP no bigger than `max` bytes.
#[tauri::command]
async fn image(st: State<'_, Uro>, path: String, url: Option<String>, max: Option<u64>) -> Result<Option<String>, String> {
    let p = st.guard.check(&path)?;
    let agent = st.http.clone();
    blocking(move || {
        if let Ok(b) = std::fs::read(&p) {
            if let Some(u) = img::data_url(&b) {
                return Ok(Some(u));
            }
        }
        let Some(url) = url.filter(|u| u.starts_with("https://")) else {
            return Ok(None);
        };
        let max = max.unwrap_or(2_000_000).min(10_000_000);
        let Ok(resp) = agent.get(&url).set("User-Agent", UA).timeout(Duration::from_secs(20)).call() else {
            return Ok(None);
        };
        let mut buf = Vec::new();
        if resp.into_reader().take(max + 1).read_to_end(&mut buf).is_err() || buf.len() as u64 > max {
            return Ok(None);
        }
        match img::data_url(&buf) {
            Some(u) => {
                files::write_atomic(&p, &buf).map_err(s)?;
                Ok(Some(u))
            }
            None => Ok(None),
        }
    })
    .await
}

/* ---------------- notifications, hotkeys, links, clipboard, file picker ---------------- */

#[tauri::command]
async fn notify(app: AppHandle, st: State<'_, Uro>, title: String, body: String, url: Option<String>) -> Result<(), String> {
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
async fn set_hotkeys(app: AppHandle, keys: Vec<String>) -> Result<Vec<String>, String> {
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
async fn copy_text(app: AppHandle, text: String) -> Result<(), String> {
    app.clipboard().write_text(text).map_err(s)
}

#[tauri::command]
async fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("only https links".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(s)
}

#[tauri::command]
async fn reveal(app: AppHandle, st: State<'_, Uro>, path: String) -> Result<(), String> {
    let p = st.guard.check(&path)?;
    app.opener().reveal_item_in_dir(p).map_err(s)
}

#[tauri::command]
async fn open_folder(app: AppHandle, st: State<'_, Uro>, path: String) -> Result<(), String> {
    let p = st.guard.check_dir(&path)?;
    std::fs::create_dir_all(&p).map_err(s)?;
    app.opener().open_path(p.to_string_lossy().into_owned(), None::<&str>).map_err(s)
}

/// "Restore logs from a backup": the file picker. The picked file may then be read.
#[tauri::command]
async fn pick_backup(app: AppHandle, st: State<'_, Uro>, dir: String) -> Result<Option<String>, String> {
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

/* ---------------- OBS overlay, tray, start with the computer ---------------- */

#[tauri::command]
async fn overlay_push(st: State<'_, Uro>, json: String) -> Result<(), String> {
    if let Some(o) = &st.overlay {
        o.push(&json);
    }
    Ok(())
}

#[tauri::command]
async fn set_prefs(st: State<'_, Uro>, close_to_tray: bool) -> Result<(), String> {
    st.close_to_tray.store(close_to_tray, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
async fn set_startup(on: bool) -> Result<bool, String> {
    blocking(move || autostart::set(on)).await
}

#[tauri::command]
async fn quit_now(app: AppHandle) -> Result<(), String> {
    app.exit(0);
    Ok(())
}

/* ---------------- updates (signed, from GitHub releases: latest.json) ---------------- */

#[tauri::command]
async fn update_check(app: AppHandle, st: State<'_, Uro>) -> Result<Option<Value>, String> {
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
async fn update_download(app: AppHandle, st: State<'_, Uro>) -> Result<(), String> {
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
async fn update_install(app: AppHandle, st: State<'_, Uro>) -> Result<(), String> {
    let Some((u, bytes)) = lock(&st.ready).take() else {
        return Err("The update isn't downloaded yet.".into());
    };
    st.quitting.store(true, Ordering::SeqCst);
    u.install(bytes).map_err(s)?;
    app.restart();
}

/* ---------------- start ---------------- */

fn overlay_files() -> Vec<overlay::File> {
    const JS: &str = "text/javascript; charset=utf-8";
    vec![
        overlay::File {
            path: "/overlay",
            kind: "text/html; charset=utf-8",
            body: include_bytes!("../../src/overlay/index.html"),
        },
        overlay::File {
            path: "/shared/roster.js",
            kind: JS,
            body: include_bytes!("../../src/shared/roster.js"),
        },
        overlay::File {
            path: "/shared/logic.js",
            kind: JS,
            body: include_bytes!("../../src/shared/logic.js"),
        },
        overlay::File {
            path: "/shared/themes.js",
            kind: JS,
            body: include_bytes!("../../src/shared/themes.js"),
        },
    ]
}

fn make_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Uro", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Uro", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut tray = TrayIconBuilder::with_id("uro")
        .tooltip("Uro")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id().0.as_str() {
            "open" => show_main(app),
            "quit" => request_quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = e
            {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

fn main() {
    // started by Windows / the desktop at login: stay in the tray
    let in_tray = std::env::args().any(|a| a == "--tray");
    tauri::Builder::default()
        // a second Uro (double-clicked again, or started at login while open) just shows the first one
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(move |app| {
            let handle = app.handle().clone();
            // the same folders the Electron version used, so everything carries over:
            // %APPDATA%\Uro on Windows, ~/.config/Uro on Linux; backups in Documents › Uro Backups
            let data_dir = app.path().config_dir()?.join("Uro");
            let docs_dir = app.path().document_dir().or_else(|_| app.path().home_dir())?;
            std::fs::create_dir_all(&data_dir)?;
            let overlay = overlay::Overlay::start(47821, 10, overlay_files(), data_dir.join("portraits")).ok();
            let http = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(10)).user_agent(UA).build();
            app.manage(Uro {
                guard: files::Guard::new(vec![data_dir.clone(), docs_dir.join("Uro Backups")]),
                data_dir,
                docs_dir,
                overlay,
                http,
                in_tray,
                has_tray: AtomicBool::new(false),
                close_to_tray: AtomicBool::new(true),
                told_tray: AtomicBool::new(false),
                quitting: AtomicBool::new(false),
                note_id: AtomicI32::new(1),
                note_urls: Mutex::new(HashMap::new()),
                update: Mutex::new(None),
                ready: Mutex::new(None),
            });
            // clicking a notification opens its video / stream, or else Uro
            let h = handle.clone();
            let _ = app.notification().on_action(move |a| {
                if a.action_id() != "tap" {
                    return;
                }
                let url = a.notification().map(|n| n.id()).and_then(|id| {
                    let st = h.state::<Uro>();
                    let found = lock(&st.note_urls).get(&id).cloned();
                    found
                });
                match url {
                    Some(u) => {
                        let _ = h.opener().open_url(u, None::<&str>);
                    }
                    None => show_main(&h),
                }
            });
            let has_tray = make_tray(&handle).is_ok(); // some Linux desktops have no tray
            app.state::<Uro>().has_tray.store(has_tray, Ordering::SeqCst);
            if !in_tray || !has_tray {
                show_main(&handle);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                let Some(st) = app.try_state::<Uro>() else { return };
                if st.quitting.load(Ordering::SeqCst) {
                    return;
                }
                api.prevent_close();
                if st.close_to_tray.load(Ordering::SeqCst) && st.has_tray.load(Ordering::SeqCst) {
                    // closing keeps Uro running in the tray, so hotkeys, alerts and the overlay keep working
                    let _ = window.hide();
                    if !st.told_tray.swap(true, Ordering::SeqCst) {
                        let _ = app
                            .notification()
                            .builder()
                            .title("Uro is still running")
                            .body("It's in the tray, so your hotkeys, alerts and the OBS overlay keep working. Right-click the tray icon to quit.")
                            .show();
                    }
                } else {
                    request_quit(app);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            fs_read,
            fs_write,
            fs_write_b64,
            fs_remove,
            fs_list,
            fs_copy,
            http,
            image,
            notify,
            set_hotkeys,
            copy_text,
            open_url,
            reveal,
            open_folder,
            pick_backup,
            overlay_push,
            set_prefs,
            set_startup,
            quit_now,
            update_check,
            update_download,
            update_install,
            media_watch,
            media_cmd,
            media_open,
            media_search
        ])
        .run(tauri::generate_context!())
        .expect("error while running Uro");
}
