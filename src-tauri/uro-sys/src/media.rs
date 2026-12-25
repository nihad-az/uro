//! The Spotify panel's data: what the Spotify desktop app is playing, read from the computer's own
//! media controls. No Spotify account, no web API, nothing sent anywhere.
//!   Windows: the system media controls (the same ones the volume flyout shows) - see media_win.rs in the app.
//!   Linux:   MPRIS on the session D-Bus, through the `gdbus` tool that ships with GLib (this file).
//! This file also holds what both share: the snapshot sent to the window, and "is Spotify installed".

use std::path::{Path, PathBuf};

/// One look at Spotify. `state`: "none" (not installed), "idle" (installed, nothing playing / not open),
/// "on" (a song is loaded, playing or paused).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Now {
    pub state: &'static str,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playing: bool,
    /// position and length in milliseconds; `pos_at` = when `pos` was true (unix ms), so the window can count on
    pub pos: i64,
    pub len: i64,
    pub pos_at: i64,
    pub shuffle: Option<bool>,
    /// "none" | "list" | "track"
    pub repeat: Option<&'static str>,
    pub can_seek: bool,
    /// Spotify's own volume, 0 to 100 (not the computer's); None when it can't be read
    pub volume: Option<i32>,
    /// cover art: a data: URL (Windows) or the https link Spotify gives (Linux); empty when there is none
    pub art: String,
}

impl Now {
    pub fn empty(installed: bool) -> Now {
        Now {
            state: if installed { "idle" } else { "none" },
            ..Default::default()
        }
    }
    /// The song, for "did it change" checks (the cover is only read again when this changes).
    pub fn key(&self) -> String {
        format!("{}\u{1}{}\u{1}{}", self.title, self.artist, self.album)
    }
}

pub fn unix_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// A volume from the window: 0 to 100.
pub fn percent(value: &str) -> Result<i32, String> {
    value
        .parse::<f64>()
        .ok()
        .filter(|v| v.is_finite())
        .map(|v| v.round().clamp(0.0, 100.0) as i32)
        .ok_or_else(|| "bad volume".into())
}

/// The link that opens a search in the Spotify app. Everything but letters and digits is %-encoded,
/// so nothing typed can become more than a search.
pub fn search_link(query: &str) -> Option<String> {
    let q: String = query.trim().chars().take(200).collect();
    if q.is_empty() {
        return None;
    }
    let mut out = String::from("spotify:search:");
    for b in q.bytes() {
        if b.is_ascii_alphanumeric() {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    Some(out)
}

/// Is the Spotify desktop app on this computer? (Only files are looked at; nothing is started.)
pub fn installed() -> bool {
    installed_in(&std::env::vars().collect::<Vec<_>>())
}

fn installed_in(env: &[(String, String)]) -> bool {
    let var = |k: &str| env.iter().find(|(n, _)| n.eq_ignore_ascii_case(k)).map(|(_, v)| PathBuf::from(v));
    let mut spots: Vec<PathBuf> = Vec::new();
    if cfg!(windows) {
        // the classic installer, and the Microsoft Store app (its app alias)
        if let Some(a) = var("APPDATA") {
            spots.push(a.join("Spotify").join("Spotify.exe"));
        }
        if let Some(l) = var("LOCALAPPDATA") {
            spots.push(l.join("Microsoft").join("WindowsApps").join("Spotify.exe"));
            spots.push(l.join("Spotify").join("Spotify.exe"));
        }
    } else {
        if let Some(p) = var("PATH") {
            for d in std::env::split_paths(&p) {
                spots.push(d.join("spotify"));
            }
        }
        spots.push(PathBuf::from("/snap/bin/spotify"));
        spots.push(PathBuf::from("/usr/bin/spotify"));
        spots.push(PathBuf::from("/var/lib/flatpak/app/com.spotify.Client"));
        if let Some(h) = var("HOME") {
            spots.push(h.join(".local/share/flatpak/app/com.spotify.Client"));
        }
    }
    spots.iter().any(|p| exists(p))
}

fn exists(p: &Path) -> bool {
    std::fs::metadata(p).is_ok()
}

/* ---------------- Linux: MPRIS through gdbus ---------------- */

/// A value from gdbus's text output (GVariant text format), as much as Uro needs.
#[derive(Clone, Debug, PartialEq)]
pub enum V {
    Str(String),
    Num(f64),
    Bool(bool),
    List(Vec<V>),
    Dict(Vec<(V, V)>),
    Nothing,
}

impl V {
    pub fn get(&self, key: &str) -> Option<&V> {
        match self {
            V::Dict(kv) => kv.iter().find(|(k, _)| matches!(k, V::Str(s) if s == key)).map(|(_, v)| v),
            V::List(l) if l.len() == 1 => l[0].get(key), // gdbus wraps results in a one-item tuple
            _ => None,
        }
    }
    pub fn str(&self) -> Option<&str> {
        match self {
            V::Str(s) => Some(s),
            V::List(l) => l.first().and_then(|v| v.str()), // xesam:artist is a list
            _ => None,
        }
    }
    pub fn strs(&self) -> Vec<String> {
        match self {
            V::Str(s) => vec![s.clone()],
            V::List(l) => l.iter().filter_map(|v| v.str().map(String::from)).collect(),
            _ => vec![],
        }
    }
    pub fn num(&self) -> Option<f64> {
        if let V::Num(n) = self {
            Some(*n)
        } else {
            None
        }
    }
    pub fn bool(&self) -> Option<bool> {
        if let V::Bool(b) = self {
            Some(*b)
        } else {
            None
        }
    }
}

/// Parses gdbus output such as `({'PlaybackStatus': <'Playing'>, 'Position': <int64 1200>},)`.
pub fn parse_gvariant(s: &str) -> Option<V> {
    let mut p = Parser { c: s.chars().collect(), i: 0 };
    let v = p.value()?;
    Some(v)
}

struct Parser {
    c: Vec<char>,
    i: usize,
}

impl Parser {
    fn peek(&self) -> Option<char> {
        self.c.get(self.i).copied()
    }
    fn ws(&mut self) {
        while matches!(self.peek(), Some(c) if c.is_whitespace()) {
            self.i += 1;
        }
    }
    fn eat(&mut self, ch: char) -> bool {
        self.ws();
        if self.peek() == Some(ch) {
            self.i += 1;
            true
        } else {
            false
        }
    }
    fn word(&mut self) -> String {
        let st = self.i;
        while matches!(self.peek(), Some(c) if c.is_alphanumeric() || c == '_' || c == '.' || c == '-' || c == '+') {
            self.i += 1;
        }
        self.c[st..self.i].iter().collect()
    }
    fn value(&mut self) -> Option<V> {
        self.ws();
        match self.peek()? {
            '\'' | '"' => self.string().map(V::Str),
            '<' => {
                self.i += 1;
                let v = self.value()?;
                self.eat('>');
                Some(v)
            }
            '(' => self.seq('(', ')').map(V::List),
            '[' => self.seq('[', ']').map(V::List),
            '{' => self.dict(),
            '@' => {
                // a type note such as @as or @a{sv}: skip it, the value follows
                while matches!(self.peek(), Some(c) if !c.is_whitespace()) {
                    self.i += 1;
                }
                self.value()
            }
            _ => {
                let w = self.word();
                if w.is_empty() {
                    return None;
                }
                match w.as_str() {
                    "true" => Some(V::Bool(true)),
                    "false" => Some(V::Bool(false)),
                    "nothing" => Some(V::Nothing),
                    _ if w.chars().next().is_some_and(|c| c.is_alphabetic()) => {
                        // a type note (uint64, int64, objectpath, byte, @as ...): the value follows
                        self.value()
                    }
                    _ => w
                        .parse::<f64>()
                        .ok()
                        .map(V::Num)
                        .or_else(|| i64::from_str_radix(w.trim_start_matches("0x"), 16).ok().map(|n| V::Num(n as f64))),
                }
            }
        }
    }
    fn seq(&mut self, open: char, close: char) -> Option<Vec<V>> {
        self.eat(open);
        let mut out = Vec::new();
        loop {
            if self.eat(close) {
                return Some(out);
            }
            out.push(self.value()?);
            self.eat(',');
        }
    }
    fn dict(&mut self) -> Option<V> {
        self.eat('{');
        let mut out = Vec::new();
        loop {
            if self.eat('}') {
                return Some(V::Dict(out));
            }
            let k = self.value()?;
            if !self.eat(':') {
                return None;
            }
            let v = self.value()?;
            out.push((k, v));
            self.eat(',');
        }
    }
    fn string(&mut self) -> Option<String> {
        let q = self.peek()?;
        self.i += 1;
        let mut s = String::new();
        loop {
            let c = self.peek()?;
            self.i += 1;
            if c == q {
                return Some(s);
            }
            if c != '\\' {
                s.push(c);
                continue;
            }
            let e = self.peek()?;
            self.i += 1;
            match e {
                'n' => s.push('\n'),
                't' => s.push('\t'),
                'r' => s.push('\r'),
                'u' | 'U' => {
                    let n = if e == 'u' { 4 } else { 8 };
                    let hex: String = self.c.get(self.i..self.i + n)?.iter().collect();
                    self.i += n;
                    s.push(char::from_u32(u32::from_str_radix(&hex, 16).ok()?).unwrap_or('\u{fffd}'));
                }
                other => s.push(other),
            }
        }
    }
}

/// Turns MPRIS's Player properties into a snapshot.
pub fn from_mpris(props: &V, now_ms: i64) -> Now {
    let md = props.get("Metadata");
    let m = |k: &str| md.and_then(|d| d.get(k));
    let title = m("xesam:title").and_then(|v| v.str()).unwrap_or("").to_string();
    let status = props.get("PlaybackStatus").and_then(|v| v.str()).unwrap_or("Stopped");
    if title.is_empty() && status == "Stopped" {
        return Now::empty(true);
    }
    let us = |v: Option<&V>| v.and_then(|v| v.num()).unwrap_or(0.0);
    Now {
        state: "on",
        title,
        artist: m("xesam:artist").map(|v| v.strs().join(", ")).unwrap_or_default(),
        album: m("xesam:album").and_then(|v| v.str()).unwrap_or("").to_string(),
        playing: status == "Playing",
        pos: (us(props.get("Position")) / 1000.0) as i64,
        len: (us(m("mpris:length")) / 1000.0) as i64,
        pos_at: now_ms,
        shuffle: props.get("Shuffle").and_then(|v| v.bool()),
        repeat: props.get("LoopStatus").and_then(|v| v.str()).map(|l| match l {
            "Track" => "track",
            "Playlist" => "list",
            _ => "none",
        }),
        can_seek: props.get("CanSeek").and_then(|v| v.bool()).unwrap_or(false),
        volume: props.get("Volume").and_then(|v| v.num()).map(|v| (v * 100.0).round().clamp(0.0, 100.0) as i32),
        art: m("mpris:artUrl")
            .and_then(|v| v.str())
            .filter(|u| u.starts_with("https://"))
            .unwrap_or("")
            .to_string(),
    }
}

#[cfg(not(windows))]
pub mod linux {
    use super::*;
    use std::process::{Command, Stdio};

    const DEST: &str = "org.mpris.MediaPlayer2.spotify";
    const PATH: &str = "/org/mpris/MediaPlayer2";
    const PLAYER: &str = "org.mpris.MediaPlayer2.Player";

    fn gdbus(args: &[&str]) -> Option<String> {
        let out = Command::new("gdbus")
            .args(["call", "--session", "--dest", DEST, "--object-path", PATH])
            .args(args)
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .output()
            .ok()?;
        out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
    }

    /// What Spotify is playing (Spotify not running = "idle").
    pub fn snapshot() -> Now {
        match gdbus(&["--method", "org.freedesktop.DBus.Properties.GetAll", PLAYER]).and_then(|s| parse_gvariant(&s)) {
            Some(v) => from_mpris(&v, unix_ms()),
            None => Now::empty(installed()),
        }
    }

    pub fn command(action: &str, value: &str, track_id: &str) -> Result<(), String> {
        let set = |prop: &str, v: String| gdbus(&["--method", "org.freedesktop.DBus.Properties.Set", PLAYER, prop, &v]);
        let r = match action {
            "toggle" => gdbus(&["--method", &format!("{PLAYER}.PlayPause")]),
            "next" => gdbus(&["--method", &format!("{PLAYER}.Next")]),
            "prev" => gdbus(&["--method", &format!("{PLAYER}.Previous")]),
            "shuffle" => set("Shuffle", format!("<{}>", value == "true")),
            "volume" => set("Volume", format!("<{:.2}>", percent(value)? as f64 / 100.0)),
            "repeat" => set(
                "LoopStatus",
                format!(
                    "<'{}'>",
                    match value {
                        "track" => "Track",
                        "list" => "Playlist",
                        _ => "None",
                    }
                ),
            ),
            "seek" => {
                let ms: i64 = value.parse().map_err(|_| "bad position")?;
                let tid = if track_id.is_empty() {
                    "/org/mpris/MediaPlayer2/TrackList/NoTrack"
                } else {
                    track_id
                };
                gdbus(&[
                    "--method",
                    &format!("{PLAYER}.SetPosition"),
                    &format!("objectpath '{tid}'"),
                    &format!("int64 {}", ms * 1000),
                ])
            }
            _ => return Err("unknown action".into()),
        };
        r.map(|_| ()).ok_or_else(|| "Spotify didn't answer".into())
    }

    /// The track id SetPosition needs (MPRIS wants it with the position).
    pub fn track_id() -> String {
        gdbus(&["--method", "org.freedesktop.DBus.Properties.Get", PLAYER, "Metadata"])
            .and_then(|s| parse_gvariant(&s))
            .and_then(|v| match v {
                V::List(l) => l.into_iter().next(),
                other => Some(other),
            })
            .and_then(|m| m.get("mpris:trackid").and_then(|t| t.str()).map(String::from))
            .unwrap_or_default()
    }

    /// Opens a spotify: link (a search) in the Spotify app.
    pub fn open_link(link: &str) -> Result<(), String> {
        Command::new("xdg-open")
            .arg(link)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map(|_| ())
            .map_err(|_| "Couldn't open Spotify".into())
    }

    /// Starts Spotify (the classic package, the snap or the Flatpak).
    pub fn open() -> Result<(), String> {
        let tries: [(&str, &[&str]); 4] = [
            ("spotify", &[]),
            ("/snap/bin/spotify", &[]),
            ("flatpak", &["run", "com.spotify.Client"]),
            ("xdg-open", &["spotify:"]),
        ];
        for (cmd, args) in tries {
            if Command::new(cmd)
                .args(args)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .is_ok()
            {
                return Ok(());
            }
        }
        Err("Couldn't start Spotify".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"({'CanQuit': <true>, 'Metadata': <{'mpris:trackid': <'/com/spotify/track/4uLU6hMCjMI75M1A2tKUQC'>, 'mpris:length': <uint64 213000000>, 'mpris:artUrl': <'https://i.scdn.co/image/ab67616d0000b273abc'>, 'xesam:album': <"Don't Stop">, 'xesam:albumArtist': <['Band']>, 'xesam:artist': <['Band', 'Guest \'Ace\'']>, 'xesam:autoRating': <0.56000000000000005>, 'xesam:discNumber': <1>, 'xesam:title': <'Caf\u00e9 \\ Song'>, 'xesam:trackNumber': <3>, 'xesam:url': <'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'>}>, 'PlaybackStatus': <'Playing'>, 'Shuffle': <false>, 'LoopStatus': <'Playlist'>, 'Position': <int64 61500000>, 'Volume': <1.0>, 'CanSeek': <true>, 'Rate': <1.0>, 'Empty': <@as []>},)"#;

    #[test]
    fn reads_spotify_over_mpris() {
        let v = parse_gvariant(SAMPLE).expect("parses");
        let n = from_mpris(&v, 1000);
        assert_eq!(n.state, "on");
        assert_eq!(n.title, "Café \\ Song");
        assert_eq!(n.artist, "Band, Guest 'Ace'");
        assert_eq!(n.album, "Don't Stop");
        assert!(n.playing);
        assert_eq!((n.pos, n.len, n.pos_at), (61500, 213000, 1000));
        assert_eq!(n.shuffle, Some(false));
        assert_eq!(n.repeat, Some("list"));
        assert!(n.can_seek);
        assert_eq!(n.volume, Some(100));
        assert_eq!(n.art, "https://i.scdn.co/image/ab67616d0000b273abc");
    }

    #[test]
    fn volume_and_search_are_checked() {
        assert_eq!(percent("42.4"), Ok(42));
        assert_eq!(percent("900"), Ok(100));
        assert_eq!(percent("-3"), Ok(0));
        assert!(percent("NaN").is_err() && percent("loud").is_err());
        assert_eq!(search_link(" daft punk ").as_deref(), Some("spotify:search:daft%20punk"));
        assert_eq!(search_link("a&b \"c\" é").as_deref(), Some("spotify:search:a%26b%20%22c%22%20%C3%A9"));
        assert_eq!(search_link("  "), None);
    }

    #[test]
    fn stopped_with_no_song_is_idle() {
        let v = parse_gvariant("({'PlaybackStatus': <'Stopped'>, 'Metadata': <@a{sv} {}>},)").unwrap();
        assert_eq!(from_mpris(&v, 0).state, "idle");
    }

    #[test]
    fn junk_does_not_parse_into_a_song() {
        assert!(parse_gvariant("Error: GDBus.Error:org.freedesktop.DBus.Error.ServiceUnknown")
            .map(|v| from_mpris(&v, 0).state != "on")
            .unwrap_or(true));
    }

    #[test]
    fn finds_spotify_installs() {
        let dir = std::env::temp_dir().join(format!("uro-spot-{}", std::process::id()));
        let bin = dir.join("bin");
        std::fs::create_dir_all(&bin).unwrap();
        let env = |p: &Path| {
            vec![
                ("PATH".to_string(), p.to_string_lossy().into_owned()),
                ("HOME".to_string(), dir.to_string_lossy().into_owned()),
            ]
        };
        if !cfg!(windows) {
            assert!(!installed_in(&env(&bin)) || exists(Path::new("/usr/bin/spotify")) || exists(Path::new("/snap/bin/spotify")));
            std::fs::write(bin.join("spotify"), "").unwrap();
            assert!(installed_in(&env(&bin)));
        }
        let _ = std::fs::remove_dir_all(&dir);
    }
}
