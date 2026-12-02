//! "Start Uro when the computer starts" (in the tray, with `--tray`).
//! Windows: the "Uro" value in HKCU\Software\Microsoft\Windows\CurrentVersion\Run, the same one the
//! installer's checkbox sets and the uninstaller removes. Linux: ~/.config/autostart/uro.desktop.

use std::path::{Path, PathBuf};

pub const NAME: &str = "Uro";

/// Is Uro set to start with the computer?
pub fn is_enabled() -> bool {
    imp::is_enabled()
}

/// Turns it on or off for the running copy of Uro; returns the new state.
pub fn set(on: bool) -> Result<bool, String> {
    imp::set(on)?;
    Ok(is_enabled())
}

/// The program to start: the AppImage itself when running from one (the running file is a temporary
/// mount), otherwise this executable.
pub fn program() -> Result<PathBuf, String> {
    if let Some(a) = std::env::var_os("APPIMAGE").filter(|a| !a.is_empty()) {
        return Ok(PathBuf::from(a));
    }
    std::env::current_exe().map_err(|e| e.to_string())
}

/// A quoted command line for the Exec= key of a .desktop file.
pub fn desktop_exec(program: &Path) -> String {
    let p = program.to_string_lossy();
    if p.chars().all(|c| c.is_ascii_alphanumeric() || "/._-+".contains(c)) {
        return format!("{p} --tray");
    }
    let mut q = String::from("\"");
    for c in p.chars() {
        if matches!(c, '"' | '`' | '$' | '\\') {
            q.push('\\');
        }
        q.push(c);
    }
    q.push('"');
    format!("{q} --tray")
}

pub fn desktop_entry(program: &Path) -> String {
    format!(
        "[Desktop Entry]\nType=Application\nName=Uro\nComment=Dead by Daylight streak tracker by UroWesk\nExec={}\nIcon=uro\nTerminal=false\nX-GNOME-Autostart-enabled=true\n",
        desktop_exec(program)
    )
}

/// The .desktop file in a config folder (~/.config or $XDG_CONFIG_HOME).
pub fn desktop_file(config: &Path) -> PathBuf {
    config.join("autostart").join("uro.desktop")
}

pub fn desktop_enabled(file: &Path) -> bool {
    match std::fs::read_to_string(file) {
        Ok(t) => !t.lines().any(|l| matches!(l.trim(), "Hidden=true" | "X-GNOME-Autostart-enabled=false")),
        Err(_) => false,
    }
}

#[cfg(windows)]
mod imp {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Output};

    const KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    const NO_WINDOW: u32 = 0x0800_0000; // CREATE_NO_WINDOW: no console flashing up

    fn reg(args: &[&str]) -> std::io::Result<Output> {
        Command::new("reg").args(args).creation_flags(NO_WINDOW).output()
    }

    pub fn is_enabled() -> bool {
        reg(&["query", KEY, "/v", super::NAME]).map(|o| o.status.success()).unwrap_or(false)
    }

    pub fn set(on: bool) -> Result<(), String> {
        let out = if on {
            let value = format!("\"{}\" --tray", super::program()?.display());
            reg(&["add", KEY, "/v", super::NAME, "/t", "REG_SZ", "/d", &value, "/f"])
        } else if is_enabled() {
            reg(&["delete", KEY, "/v", super::NAME, "/f"])
        } else {
            return Ok(());
        }
        .map_err(|e| e.to_string())?;
        if out.status.success() {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use std::path::PathBuf;

    fn config() -> Option<PathBuf> {
        std::env::var_os("XDG_CONFIG_HOME")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
            .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
    }

    pub fn is_enabled() -> bool {
        config().map(|c| super::desktop_enabled(&super::desktop_file(&c))).unwrap_or(false)
    }

    pub fn set(on: bool) -> Result<(), String> {
        let file = super::desktop_file(&config().ok_or("no home folder")?);
        if on {
            let entry = super::desktop_entry(&super::program()?);
            crate::files::write_atomic(&file, entry.as_bytes()).map_err(|e| e.to_string())
        } else {
            crate::files::remove(&file).map_err(|e| e.to_string())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn desktop_file_starts_uro_in_the_tray() {
        assert_eq!(
            desktop_exec(Path::new("/home/n/Apps/Uro_0.12.0_amd64.AppImage")),
            "/home/n/Apps/Uro_0.12.0_amd64.AppImage --tray"
        );
        assert_eq!(
            desktop_exec(Path::new("/home/n/My Apps/Uro$1.AppImage")),
            "\"/home/n/My Apps/Uro\\$1.AppImage\" --tray"
        );
        let e = desktop_entry(Path::new("/usr/bin/uro"));
        assert!(e.starts_with("[Desktop Entry]\n") && e.contains("\nExec=/usr/bin/uro --tray\n") && e.contains("Name=Uro"));
        let dir = std::env::temp_dir().join(format!("uro-auto-{}", std::process::id()));
        let f = desktop_file(&dir);
        assert!(!desktop_enabled(&f));
        crate::files::write_atomic(&f, e.as_bytes()).unwrap();
        assert!(desktop_enabled(&f));
        crate::files::write_atomic(&f, (e + "Hidden=true\n").as_bytes()).unwrap();
        assert!(!desktop_enabled(&f), "turned off in the desktop's own startup settings");
    }

    #[cfg(not(windows))]
    #[test]
    fn linux_on_and_off() {
        let dir = std::env::temp_dir().join(format!("uro-xdg-{}", std::process::id()));
        std::env::set_var("XDG_CONFIG_HOME", &dir);
        std::env::set_var("APPIMAGE", "/home/n/Uro.AppImage");
        assert!(!is_enabled());
        assert!(set(true).unwrap());
        assert!(std::fs::read_to_string(dir.join("autostart/uro.desktop"))
            .unwrap()
            .contains("Exec=/home/n/Uro.AppImage --tray"));
        assert!(!set(false).unwrap());
        assert!(!dir.join("autostart/uro.desktop").exists());
    }
}
