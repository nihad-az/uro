//! How this copy of Uro was installed, which decides how it updates:
//!   "nsis"      Windows installer   -> downloads the update itself, "Restart to update"
//!   "portable"  Windows .exe on its own -> "Uro X is out" with a download link
//!   "appimage"  Linux AppImage      -> updates itself
//!   "deb"       Linux .deb          -> download link (installing a .deb needs admin rights)

use std::path::Path;

pub fn kind_for(windows: bool, exe: &Path, appimage: Option<&str>) -> &'static str {
    if windows {
        let installed = exe.parent().map(|d| d.join("uninstall.exe").is_file()).unwrap_or(false);
        return if installed { "nsis" } else { "portable" };
    }
    if appimage.map(|a| !a.is_empty()).unwrap_or(false) {
        return "appimage";
    }
    if exe.starts_with("/usr") {
        "deb"
    } else {
        "other"
    }
}

pub fn kind() -> &'static str {
    let exe = std::env::current_exe().unwrap_or_default();
    let appimage = std::env::var("APPIMAGE").ok();
    kind_for(cfg!(windows), &exe, appimage.as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tells_installs_apart() {
        let d = std::env::temp_dir().join(format!("uro-inst-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        assert_eq!(kind_for(true, &d.join("uro.exe"), None), "portable");
        std::fs::write(d.join("uninstall.exe"), b"x").unwrap();
        assert_eq!(kind_for(true, &d.join("uro.exe"), None), "nsis");
        assert_eq!(
            kind_for(false, Path::new("/tmp/.mount_UroX/usr/bin/uro"), Some("/home/n/Uro.AppImage")),
            "appimage"
        );
        assert_eq!(kind_for(false, Path::new("/usr/bin/uro"), None), "deb");
        assert_eq!(kind_for(false, Path::new("/home/n/dev/uro"), Some("")), "other");
    }
}
