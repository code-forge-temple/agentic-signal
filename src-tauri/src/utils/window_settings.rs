/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager, WebviewWindowBuilder};

/// Settings the window needs before the page loads, so they can't live in the page's localStorage: kept in
/// `window.json` in the app's config folder.
#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct WindowSettings {
    start_maximized: bool,
}

fn settings_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|dir| dir.join("window.json"))
}

fn read_settings(app: &AppHandle) -> WindowSettings {
    settings_file(app)
        .and_then(|path| std::fs::read_to_string(path).ok())
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

/// Opens the window tauri.conf.json describes. It leaves that to us (`create: false`) so that, with Start maximized
/// on, the window is maximized from the start rather than growing after it appears.
pub fn open_main_window(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let config = app.config().app.windows.first().ok_or("tauri.conf.json describes no window")?;

    WebviewWindowBuilder::from_config(app, config)?
        .maximized(read_settings(app).start_maximized)
        .build()?;

    Ok(())
}

#[tauri::command]
pub fn get_start_maximized(app: AppHandle) -> bool {
    read_settings(&app).start_maximized
}

#[tauri::command]
pub fn set_start_maximized(app: AppHandle, value: bool) -> Result<(), String> {
    let path = settings_file(&app).ok_or("The app's config folder can't be found")?;

    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }

    let text = serde_json::to_string_pretty(&WindowSettings { start_maximized: value }).map_err(|e| e.to_string())?;

    std::fs::write(path, text).map_err(|e| e.to_string())
}
