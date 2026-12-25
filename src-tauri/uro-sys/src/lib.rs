//! Uro's system parts that only need the standard library, kept apart from the Tauri app so they
//! can be built and tested anywhere with plain `cargo test`.

pub mod autostart;
pub mod b64;
pub mod files;
pub mod img;
pub mod install;
pub mod media;
pub mod overlay;
