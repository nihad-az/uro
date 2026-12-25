//! The Spotify panel on Windows: reads and controls the Spotify desktop app through Windows' own media
//! controls (GlobalSystemMediaTransportControls, the same ones the volume flyout shows). Local only:
//! no Spotify account, no web API, nothing sent anywhere. Written against windows 0.62.2.

use uro_sys::b64 as base64;
use uro_sys::media::{installed, Now};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Media::MediaPlaybackAutoRepeatMode;
use windows::Storage::Streams::DataReader;
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

/// Windows counts time in 100-nanosecond steps; file times start in 1601.
const TICKS_PER_MS: i64 = 10_000;
const EPOCH_1601_TICKS: i64 = 116_444_736_000_000_000;

pub struct Media {
    mgr: Option<Manager>,
    art_key: String,
    art: String,
    art_tries: u8,
}

impl Media {
    /// Call on the thread that will use it (the media thread).
    pub fn new() -> Media {
        // WinRT needs COM on this thread; the multithreaded kind suits a background thread
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        Media {
            mgr: None,
            art_key: String::new(),
            art: String::new(),
            art_tries: 0,
        }
    }

    fn manager(&mut self) -> Option<Manager> {
        if self.mgr.is_none() {
            self.mgr = Manager::RequestAsync().and_then(|op| op.join()).ok();
        }
        self.mgr.clone()
    }

    /// Spotify's session among everything that plays (browsers, games...).
    fn session(&mut self) -> Option<Session> {
        let mgr = self.manager()?;
        let list = match mgr.GetSessions() {
            Ok(l) => l,
            Err(_) => {
                self.mgr = None; // ask Windows for a fresh manager next time
                return None;
            }
        };
        let n = list.Size().unwrap_or(0);
        (0..n).filter_map(|i| list.GetAt(i).ok()).find(|s| {
            s.SourceAppUserModelId()
                .map(|id| id.to_string().to_lowercase().contains("spotify"))
                .unwrap_or(false)
        })
    }

    pub fn snapshot(&mut self) -> Now {
        let Some(s) = self.session() else {
            return Now::empty(installed());
        };
        let mut now = Now {
            state: "on",
            ..Default::default()
        };
        if let Ok(p) = s.TryGetMediaPropertiesAsync().and_then(|op| op.join()) {
            now.title = p.Title().map(|h| h.to_string()).unwrap_or_default();
            now.artist = p.Artist().map(|h| h.to_string()).unwrap_or_default();
            now.album = p.AlbumTitle().map(|h| h.to_string()).unwrap_or_default();
            // the cover is read once per song (Spotify sometimes sets it a moment after the title, so a few tries)
            let key = now.key();
            if key != self.art_key {
                self.art_key = key;
                self.art.clear();
                self.art_tries = 0;
            }
            if self.art.is_empty() && self.art_tries < 5 {
                self.art_tries += 1;
                self.art = p.Thumbnail().ok().and_then(|r| read_picture(&r)).unwrap_or_default();
            }
            now.art = self.art.clone();
        }
        if let Ok(pi) = s.GetPlaybackInfo() {
            now.playing = pi.PlaybackStatus().map(|st| st == Status::Playing).unwrap_or(false);
            now.shuffle = pi.IsShuffleActive().and_then(|r| r.Value()).ok();
            now.repeat = pi.AutoRepeatMode().and_then(|r| r.Value()).ok().map(|m| match m {
                MediaPlaybackAutoRepeatMode::Track => "track",
                MediaPlaybackAutoRepeatMode::List => "list",
                _ => "none",
            });
            if let Ok(c) = pi.Controls() {
                now.can_seek = c.IsPlaybackPositionEnabled().unwrap_or(false);
                if !c.IsShuffleEnabled().unwrap_or(true) {
                    now.shuffle = None;
                }
                if !c.IsRepeatEnabled().unwrap_or(true) {
                    now.repeat = None;
                }
            }
        }
        if let Ok(t) = s.GetTimelineProperties() {
            now.pos = t.Position().map(|d| d.Duration / TICKS_PER_MS).unwrap_or(0);
            now.len = t.EndTime().map(|d| d.Duration / TICKS_PER_MS).unwrap_or(0);
            // when that position was true, so the window can keep counting while it plays
            now.pos_at = t
                .LastUpdatedTime()
                .map(|d| (d.UniversalTime - EPOCH_1601_TICKS) / TICKS_PER_MS)
                .unwrap_or_else(|_| uro_sys::media::unix_ms());
            if now.pos_at <= 0 {
                now.pos_at = uro_sys::media::unix_ms();
            }
        }
        if now.title.is_empty() && !now.playing {
            return Now::empty(true);
        }
        now
    }

    pub fn command(&mut self, action: &str, value: &str) -> Result<(), String> {
        let s = self.session().ok_or("Spotify isn't playing anything")?;
        let op = match action {
            "toggle" => s.TryTogglePlayPauseAsync(),
            "next" => s.TrySkipNextAsync(),
            "prev" => s.TrySkipPreviousAsync(),
            "shuffle" => s.TryChangeShuffleActiveAsync(value == "true"),
            "repeat" => s.TryChangeAutoRepeatModeAsync(match value {
                "track" => MediaPlaybackAutoRepeatMode::Track,
                "list" => MediaPlaybackAutoRepeatMode::List,
                _ => MediaPlaybackAutoRepeatMode::None,
            }),
            "seek" => {
                let ms: i64 = value.parse().map_err(|_| "bad position")?;
                s.TryChangePlaybackPositionAsync(ms.max(0) * TICKS_PER_MS)
            }
            _ => return Err("unknown action".into()),
        };
        match op.and_then(|o| o.join()) {
            Ok(true) => Ok(()),
            Ok(false) => Err("Spotify didn't take that".into()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// The cover picture as a data: URL (at most 3 MB).
fn read_picture(r: &windows::Storage::Streams::IRandomAccessStreamReference) -> Option<String> {
    let stream = r.OpenReadAsync().ok()?.join().ok()?;
    let size = stream.Size().ok()?;
    if size == 0 || size > 3_000_000 {
        return None;
    }
    let kind = stream.ContentType().map(|h| h.to_string()).unwrap_or_default();
    let input = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input).ok()?;
    let got = reader.LoadAsync(size as u32).ok()?.join().ok()?;
    let mut buf = vec![0u8; got as usize];
    reader.ReadBytes(&mut buf).ok()?;
    let mime = if kind.starts_with("image/") {
        kind
    } else if buf.starts_with(&[0x89, b'P', b'N', b'G']) {
        "image/png".into()
    } else {
        "image/jpeg".into()
    };
    Some(format!("data:{};base64,{}", mime, base64::encode(&buf)))
}
