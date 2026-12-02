//! File access for the window, limited to Uro's own folders: the data folder (%APPDATA%\Uro or
//! ~/.config/Uro), Documents › Uro Backups, and files the person picked in the "Restore" dialog.

use std::collections::HashSet;
use std::fs;
use std::io::{self, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

pub struct Guard {
    roots: Vec<PathBuf>,
    picked: Mutex<HashSet<PathBuf>>,
}

impl Guard {
    pub fn new(roots: Vec<PathBuf>) -> Self {
        Guard {
            roots,
            picked: Mutex::new(HashSet::new()),
        }
    }

    /// Allows reading a file the person chose themselves (the backup they want to restore).
    pub fn allow_picked(&self, p: PathBuf) {
        self.picked.lock().unwrap_or_else(|e| e.into_inner()).insert(p);
    }

    /// A folder Uro may list or open: one of Uro's folders itself, or a folder inside one.
    pub fn check_dir(&self, p: &str) -> Result<PathBuf, String> {
        let path = PathBuf::from(p);
        if self.roots.iter().any(|r| path == *r) {
            return Ok(path);
        }
        self.check(p)
    }

    /// The path, if Uro may touch it: absolute, no "..", inside one of Uro's folders (or picked).
    pub fn check(&self, p: &str) -> Result<PathBuf, String> {
        let path = PathBuf::from(p);
        if p.is_empty() || p.contains('\0') || !path.is_absolute() {
            return Err(format!("not an Uro path: {p}"));
        }
        if path.components().any(|c| matches!(c, Component::ParentDir | Component::CurDir)) {
            return Err(format!("not an Uro path: {p}"));
        }
        if self.roots.iter().any(|r| path.starts_with(r) && path != *r) {
            return Ok(path);
        }
        if self.picked.lock().unwrap_or_else(|e| e.into_inner()).contains(&path) {
            return Ok(path);
        }
        Err(format!("not an Uro path: {p}"))
    }
}

/// Reads a text file; None if it isn't there.
pub fn read(p: &Path) -> io::Result<Option<String>> {
    match fs::read(p) {
        Ok(b) => Ok(Some(String::from_utf8_lossy(&b).into_owned())),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

/// Writes the whole file or nothing: a temporary file first, then swapped in, so a crash or a full
/// disk can never leave a half-written data file.
pub fn write_atomic(p: &Path, data: &[u8]) -> io::Result<()> {
    if let Some(dir) = p.parent() {
        fs::create_dir_all(dir)?;
    }
    let mut tmp = p.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(data)?;
        f.sync_all()?;
    }
    fs::rename(&tmp, p).or_else(|e| {
        let _ = fs::remove_file(&tmp);
        Err(e)
    })
}

pub fn remove(p: &Path) -> io::Result<()> {
    match fs::remove_file(p) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

pub fn copy(from: &Path, to: &Path) -> io::Result<()> {
    if let Some(dir) = to.parent() {
        fs::create_dir_all(dir)?;
    }
    fs::copy(from, to).map(|_| ())
}

/// The files in a folder (not sub-folders) with their last change in ms; empty if there's no folder.
pub fn list(dir: &Path) -> io::Result<Vec<(String, f64)>> {
    let rd = match fs::read_dir(dir) {
        Ok(rd) => rd,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(vec![]),
        Err(e) => return Err(e),
    };
    let mut out = vec![];
    for e in rd.flatten() {
        let Ok(md) = e.metadata() else { continue };
        if !md.is_file() {
            continue;
        }
        let ms = md
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as f64)
            .unwrap_or(0.0);
        out.push((e.file_name().to_string_lossy().into_owned(), ms));
    }
    out.sort_by(|a, b| a.0.cmp(&b.0));
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("uro-files-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn only_uros_folders() {
        let root = tmp("guard");
        let g = Guard::new(vec![root.join("Uro"), root.join("Docs").join("Uro Backups")]);
        let ok = root.join("Uro").join("uro-data.json");
        assert_eq!(g.check(ok.to_str().unwrap()).unwrap(), ok);
        assert!(g.check(root.join("Docs/Uro Backups/Uro logs 1.json").to_str().unwrap()).is_ok());
        for bad in [
            root.join("Uro/../secret.txt"),
            root.join("Other/uro-data.json"),
            root.join("Uro"),
            root.join("UroEvil/x.json"),
            PathBuf::from("relative/x.json"),
        ] {
            assert!(g.check(bad.to_str().unwrap()).is_err(), "{bad:?} must be refused");
        }
        assert!(g.check("").is_err());
        assert!(g.check_dir(root.join("Uro").to_str().unwrap()).is_ok(), "Uro's own folder can be listed");
        assert!(g.check_dir(root.join("Docs/Uro Backups").to_str().unwrap()).is_ok());
        assert!(g.check_dir(root.join("Docs").to_str().unwrap()).is_err(), "but not Documents itself");
        let picked = root.join("Downloads").join("Uro logs old.json");
        assert!(g.check(picked.to_str().unwrap()).is_err());
        g.allow_picked(picked.clone());
        assert!(g.check(picked.to_str().unwrap()).is_ok(), "a file the person picked can be read");
    }

    #[test]
    fn writes_reads_lists() {
        let d = tmp("rw").join("Uro");
        let f = d.join("sub").join("a.json");
        assert_eq!(read(&f).unwrap(), None);
        write_atomic(&f, b"{\"x\":1}").unwrap();
        write_atomic(&f, b"{\"x\":2}").unwrap();
        assert_eq!(read(&f).unwrap().unwrap(), "{\"x\":2}");
        assert!(!d.join("sub").join("a.json.tmp").exists());
        copy(&f, &d.join("sub").join("b.json")).unwrap();
        let l = list(&d.join("sub")).unwrap();
        assert_eq!(l.iter().map(|x| x.0.as_str()).collect::<Vec<_>>(), ["a.json", "b.json"]);
        assert!(l[0].1 > 1.6e12);
        remove(&f).unwrap();
        remove(&f).unwrap();
        assert_eq!(list(&d.join("nope")).unwrap().len(), 0);
    }
}
