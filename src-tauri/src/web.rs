//! The web: codes, queues, Steam, game data, UroWesk's channels, and pictures kept on disk.

use std::collections::HashMap;
use std::io::Read;
use std::time::Duration;

use serde::Serialize;
use tauri::State;
use uro_sys::{files, img};

use crate::state::{blocking, s, Uro, UA};

#[derive(Serialize)]
pub(crate) struct HttpResp {
    status: u16,
    body: String,
    /// seconds a busy site asked to wait
    retry_after: Option<u64>,
}

#[tauri::command]
pub(crate) async fn http(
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
pub(crate) async fn image(st: State<'_, Uro>, path: String, url: Option<String>, max: Option<u64>) -> Result<Option<String>, String> {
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
