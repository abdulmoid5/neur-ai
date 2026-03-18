mod auth;
mod commands;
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_http::init())
        .setup(|app| {
            ensure_ai_server_running();

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // Set up system tray
            let open_item =
                MenuItem::with_id(app, "open", "Open Neur", true, None::<&str>)?;
            let new_chat_item =
                MenuItem::with_id(app, "new_chat", "New Chat", true, None::<&str>)?;
            let quit_item =
                MenuItem::with_id(app, "quit", "Quit Neur", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &new_chat_item, &quit_item])?;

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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
