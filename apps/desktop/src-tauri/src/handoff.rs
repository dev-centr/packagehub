//! Hand-off to Library Toolbox, which owns downloaded libraries, demos, and offline browsing.
//!
//! PackageHub never copies a library or runs a demo. A library page opens the `libtoolbox://library/<ecosystem>/<id>`
//! link (see the Deep links docs page); Library Toolbox shows that library. The app also shows the
//! `libtoolbox show <id>` command to copy.

use std::path::PathBuf;
use std::process::{Command, Stdio};

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ToolboxStatus {
    /// The app is installed, or has registered the `libtoolbox://` scheme.
    installed: bool,
    /// The `libtoolbox://` scheme is registered, so the operating system can open a link.
    registered: bool,
    path: Option<String>,
}

fn ident_ok(s: &str) -> bool {
    // Must start with a letter or digit, so `..` and `.` never pass.
    s.bytes().next().is_some_and(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        && s.len() <= 100
        && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b, b'.' | b'_' | b'-'))
}

fn version_ok(s: &str) -> bool {
    !s.is_empty() && s.len() <= 64 && s.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-' | b'+'))
}

/// Split `<scheme>://library/<ecosystem>/<id>[?version=<v>]` into its parts. Anything else is `None`:
/// unknown hosts, extra path segments, bad characters, and other query parameters are refused, so a link can only
/// ever name a library, never run something.
fn parse_library_link<'a>(url: &'a str, scheme: &str) -> Option<(&'a str, &'a str, Option<&'a str>)> {
    let rest = url.strip_prefix(scheme)?.strip_prefix("://library/")?;
    let (path, query) = match rest.split_once('?') {
        Some((p, q)) => (p, Some(q)),
        None => (rest, None),
    };
    let (eco, id) = path.split_once('/')?;
    if !ident_ok(eco) || !ident_ok(id) {
        return None;
    }
    let version = match query {
        None => None,
        Some(q) => {
            let v = q.strip_prefix("version=")?;
            if !version_ok(v) {
                return None;
            }
            Some(v)
        }
    };
    Some((eco, id, version))
}

/// A well-formed `libtoolbox://library/...` link.
pub fn is_toolbox_link(url: &str) -> bool {
    parse_library_link(url, "libtoolbox").is_some()
}

/// A well-formed `packagehub://library/<ecosystem>/<id>` link, as the id of the library it names.
pub fn packagehub_link_id(url: &str) -> Option<String> {
    match parse_library_link(url, "packagehub") {
        Some((_, id, _)) => Some(id.to_string()),
        None => None,
    }
}

/// Where the per-user Library Toolbox installer puts the app (Ibex project: installDir under %LOCALAPPDATA%\Programs).
pub fn install_candidates(local_app_data: Option<&str>, override_path: Option<&str>) -> Vec<PathBuf> {
    let mut v = Vec::new();
    if let Some(p) = override_path.filter(|p| !p.is_empty()) {
        v.push(PathBuf::from(p));
    }
    if let Some(base) = local_app_data.filter(|p| !p.is_empty()) {
        v.push(PathBuf::from(base).join("Programs").join("LibraryToolbox").join("LibraryToolbox.exe"));
    }
    v
}

fn find() -> Option<PathBuf> {
    let local = std::env::var("LOCALAPPDATA").ok();
    let over = std::env::var("PKGHUB_LIBRARY_TOOLBOX").ok();
    install_candidates(local.as_deref(), over.as_deref()).into_iter().find(|p| p.is_file())
}

/// Is `libtoolbox://` registered for this user? Library Toolbox registers it the first time it runs.
fn scheme_registered() -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        return Command::new("reg")
            .args(["query", r"HKCU\Software\Classes\libtoolbox", "/ve"])
            .creation_flags(CREATE_NO_WINDOW)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
    }
    #[cfg(not(windows))]
    {
        false
    }
}

#[tauri::command]
pub fn library_toolbox_status() -> ToolboxStatus {
    let found = find();
    let registered = scheme_registered();
    ToolboxStatus { installed: found.is_some() || registered, registered, path: found.map(|p| p.to_string_lossy().into_owned()) }
}

/// Open a library in Library Toolbox with its `libtoolbox://` link. When the scheme is registered the operating system
/// hands the link over (and starts the app if needed). When it is not registered yet (Library Toolbox registers it on its
/// first run) but the app is installed, start the app with the link as its argument, which it reads the same way.
#[tauri::command]
pub fn open_library_toolbox(app: AppHandle, url: String) -> Result<(), String> {
    if !is_toolbox_link(&url) {
        return Err(format!("not a Library Toolbox link: {url}"));
    }
    if scheme_registered() {
        return app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string());
    }
    let exe = find().ok_or_else(|| "Library Toolbox is not installed.".to_string())?;
    let mut cmd = Command::new(&exe);
    cmd.arg(&url).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    if let Some(dir) = exe.parent() {
        cmd.current_dir(dir);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        cmd.creation_flags(CREATE_NEW_PROCESS_GROUP);
    }
    cmd.spawn().map(|_| ()).map_err(|e| format!("Could not start {}: {e}", exe.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn candidates_follow_the_installer_layout() {
        let v = install_candidates(Some("C:\\Users\\a\\AppData\\Local"), None);
        assert_eq!(v.len(), 1);
        assert!(v[0].ends_with("LibraryToolbox.exe"));
        assert!(v[0].to_string_lossy().contains("Programs"));
    }

    #[test]
    fn an_override_comes_first_and_empty_values_are_ignored() {
        let v = install_candidates(Some("/x"), Some("/custom/lt"));
        assert_eq!(v[0], PathBuf::from("/custom/lt"));
        assert!(install_candidates(Some(""), Some("")).is_empty());
        assert!(install_candidates(None, None).is_empty());
    }

    #[test]
    fn toolbox_links_have_the_documented_forms() {
        assert!(is_toolbox_link("libtoolbox://library/d/dew"));
        assert!(is_toolbox_link("libtoolbox://library/web/react-scrollama?version=1.2.0-rc.1"));
        assert_eq!(parse_library_link("libtoolbox://library/d/dew", "libtoolbox"), Some(("d", "dew", None)));
    }

    #[test]
    fn anything_else_is_refused() {
        for bad in [
            "librarytoolbox://library/d/dew",
            "libtoolbox://other/d/dew",
            "libtoolbox://library/d",
            "libtoolbox://library/d/dew/extra",
            "libtoolbox://library/D/dew",
            "libtoolbox://library/d/de w",
            "libtoolbox://library/d/dew?version=",
            "libtoolbox://library/d/dew?x=1",
            "libtoolbox://library/d/dew?version=1;rm",
            "libtoolbox://library/../etc",
            "https://packagehub.dev",
            "",
        ] {
            assert!(!is_toolbox_link(bad), "{bad}");
        }
    }

    #[test]
    fn packagehub_links_name_a_library() {
        assert_eq!(packagehub_link_id("packagehub://library/d/dew"), Some("dew".to_string()));
        assert_eq!(packagehub_link_id("packagehub://library/web/pretext?version=1.0.0"), Some("pretext".to_string()));
        assert_eq!(packagehub_link_id("libtoolbox://library/d/dew"), None);
        assert_eq!(packagehub_link_id("packagehub://settings"), None);
    }
}

