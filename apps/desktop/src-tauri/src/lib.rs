//! PackageHub desktop: a thin client of the engine (long-session-engines).
//!
//! The app never owns follows, notifications, or the cached broker data. It makes sure the engine runs
//! (starting the `pkghub engine run` that ships next to it, detached, when nothing answers) and relays the
//! engine's loopback HTTP API to the webview with the `X-PackageHub-Client` header. Closing the window stops nothing.

mod engine;
mod handoff;
mod update;

use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_opener::OpenerExt;

pub(crate) const CLIENT: &str = "packagehub-desktop";

pub(crate) fn port() -> u16 {
    std::env::var("PKGHUB_HTTP_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .filter(|p| *p != 0)
        .unwrap_or(17390)
}

pub(crate) fn base() -> String {
    format!("http://127.0.0.1:{}", port())
}

pub(crate) fn agent(read_timeout: Duration) -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_millis(1500))
        .timeout_read(read_timeout)
        .build()
}

fn api_blocking(method: &str, path: &str, body: Option<Value>) -> Result<Value, String> {
    if !path.starts_with("/v1/") {
        return Err("API paths start with /v1/".into());
    }
    let url = format!("{}{}", base(), path);
    // A sync reads the broker and the catalog, so allow it more time than other calls.
    let req = agent(Duration::from_secs(90)).request(method, &url).set("X-PackageHub-Client", CLIENT);
    let res = match method {
        "POST" => req
            .set("Content-Type", "application/json")
            .send_string(&body.unwrap_or_else(|| json!({})).to_string()),
        "GET" => req.call(),
        _ => return Err(format!("unsupported method {method}")),
    };
    match res {
        Ok(r) => r.into_json::<Value>().map_err(|e| format!("bad engine response: {e}")),
        Err(ureq::Error::Status(code, r)) => {
            let v: Value = r.into_json().unwrap_or(Value::Null);
            Err(v
                .pointer("/error/message")
                .and_then(|m| m.as_str())
                .map(String::from)
                .unwrap_or_else(|| format!("engine answered HTTP {code}")))
        }
        Err(e) => Err(format!("The PackageHub engine is not reachable ({e}).")),
    }
}

/// Relay one v1 API call to the engine.
#[tauri::command]
async fn api(method: String, path: String, body: Option<Value>) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || api_blocking(&method, &path, body))
        .await
        .map_err(|e| e.to_string())?
}

fn is_web_url(u: &str) -> bool {
    let l = u.to_ascii_lowercase();
    l.starts_with("http://") || l.starts_with("https://")
}

/// Open an http(s) link in the default browser. Anything else is refused.
#[tauri::command]
fn open_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    if !is_web_url(&url) {
        return Err(format!("not a web address: {url}"));
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    version: String,
    build_id: String,
}

/// Version and build id: the same truth the engine and `--version` report (apps/desktop/VERSION, stamped at release time).
#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        build_id: option_env!("PKGHUB_BUILD_ID").unwrap_or("dev").to_string(),
    }
}

/// The library a `packagehub://library/<ecosystem>/<id>` link named, until the window has picked it up.
static PENDING_LIBRARY: Mutex<Option<String>> = Mutex::new(None);

/// The window asks once it is ready; a link that started the app arrives before the window can listen.
#[tauri::command]
fn take_pending_library() -> Option<String> {
    PENDING_LIBRARY.lock().ok().and_then(|mut p| p.take())
}

fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// A `packagehub://` link arrived (from the web, or as an argument of a second launch). Only a well-formed library link
/// does anything: the window opens that library. The link never runs a command.
fn handle_link(app: &AppHandle, url: &str) {
    let Some(id) = handoff::packagehub_link_id(url) else { return };
    if let Ok(mut p) = PENDING_LIBRARY.lock() {
        *p = Some(id.clone());
    }
    let _ = app.emit("open-library", id);
    show_main_window(app);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // One window only: a second launch (including a packagehub:// link) is handed to the first. Registered first so
        // the deep-link plugin gets the link too.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| show_main_window(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // Register packagehub:// for this user at startup (HKCU, no administrator rights).
            #[cfg(any(windows, target_os = "linux"))]
            {
                let _ = app.deep_link().register("packagehub");
            }
            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                for url in event.urls() {
                    handle_link(&handle, url.as_str());
                }
            });
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                for url in urls {
                    handle_link(app.handle(), url.as_str());
                }
            }
            app_essentials::tauri_commands::setup_app_essentials(
                app.handle(),
                app_essentials::AppEssentialsConfig {
                    app_id: "packagehub".to_string(),
                    app_name: "PackageHub".to_string(),
                    version: env!("CARGO_PKG_VERSION").to_string(),
                    build_id: option_env!("PKGHUB_BUILD_ID").map(str::to_string),
                    commit_sha: option_env!("PKGHUB_COMMIT_SHA").map(str::to_string),
                    repo_slug: "dev-centr/packagehub".to_string(),
                    feed_url: None,
                    toolkit: "Tauri v2 / SolidJS".to_string(),
                    winget_id: None,
                    ms_store_url: None,
                    homebrew_cask: None,
                    logs_dir: None,
                    config_dir: None,
                    data_dir: None,
                    executable_path: None,
                    daemon_status_provider: Some(std::sync::Arc::new(|| {
                        let addr = std::net::SocketAddr::from(([127, 0, 0, 1], port()));
                        if std::net::TcpStream::connect_timeout(&addr, Duration::from_millis(150)).is_ok() {
                            format!("listening on 127.0.0.1:{}", port())
                        } else {
                            "stopped".to_string()
                        }
                    })),
                    extra_fields_provider: None,
                    on_before_apply_update: None,
                    on_request_quit: None,
                    quiet_installer_args: vec![],
                    relaunch_after_install: true,
                },
            );
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            api,
            open_url,
            app_info,
            take_pending_library,
            engine::engine_ensure,
            update::update_check,
            handoff::library_toolbox_status,
            handoff::open_library_toolbox,
            app_essentials::tauri_commands::app_essentials_get_snapshot,
            app_essentials::tauri_commands::app_essentials_check_for_updates,
            app_essentials::tauri_commands::app_essentials_install_update,
            app_essentials::tauri_commands::app_essentials_set_auto_check,
            app_essentials::tauri_commands::app_essentials_set_verbose_logging,
            app_essentials::tauri_commands::app_essentials_copy_debug_info,
            app_essentials::tauri_commands::app_essentials_export_debug_dump,
            app_essentials::tauri_commands::app_essentials_open_log_file,
            app_essentials::tauri_commands::app_essentials_open_logs_folder,
            app_essentials::tauri_commands::app_essentials_read_log_tail,
            app_essentials::tauri_commands::app_essentials_log_client_event
        ])
        .run(tauri::generate_context!())
        .expect("error while running PackageHub");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_web_addresses_open() {
        assert!(is_web_url("https://packagehub.dev"));
        assert!(is_web_url("HTTP://x"));
        assert!(!is_web_url("file:///c:/windows"));
        assert!(!is_web_url("javascript:alert(1)"));
    }

    #[test]
    fn api_paths_must_be_v1() {
        assert!(api_blocking("GET", "/etc/passwd", None).is_err());
        assert!(api_blocking("DELETE", "/v1/x", None).is_err());
    }
}

