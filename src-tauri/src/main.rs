//! Uro, the desktop app: a small Rust program around the system's own web view (WebView2 on Windows,
//! WebKitGTK on Linux). The window (src/renderer) and Uro's core (src/core) are web code; this program
//! gives them the computer. This file starts it: the plugins, the tray, the window. The rest:
//!   app (switches), disk (files), web, desk (notifications, hotkeys, links), spotify + media_win, update.
//! The parts that need nothing but the standard library live in uro-sys (tested with `cargo test`).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod app;
mod desk;
mod disk;
#[cfg(windows)]
mod media_win;
mod spotify;
mod state;
mod update;
mod web;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WindowEvent};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use uro_sys::{files, overlay};

use state::{lock, request_quit, show_main, Uro, UA};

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
        overlay::File {
            path: "/shared/overlay.css",
            kind: "text/css; charset=utf-8",
            body: include_bytes!("../../src/shared/overlay.css"),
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
            let overlay = overlay::Overlay::start(47821, 10, overlay_files(), data_dir.join("portraits"), data_dir.join("icons")).ok();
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
            app::app_info,
            disk::fs_read,
            disk::fs_write,
            disk::fs_write_b64,
            disk::fs_remove,
            disk::fs_list,
            disk::fs_copy,
            web::http,
            web::image,
            desk::notify,
            desk::set_hotkeys,
            desk::copy_text,
            desk::copy_picture,
            desk::save_picture,
            desk::open_url,
            desk::reveal,
            desk::open_folder,
            desk::pick_backup,
            app::overlay_push,
            app::set_prefs,
            app::set_startup,
            app::quit_now,
            update::update_check,
            update::update_download,
            update::update_install,
            spotify::media_watch,
            spotify::media_cmd,
            spotify::media_open,
            spotify::media_search
        ])
        .run(tauri::generate_context!())
        .expect("error while running Uro");
}
