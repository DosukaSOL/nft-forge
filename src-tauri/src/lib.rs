// NFT Forge — Tauri shell.
// Heavy lifting (rules, render, export, AI) lives in the TypeScript core.
// The shell exposes a small set of commands so the React UI can drive the
// CLI / engine via Tauri IPC instead of spawning processes.
//
// Security:
// - Only commands declared below are reachable from the webview.
// - File access is gated through the tauri-plugin-fs scope (see capabilities).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;

#[derive(Serialize)]
struct AppInfo {
    name: &'static str,
    version: &'static str,
}

#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        name: env!("CARGO_PKG_NAME"),
        version: env!("CARGO_PKG_VERSION"),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![app_info])
        .run(tauri::generate_context!())
        .expect("error while running NFT Forge");
}
