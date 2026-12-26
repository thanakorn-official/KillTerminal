#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! KillTerminal: the ports that are open on this PC, and a switch to close each. In the tray it counts
//! those the user's own work has left open.

mod ports;
mod table;

use noah_kit::badge::{self, Bar, Mood};
use noah_kit::selfupdate::{self, After, SelfUpdate, State};
use noah_kit::together::{self, Order};
use noah_kit::{HIDDEN_ARG, autostart, card, files, window};
use ports::{Group, Holder, Ports, Problem};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};

/// Windows starts the program under this name. Only what people see lost its "NOAH", so that copies from
/// before 1.1.0 keep what they have.
const PRODUCT: &str = "NOAH KillTerminal";
const TRAY: &str = "killterminal";
/// How often the tray counts while no window does.
const COUNT_EVERY: Duration = Duration::from_secs(10);
/// Windows cuts a longer text off, in the middle of a word.
const LONGEST: usize = 127;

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
    /// Closing the window leaves the count in the tray.
    keep_running: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            language: Language::default(),
            auto_update: true,
            keep_running: true,
        }
    }
}

struct Panel {
    file: PathBuf,
    settings: Mutex<Settings>,
    ports: Mutex<Ports>,
    /// What the tray says now.
    said: Mutex<Option<(usize, String, bool)>>,
}

type Known<'a> = tauri::State<'a, Panel>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Overview {
    settings: Settings,
    start_with_windows: bool,
    version: String,
}

#[tauri::command(async)]
fn overview(app: AppHandle, panel: Known<'_>) -> Overview {
    Overview {
        settings: lock(&panel.settings).clone(),
        start_with_windows: autostart::is_on(PRODUCT),
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command(async)]
fn save_settings(app: AppHandle, panel: Known<'_>, settings: Settings) -> Answer {
    files::save(&panel.file, &settings).map_err(|_| Problem::Disk)?;
    let language = settings.language;
    *lock(&panel.settings) = settings;
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY), tray_menu(&app, language)) {
        let _ = tray.set_menu(Some(menu));
    }
    Ok(())
}

#[tauri::command(async)]
fn set_start_with_windows(on: bool) -> Answer {
    autostart::set(PRODUCT, on).map_err(|_| Problem::Disk)
}

#[tauri::command(async)]
fn look(app: AppHandle, panel: Known<'_>) -> Vec<Holder> {
    let holders = lock(&panel.ports).look();
    show_in_tray(&app, &holders);
    holders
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

/// The ports of the user's own work: how many, and which.
fn count(holders: &[Holder]) -> (usize, String) {
    let work = || holders.iter().filter(|holder| holder.group == Group::Work);
    let mut text = String::new();
    for holder in work() {
        let ports: Vec<_> = holder.ports.iter().map(u16::to_string).collect();
        let name = holder.tool.unwrap_or(&holder.who.name);
        let line = format!("{} {name}", ports.join(", "));
        let more = usize::from(!text.is_empty());
        if text.encode_utf16().count() + more + line.encode_utf16().count() > LONGEST {
            break;
        }
        if more > 0 {
            text.push('\n');
        }
        text.push_str(&line);
    }
    if text.is_empty() {
        text.push_str("KillTerminal");
    }
    (work().map(|holder| holder.ports.len()).sum(), text)
}

fn show_in_tray(app: &AppHandle, holders: &[Holder]) {
    let (ports, text) = count(holders);
    let now = Some((ports, text.clone(), badge::light_taskbar()));
    let state = app.state::<Panel>();
    let mut said = lock(&state.said);
    let Some(tray) = app.tray_by_id(TRAY).filter(|_| *said != now) else {
        return;
    };
    let icon = match ports {
        0 => tauri::include_image!("icons/32x32.png"),
        1..=99 => badge::draw(&ports.to_string(), Mood::Plain, Bar::None),
        _ => badge::draw("99", Mood::Plain, Bar::None),
    };
    let _ = tray.set_icon(Some(icon));
    together::say(&text);
    let _ = tray.set_tooltip(Some(text));
    *said = now;
}

fn show_window(app: &AppHandle) {
    let app = app.clone();
    // Not on the thread that handles events: making a webview there would wait for itself.
    tauri::async_runtime::spawn(async move {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
            return;
        }
        let _ = window::open(|| {
            WebviewWindowBuilder::new(&app, "main", WebviewUrl::default())
                .title("KillTerminal")
                .inner_size(780.0, 720.0)
                .min_inner_size(440.0, 480.0)
                .zoom_hotkeys_enabled(true)
                .center()
                .build()
        });
    });
}

fn quit(app: &AppHandle) {
    if auto_update(app) {
        app.state::<SelfUpdate>().install_quietly(app, After::Quit);
    }
    app.exit(0);
}

fn tray_menu(app: &AppHandle, language: Language) -> tauri::Result<Menu<tauri::Wry>> {
    let (open, quit) = match language {
        Language::Th => ("เปิดหน้าต่าง", "ออกจากโปรแกรม"),
        Language::En => ("Open window", "Quit"),
    };
    Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "open", open, true, None::<&str>)?,
            &MenuItem::with_id(app, "quit", quit, true, None::<&str>)?,
        ],
    )
}

fn tray(app: &AppHandle, language: Language) -> tauri::Result<()> {
    TrayIconBuilder::with_id(TRAY)
        .icon(tauri::include_image!("icons/32x32.png"))
        .tooltip("KillTerminal")
        .menu(&tray_menu(app, language)?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_window(app),
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                card::toggle(tray.app_handle(), rect);
            }
        })
        .build(app)?;
    Ok(())
}

/// Counts for the tray, as long as the program runs. An open window looks more often by itself.
fn watch(app: &AppHandle) {
    loop {
        if app.get_webview_window("main").is_none() && !card::is_open(app) {
            let holders = lock(&app.state::<Panel>().ports).look();
            show_in_tray(app, &holders);
        }
        std::thread::sleep(COUNT_EVERY);
    }
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(
            |app, args, _| match together::order(&args) {
                Order::Window => show_window(app),
                Order::Card(icon) => card::toggle(app, icon),
                Order::Quit => quit(app),
            },
        ))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(SelfUpdate::default())
        .invoke_handler(tauri::generate_handler![
            card::card_fit,
            card::card_close,
            overview,
            save_settings,
            set_start_with_windows,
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
            let settings: Settings = files::load(&file);
            let language = settings.language;
            app.manage(Panel {
                settings: Mutex::new(settings),
                file,
                ports: Mutex::new(Ports::new()),
                said: Mutex::default(),
            });
            tray(app, language)?;
            together::follow(app, TRAY, "killterminal");
            let handle = app.clone();
            std::thread::spawn(move || watch(&handle));
            let hidden = std::env::args().any(|arg| arg == HIDDEN_ARG);
            if !(selfupdate::came_back_hidden(app) || hidden) {
                show_window(app);
            }
            selfupdate::watch(app, auto_update);
            Ok(())
        })
        .on_window_event(|window, event| {
            if card::on_window_event(window, event) {
                return;
            }
            if let WindowEvent::Destroyed = event {
                let app = window.app_handle();
                if !lock(&app.state::<Panel>().settings).keep_running {
                    quit(app);
                } else if auto_update(app) {
                    app.state::<SelfUpdate>().install_quietly(app, After::Hide);
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("KillTerminal could not start");
    app.run(|_, event| {
        // The last window closing is not the end: the count goes on until "Quit".
        if let RunEvent::ExitRequested {
            code: None, api, ..
        } = event
        {
            api.prevent_exit();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use ports::Who;

    #[test]
    fn the_tray_counts_only_the_ports_of_the_users_own_work() {
        let holder = |name: &str, ports: &[u16], group| Holder {
            who: Who {
                pid: 1,
                started: 1,
                name: name.into(),
            },
            ports: ports.to_vec(),
            reachable: false,
            group,
            tool: None,
            folder: None,
            starter: None,
            seconds: 0,
            megabytes: 0,
        };
        let all = [
            holder("node", &[3000, 3001], Group::Work),
            holder("steam", &[27036], Group::App),
            holder("python", &[8000], Group::Work),
        ];
        assert_eq!(count(&all), (3, "3000, 3001 node\n8000 python".into()));
        assert_eq!(count(&all[1..2]), (0, "KillTerminal".into()));
    }
}
