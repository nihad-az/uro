//! The Spotify panel (see uro-sys/src/media.rs and media_win.rs). One background thread looks at
//! Spotify every second while the panel is on screen (the window tells it when), and sends
//! "uro-media" to the window when something changed. Buttons go to the same thread.

use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
#[cfg(windows)]
use tauri_plugin_opener::OpenerExt;
use uro_sys::media;

#[cfg(not(windows))]
use crate::state::blocking;
use crate::state::{lock, s};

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
use crate::media_win::Media as Player;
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
pub(crate) async fn media_watch(app: AppHandle, on: bool) -> Result<(), String> {
    media_send(&app, MediaMsg::Watch(on))
}

/// A Spotify button: toggle, next, prev, shuffle (value "true"/"false"), repeat ("none"/"list"/"track"), seek (ms), volume (0-100).
#[tauri::command]
pub(crate) async fn media_cmd(app: AppHandle, action: String, value: Option<String>) -> Result<(), String> {
    if !["toggle", "next", "prev", "shuffle", "repeat", "seek", "volume"].contains(&action.as_str()) {
        return Err("unknown action".into());
    }
    media_send(&app, MediaMsg::Cmd(action, value.unwrap_or_default()))
}

/// "Open Spotify": starts (or brings up) the Spotify app.
#[tauri::command]
pub(crate) async fn media_open(app: AppHandle) -> Result<(), String> {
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
pub(crate) async fn media_search(app: AppHandle, query: String) -> Result<(), String> {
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
