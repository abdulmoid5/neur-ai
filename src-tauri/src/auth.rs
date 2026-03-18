use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::Manager;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuthState {
    pub authenticated: bool,
    pub api_key: Option<String>,
}

impl Default for AuthState {
    fn default() -> Self {
        Self {
            authenticated: false,
            api_key: None,
        }
    }
}

fn get_launched_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;
    Ok(data_dir.join("launched.json"))
}

#[tauri::command]
pub async fn check_first_launch(app: tauri::AppHandle) -> Result<bool, String> {
    let path = get_launched_path(&app)?;
    Ok(!path.exists())
}

#[tauri::command]
pub async fn authenticate_biometric() -> Result<bool, String> {
    #[cfg(target_os = "macos")]
    {
        let swift_code = r#"
import Foundation
import LocalAuthentication

let context = LAContext()
var error: NSError?

guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else {
    // Fallback: try device passcode if biometrics unavailable
    guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
        print("NO_BIOMETRICS")
        exit(0)
    }
    let semaphore = DispatchSemaphore(value: 0)
    var success = false
    context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Unlock Neur") { result, _ in
        success = result
        semaphore.signal()
    }
    semaphore.wait()
    print(success ? "SUCCESS" : "FAILURE")
    exit(0)
}

let semaphore = DispatchSemaphore(value: 0)
var success = false
context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "Unlock Neur") { result, _ in
    success = result
    semaphore.signal()
}
semaphore.wait()
print(success ? "SUCCESS" : "FAILURE")
"#;

        let output = std::process::Command::new("swift")
            .arg("-e")
            .arg(swift_code)
            .output()
            .map_err(|e| format!("Failed to execute swift: {}", e))?;

        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();

        match stdout.as_str() {
            "SUCCESS" => Ok(true),
            "NO_BIOMETRICS" => {
                // No biometrics available, allow through
                Ok(true)
            }
            _ => Ok(false),
        }
    }

    #[cfg(not(target_os = "macos"))]
    {
        // No biometric support on this platform
        Ok(true)
    }
}

#[tauri::command]
pub async fn mark_launched(app: tauri::AppHandle) -> Result<(), String> {
    let path = get_launched_path(&app)?;

    // Ensure parent directory exists
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create app data dir: {}", e))?;
    }

    let data = serde_json::json!({
        "launched_at": chrono::Utc::now().to_rfc3339(),
        "version": "0.1.0"
    });

    fs::write(&path, serde_json::to_string_pretty(&data).unwrap())
        .map_err(|e| format!("Failed to write launched.json: {}", e))?;

    Ok(())
}
