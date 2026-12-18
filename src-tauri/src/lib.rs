mod menu;

use std::{
    ffi::OsString,
    path::{Path, PathBuf},
    sync::Mutex,
};

use tauri::{AppHandle, Emitter, Manager, RunEvent, Runtime, State};
use tauri_plugin_fs::FsExt;

/// Files the command line, a second `jot` launch, or Finder asked us to open, held until the
/// frontend claims them.
struct PendingFiles(Mutex<Vec<PathBuf>>);

impl PendingFiles {
    fn push<R: Runtime>(&self, app: &AppHandle<R>, paths: Vec<PathBuf>) {
        if paths.is_empty() {
            return;
        }
        self.0.lock().unwrap().extend(paths);
        let _ = app.emit("pending-files", ());
    }
}

fn paths_from_args(
    args: impl IntoIterator<Item = impl Into<OsString>>,
    cwd: &Path,
) -> Vec<PathBuf> {
    args.into_iter()
        .map(Into::into)
        .filter(|arg| !arg.to_string_lossy().starts_with('-'))
        .map(|arg| cwd.join(arg)) // `join` keeps absolute paths as they are.
        .collect()
}

/// Grants the frontend access to `path`'s directory, which may be outside the directories in
/// capabilities/default.json (e.g. `jot /tmp/notes.md`). The whole directory, not just the file,
/// so renaming the file in place also works.
fn allow_fs_access<R: Runtime>(app: &AppHandle<R>, path: &Path) {
    if let Some(parent) = path.parent() {
        if let Err(error) = app.fs_scope().allow_directory(parent, false) {
            eprintln!("failed to allow access to {}: {error}", parent.display());
        }
    }
}

fn focus_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Returns (and forgets) the files waiting to be opened.
#[tauri::command]
fn take_pending_files(app: AppHandle, pending: State<PendingFiles>) -> Vec<String> {
    let paths = std::mem::take(&mut *pending.0.lock().unwrap());
    paths
        .iter()
        .map(|path| {
            allow_fs_access(&app, path);
            path.to_string_lossy().into_owned()
        })
        .collect()
}

fn handle_run_event<R: Runtime>(app: &AppHandle<R>, event: RunEvent) {
    // Finder delivers double-clicked and "Open With" files as an event rather than argv.
    #[cfg(target_os = "macos")]
    if let RunEvent::Opened { urls } = event {
        let paths = urls
            .into_iter()
            .filter_map(|url| url.to_file_path().ok())
            .collect();
        app.state::<PendingFiles>().push(app, paths);
        focus_main_window(app);
    }

    #[cfg(not(target_os = "macos"))]
    let _ = (app, event);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let cwd = std::env::current_dir().unwrap_or_default();
    let pending = PendingFiles(Mutex::new(paths_from_args(
        std::env::args_os().skip(1),
        &cwd,
    )));

    let mut builder = tauri::Builder::default();

    // A second `jot file.md` hands its files to the running app (as new tabs) and exits.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            let paths = paths_from_args(argv.into_iter().skip(1), Path::new(&cwd));
            app.state::<PendingFiles>().push(app, paths);
            focus_main_window(app);
        }));
    }

    builder
        .manage(pending)
        .menu(menu::build_menu)
        // Forward custom item ids (e.g. "file.save") to the frontend, which ignores unknown ids.
        .on_menu_event(|app, event| {
            let _ = app.emit("menu-action", event.id().as_ref());
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            take_pending_files,
            menu::sync_view_menu
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(handle_run_event);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_file_args_against_cwd() {
        let cwd = std::env::temp_dir();
        let absolute = cwd.join("a.md");
        let paths = paths_from_args(
            [
                OsString::from("notes.md"),
                "--flag".into(),
                absolute.clone().into_os_string(),
                "sub/b.md".into(),
            ],
            &cwd,
        );
        assert_eq!(
            paths,
            [cwd.join("notes.md"), absolute, cwd.join("sub/b.md"),]
        );
    }
}
