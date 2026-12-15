//! Hand-off to Library Toolbox, which owns downloaded libraries, demos, and offline browsing.
//!
//! PackageHub never copies a library or runs a demo. It finds the Library Toolbox app and opens it. A
//! per-library deep link would be better and is proposed in docs (hand-off); until Library Toolbox
//! registers one, the app also shows the `libtoolbox show <id>` command to copy.

use std::path::PathBuf;
use std::process::{Command, Stdio};

use serde::Serialize;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ToolboxStatus {
    installed: bool,
    path: Option<String>,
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

#[tauri::command]
pub fn library_toolbox_status() -> ToolboxStatus {
    let found = find();
    ToolboxStatus { installed: found.is_some(), path: found.map(|p| p.to_string_lossy().into_owned()) }
}

/// Start Library Toolbox, detached, so closing PackageHub does not close it.
#[tauri::command]
pub fn open_library_toolbox() -> Result<(), String> {
    let exe = find().ok_or_else(|| "Library Toolbox is not installed.".to_string())?;
    let mut cmd = Command::new(&exe);
    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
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
}
