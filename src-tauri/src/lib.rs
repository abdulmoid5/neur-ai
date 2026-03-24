mod auth;
mod commands;
mod documents;
mod search;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};

fn ensure_ai_server_running() {
    std::thread::spawn(|| {
        // Check if MLX server is already running on port 8080
        let already_running = std::net::TcpStream::connect("127.0.0.1:8090").is_ok();

        if !already_running {
            let home = std::env::var("HOME").unwrap_or_default();
            let activate = format!("{home}/.venv/mlx/bin/activate");
            let cmd = format!(
                "source {activate} && mlx_lm.server --model mlx-community/Qwen2.5-14B-Instruct-4bit --port 8090"
            );

            std::process::Command::new("/bin/bash")
                .arg("-c")
                .arg(&cmd)
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .spawn()
                .ok();
        }
    });
}

fn toggle_spotlight(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("spotlight") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.hide();
        } else {
            let _ = win.show();
            let _ = win.set_focus();
        }
    } else {
        // Create the spotlight window
        let _win = tauri::WebviewWindowBuilder::new(
            app,
            "spotlight",
            tauri::WebviewUrl::App("spotlight.html".into()),
        )
        .title("Neur Spotlight")
        .inner_size(680.0, 72.0)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .resizable(false)
        .skip_taskbar(true)
        .center()
        .visible_on_all_workspaces(true)
        .build()
        .ok();
    }
}

#[tauri::command]
fn hide_spotlight(app: tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("spotlight") {
        let _ = win.hide();
    }
}

#[tauri::command]
fn resize_spotlight(app: tauri::AppHandle, height: f64) {
    if let Some(win) = app.get_webview_window("spotlight") {
        let _ = win.set_size(tauri::Size::Logical(tauri::LogicalSize {
            width: 680.0,
            height,
        }));
    }
}

#[tauri::command]
fn show_main_window(app: tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_http::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(
                    "sqlite:neur.db",
                    vec![
                        tauri_plugin_sql::Migration {
                            version: 1,
                            description: "Initial schema: conversations, messages, documents, settings",
                            sql: include_str!("../migrations/001_init.sql"),
                            kind: tauri_plugin_sql::MigrationKind::Up,
                        },
                        tauri_plugin_sql::Migration {
                            version: 2,
                            description: "Personas table and conversation persona link",
                            sql: include_str!("../migrations/002_personas.sql"),
                            kind: tauri_plugin_sql::MigrationKind::Up,
                        },
                        tauri_plugin_sql::Migration {
                            version: 3,
                            description: "Templates table",
                            sql: include_str!("../migrations/003_templates.sql"),
                            kind: tauri_plugin_sql::MigrationKind::Up,
                        },
                        tauri_plugin_sql::Migration {
                            version: 4,
                            description: "Folders for organizing conversations",
                            sql: include_str!("../migrations/004_folders.sql"),
                            kind: tauri_plugin_sql::MigrationKind::Up,
                        },
                    ],
                )
                .build(),
        )
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        let _ = shortcut; // We only register one shortcut
                        toggle_spotlight(app);
                    }
                })
                .build(),
        )
        .setup(|app| {
            ensure_ai_server_running();

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // Register global shortcut: Cmd+Shift+Space
            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            app.global_shortcut().register("CmdOrCtrl+Shift+Space")?;

            // Set up system tray
            let open_item =
                MenuItem::with_id(app, "open", "Open Neur", true, None::<&str>)?;
            let new_chat_item =
                MenuItem::with_id(app, "new_chat", "New Chat", true, None::<&str>)?;
            let spotlight_item =
                MenuItem::with_id(app, "spotlight", "Spotlight", true, None::<&str>)?;
            let quit_item =
                MenuItem::with_id(app, "quit", "Quit Neur", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[&open_item, &new_chat_item, &spotlight_item, &quit_item],
            )?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { .. } = event {
                        let app = tray.app_handle();
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                })
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                    "new_chat" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                            let _ = w.emit("new-chat", ());
                        }
                    }
                    "spotlight" => {
                        toggle_spotlight(app);
                    }
                    "quit" => std::process::exit(0),
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::greet,
            auth::check_first_launch,
            auth::authenticate_biometric,
            auth::mark_launched,
            search::web_search,
            hide_spotlight,
            resize_spotlight,
            show_main_window,
            documents::extract_pdf_text,
            documents::extract_file_text,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
