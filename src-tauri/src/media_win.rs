//! The Spotify panel on Windows: reads and controls the Spotify desktop app through Windows' own media
//! controls (GlobalSystemMediaTransportControls, the same ones the volume flyout shows). Local only:
//! no Spotify account, no web API, nothing sent anywhere. Written against windows 0.62.2.
//! The volume is Spotify's own slider in Windows' volume mixer, so games and voice chat keep theirs.

use uro_sys::b64 as base64;
use uro_sys::media::{installed, percent, Now};
use windows::core::{Interface, PWSTR};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Media::MediaPlaybackAutoRepeatMode;
use windows::Storage::Streams::DataReader;
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::Media::Audio::{
    eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};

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
            // the cover is read a few times when a song starts: Spotify sets it a moment after the title, and
            // until then there may be none, or a stand-in picture with only its logo. The last one read stays.
            let key = now.key();
            if key != self.art_key {
                self.art_key = key;
                self.art.clear();
                self.art_tries = 0;
            }
            if self.art_tries < 6 {
                self.art_tries += 1;
                if let Some(pic) = p.Thumbnail().ok().and_then(|r| read_picture(&r)) {
                    self.art = pic;
                }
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
        now.volume = mixer_volumes().first().and_then(level);
        now
    }

    pub fn command(&mut self, action: &str, value: &str) -> Result<(), String> {
        if action == "volume" {
            return set_volume(percent(value)?);
        }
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

/// Spotify's sliders in the volume mixer: one for each speaker or headset it has played on.
fn mixer_volumes() -> Vec<ISimpleAudioVolume> {
    let mut out = Vec::new();
    unsafe {
        let Ok(all) = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL) else {
            return out;
        };
        let Ok(devices) = all.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) else {
            return out;
        };
        for d in 0..devices.GetCount().unwrap_or(0) {
            let sessions = devices
                .Item(d)
                .and_then(|dev| dev.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None))
                .and_then(|m| m.GetSessionEnumerator());
            let Ok(sessions) = sessions else { continue };
            for i in 0..sessions.GetCount().unwrap_or(0) {
                let Ok(c) = sessions.GetSession(i).and_then(|c| c.cast::<IAudioSessionControl2>()) else {
                    continue;
                };
                if c.GetProcessId().map(is_spotify).unwrap_or(false) {
                    if let Ok(v) = c.cast::<ISimpleAudioVolume>() {
                        out.push(v);
                    }
                }
            }
        }
    }
    out
}

/// Is this program Spotify.exe?
fn is_spotify(pid: u32) -> bool {
    if pid == 0 {
        return false; // Windows' own sounds
    }
    unsafe {
        let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return false;
        };
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(h);
        ok && String::from_utf16_lossy(&buf[..len as usize]).to_lowercase().ends_with("\\spotify.exe")
    }
}

/// 0 to 100; muted counts as 0.
fn level(v: &ISimpleAudioVolume) -> Option<i32> {
    unsafe {
        if v.GetMute().map(|m| m.as_bool()).unwrap_or(false) {
            return Some(0);
        }
        v.GetMasterVolume().ok().map(|x| (x * 100.0).round() as i32)
    }
}

fn set_volume(pct: i32) -> Result<(), String> {
    let all = mixer_volumes();
    if all.is_empty() {
        return Err("Play something in Spotify first".into());
    }
    for v in all {
        unsafe {
            v.SetMasterVolume(pct as f32 / 100.0, std::ptr::null()).map_err(|e| e.to_string())?;
            if pct > 0 {
                let _ = v.SetMute(false, std::ptr::null()); // moving the slider up also unmutes
            }
        }
    }
    Ok(())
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
