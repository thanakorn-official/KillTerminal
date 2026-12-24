#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! NOAH KillTerminal: the ports that are open on this PC, and a switch to close each.

mod ports;
mod table;

use noah_kit::files;
use noah_kit::selfupdate::{self, After, SelfUpdate, State};
use ports::{Holder, Ports, Problem};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, PoisonError};
use tauri::{AppHandle, Manager, WindowEvent};

type Answer<T = ()> = Result<T, Problem>;

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Language {
    #[default]
    Th,
    En,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Settings {
    language: Language,
    auto_update: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            language: Language::default(),
            auto_update: true,
        }
    }
}

struct Panel {
    file: PathBuf,
    settings: Mutex<Settings>,
    ports: Mutex<Ports>,
}

type Known<'a> = tauri::State<'a, Panel>;

#[derive(Serialize)]
struct Overview {
    settings: Settings,
    version: String,
}

#[tauri::command(async)]
fn overview(app: AppHandle, panel: Known<'_>) -> Overview {
    Overview {
        settings: lock(&panel.settings).clone(),
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command(async)]
fn save_settings(panel: Known<'_>, settings: Settings) -> Answer {
    let mut kept = lock(&panel.settings);
    files::save(&panel.file, &settings).map_err(|_| Problem::Disk)?;
    *kept = settings;
    Ok(())
}

#[tauri::command(async)]
fn look(panel: Known<'_>) -> Vec<Holder> {
    lock(&panel.ports).look()
}

#[tauri::command(async)]
fn close(panel: Known<'_>, pid: u32, started: u64) -> Answer {
    lock(&panel.ports).close(pid, started)
}

/// Shows what a port serves in the browser.
#[tauri::command(async)]
fn browse(port: u16) {
    let _ = tauri_plugin_opener::open_url(format!("http://localhost:{port}"), None::<&str>);
}

#[tauri::command]
fn self_update_state(updater: tauri::State<'_, SelfUpdate>) -> State {
    updater.state()
}

#[tauri::command]
async fn self_update_check(app: AppHandle, updater: tauri::State<'_, SelfUpdate>) -> Answer {
    updater.check(&app, auto_update(&app)).await;
    Ok(())
}

#[tauri::command]
async fn self_update_install(app: AppHandle, updater: tauri::State<'_, SelfUpdate>) -> Answer {
    updater.check(&app, true).await;
    updater.install(&app, After::Show);
    Ok(())
}

fn auto_update(app: &AppHandle) -> bool {
    lock(&app.state::<Panel>().settings).auto_update
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(SelfUpdate::default())
        .invoke_handler(tauri::generate_handler![
            overview,
            save_settings,
            look,
            close,
            browse,
            self_update_state,
            self_update_check,
            self_update_install
        ])
        .setup(|app| {
            let app = app.handle();
            let file = app.path().app_local_data_dir()?.join("settings.json");
            app.manage(Panel {
                settings: Mutex::new(files::load(&file)),
                file,
                ports: Mutex::new(Ports::new()),
            });
            selfupdate::watch(app, auto_update);
            Ok(())
        })
        .on_window_event(|window, event| {
            let app = window.app_handle();
            if matches!(event, WindowEvent::Destroyed) && auto_update(app) {
                (app.state::<SelfUpdate>()).install_quietly(app, After::Quit);
            }
        })
        .run(tauri::generate_context!())
        .expect("NOAH KillTerminal could not start");
}
