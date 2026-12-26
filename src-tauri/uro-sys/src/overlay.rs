//! Local overlay server for OBS. Listens on this PC only (127.0.0.1), from port 47821 up.
//!   GET /overlay        -> the overlay page (add it as an OBS Browser source)
//!   GET /api/data       -> current streak data (no secrets)
//!   GET /events         -> live updates (Server-Sent Events)
//!   GET /portrait/<id>  -> a character portrait from Uro's cache (portraits/<id>.png)
//!   GET /icon/<name>    -> a perk, add-on, item or power icon from Uro's cache (icons/<name>)
//!   GET /shared/*       -> the scripts and styles the overlay page uses
//! Requests whose Host isn't 127.0.0.1 or localhost are refused, so web pages can't read it.

use std::io::{self, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

pub struct File {
    pub path: &'static str,
    pub kind: &'static str,
    pub body: &'static [u8],
}

struct Inner {
    port: u16,
    data: Mutex<String>,
    clients: Mutex<Vec<TcpStream>>,
    files: Vec<File>,
    portraits: PathBuf,
    icons: PathBuf,
}

pub struct Overlay {
    pub port: u16,
    inner: Arc<Inner>,
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Overlay {
    /// Starts the server on the first free port of `first_port`..`first_port + tries`.
    pub fn start(first_port: u16, tries: u16, files: Vec<File>, portraits: PathBuf, icons: PathBuf) -> io::Result<Overlay> {
        let mut last = io::Error::new(io::ErrorKind::AddrInUse, "no free port");
        for port in first_port..first_port.saturating_add(tries.max(1)) {
            match TcpListener::bind(("127.0.0.1", port)) {
                Ok(listener) => {
                    let inner = Arc::new(Inner {
                        port,
                        data: Mutex::new("{\"matches\":[],\"state\":null}".into()),
                        clients: Mutex::new(vec![]),
                        files,
                        portraits,
                        icons,
                    });
                    let i = inner.clone();
                    thread::Builder::new().name("uro-overlay".into()).spawn(move || {
                        for stream in listener.incoming().flatten() {
                            let i = i.clone();
                            let _ = thread::Builder::new().name("uro-overlay-conn".into()).spawn(move || handle(stream, &i));
                        }
                    })?;
                    let i = inner.clone();
                    thread::Builder::new().name("uro-overlay-beat".into()).spawn(move || loop {
                        thread::sleep(Duration::from_secs(25));
                        send_all(&i, b": ping\n\n");
                    })?;
                    return Ok(Overlay { port, inner });
                }
                Err(e) => last = e,
            }
        }
        Err(last)
    }

    pub fn url(&self) -> String {
        format!("http://127.0.0.1:{}/overlay", self.port)
    }

    /// New streak data (JSON): kept for new viewers and sent to the open overlays right away.
    pub fn push(&self, json: &str) {
        let msg = format!("data: {json}\n\n");
        let mut clients = lock(&self.inner.clients);
        *lock(&self.inner.data) = json.to_string();
        clients.retain_mut(|c| c.write_all(msg.as_bytes()).and_then(|_| c.flush()).is_ok());
    }
}

fn send_all(inner: &Inner, msg: &[u8]) {
    lock(&inner.clients).retain_mut(|c| c.write_all(msg).and_then(|_| c.flush()).is_ok());
}

fn respond(s: &mut TcpStream, code: u16, kind: &str, cache: &str, body: &[u8]) {
    let reason = match code {
        200 => "OK",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        _ => "Error",
    };
    let head = format!(
        "HTTP/1.1 {code} {reason}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nCache-Control: {cache}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = s.write_all(head.as_bytes()).and_then(|_| s.write_all(body)).and_then(|_| s.flush());
}

/// A picture from Uro's cache, or 404 when it isn't there (or isn't really a picture).
fn picture(s: &mut TcpStream, file: Option<PathBuf>) {
    let bytes = file.and_then(|f| std::fs::read(f).ok()).unwrap_or_default();
    match crate::img::mime(&bytes) {
        Some(kind) => respond(s, 200, kind, "max-age=86400", &bytes),
        None => respond(s, 404, "text/plain", "no-store", b""),
    }
}

fn handle(mut s: TcpStream, inner: &Inner) {
    let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = s.set_write_timeout(Some(Duration::from_secs(5)));
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    while !buf.windows(4).any(|w| w == b"\r\n\r\n") {
        match s.read(&mut chunk) {
            Ok(0) | Err(_) => return,
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
        }
        if buf.len() > 16 * 1024 {
            return;
        }
    }
    let head = String::from_utf8_lossy(&buf);
    let mut lines = head.split("\r\n");
    let mut first = lines.next().unwrap_or("").split(' ');
    let (method, target) = (first.next().unwrap_or(""), first.next().unwrap_or(""));
    let host = lines
        .find_map(|l| {
            l.split_once(':')
                .filter(|(k, _)| k.trim().eq_ignore_ascii_case("host"))
                .map(|(_, v)| v.trim().to_string())
        })
        .unwrap_or_default();
    if host != format!("127.0.0.1:{}", inner.port) && host != format!("localhost:{}", inner.port) {
        return respond(&mut s, 403, "text/plain", "no-store", b"Forbidden");
    }
    if method != "GET" {
        return respond(&mut s, 405, "text/plain", "no-store", b"");
    }
    let path = target.split('?').next().unwrap_or("").trim_end_matches('/');
    let path = if path.is_empty() { "/overlay" } else { path };
    if path == "/api/data" {
        let d = lock(&inner.data).clone();
        return respond(&mut s, 200, "application/json", "no-store", d.as_bytes());
    }
    if path == "/events" {
        // joined while holding the viewer list, so a push can't slip between "current data" and "listening"
        let mut clients = lock(&inner.clients);
        let d = lock(&inner.data).clone();
        let head = format!("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: keep-alive\r\n\r\ndata: {d}\n\n");
        if s.write_all(head.as_bytes()).and_then(|_| s.flush()).is_ok() {
            clients.push(s);
        }
        return;
    }
    if let Some(id) = path.strip_prefix("/portrait/") {
        let ok = id.len() >= 2 && id.len() <= 3 && (id.starts_with('k') || id.starts_with('s')) && id[1..].bytes().all(|b| b.is_ascii_digit());
        return picture(&mut s, ok.then(|| inner.portraits.join(format!("{id}.png"))));
    }
    if let Some(name) = path.strip_prefix("/icon/") {
        let ok = !name.is_empty() && name.len() <= 120 && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-');
        return picture(&mut s, ok.then(|| inner.icons.join(name)));
    }
    match inner.files.iter().find(|f| f.path == path) {
        Some(f) => respond(&mut s, 200, f.kind, "no-store", f.body),
        None => respond(&mut s, 404, "text/plain", "no-store", b"Not found"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::BufRead;

    fn get(port: u16, path: &str, host: Option<&str>) -> (u16, Vec<u8>) {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        let host = host.map(String::from).unwrap_or(format!("127.0.0.1:{port}"));
        write!(s, "GET {path} HTTP/1.1\r\nHost: {host}\r\nUser-Agent: OBS\r\n\r\n").unwrap();
        let mut all = vec![];
        s.read_to_end(&mut all).unwrap();
        let text = String::from_utf8_lossy(&all);
        let code = text[9..12].parse().unwrap();
        let at = all.windows(4).position(|w| w == b"\r\n\r\n").unwrap() + 4;
        (code, all[at..].to_vec())
    }

    #[test]
    fn serves_overlay_data_portraits_and_live_updates() {
        let dir = std::env::temp_dir().join(format!("uro-ov-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let mut png = vec![0x89, b'P', b'N', b'G'];
        png.resize(120, 1);
        std::fs::write(dir.join("k28.png"), &png).unwrap();
        std::fs::write(dir.join("perk_Ace_In-Hand"), &png).unwrap();
        std::fs::write(
            dir.join("k3.png"),
            b"<html>not a picture, just pretending to be one, long enough to pass the size check......",
        )
        .unwrap();
        let files = vec![
            File {
                path: "/overlay",
                kind: "text/html; charset=utf-8",
                body: b"<!doctype html><title>overlay</title>",
            },
            File {
                path: "/shared/logic.js",
                kind: "text/javascript; charset=utf-8",
                body: b"// logic",
            },
        ];
        let a = Overlay::start(47990, 10, files, dir.clone(), dir.clone()).unwrap();
        // a second server moves to the next free port, like the Node version did
        let b = Overlay::start(a.port, 10, vec![], dir.clone(), dir.clone()).unwrap();
        assert!(b.port > a.port);
        let p = a.port;
        assert_eq!(a.url(), format!("http://127.0.0.1:{p}/overlay"));
        assert_eq!(get(p, "/overlay", None).0, 200);
        assert_eq!(get(p, "/", None).1, b"<!doctype html><title>overlay</title>");
        assert_eq!(get(p, "/shared/logic.js", None).0, 200);
        assert_eq!(get(p, "/../main.js", None).0, 404);
        assert_eq!(get(p, "/portrait/k28", None), (200, png.clone()));
        assert_eq!(get(p, "/portrait/k3", None).0, 404, "only real pictures");
        assert_eq!(get(p, "/portrait/k99", None).0, 404);
        assert_eq!(get(p, "/portrait/..%2Fmain", None).0, 404);
        assert_eq!(get(p, "/icon/perk_Ace_In-Hand", None), (200, png.clone()));
        assert_eq!(get(p, "/icon/nothing", None).0, 404);
        assert_eq!(get(p, "/icon/k28.png", None).0, 404, "no dots, so no way out of the folder");
        assert_eq!(get(p, "/icon/..", None).0, 404);
        assert_eq!(get(p, "/overlay?show=today", None).0, 200);
        assert_eq!(get(p, "/overlay", Some("evil.example:80")).0, 403);
        assert_eq!(get(p, "/overlay", Some(&format!("localhost:{p}"))).0, 200);
        a.push("{\"matches\":[],\"secretless\":true}");
        assert_eq!(get(p, "/api/data", None).1, b"{\"matches\":[],\"secretless\":true}");

        // live updates: the current data first, then every push
        let mut s = TcpStream::connect(("127.0.0.1", p)).unwrap();
        write!(s, "GET /events HTTP/1.1\r\nHost: 127.0.0.1:{p}\r\n\r\n").unwrap();
        s.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut r = io::BufReader::new(s);
        let mut datas = vec![];
        let mut line = String::new();
        let mut pushed = false;
        while datas.len() < 2 {
            line.clear();
            if r.read_line(&mut line).unwrap() == 0 {
                break;
            }
            if let Some(d) = line.strip_prefix("data: ") {
                datas.push(d.trim().to_string());
                if !pushed {
                    pushed = true;
                    a.push("{\"matches\":[{\"c\":\"k0\"}]}");
                }
            }
        }
        assert_eq!(datas, ["{\"matches\":[],\"secretless\":true}", "{\"matches\":[{\"c\":\"k0\"}]}"]);
    }
}
