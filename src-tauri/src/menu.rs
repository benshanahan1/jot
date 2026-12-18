use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu},
    AppHandle, Runtime,
};

/// Checks exactly the View menu items in `checked`, e.g. the current theme and font.
#[tauri::command]
pub fn sync_view_menu(app: AppHandle, checked: Vec<String>) {
    fn visit<R: Runtime>(items: Vec<MenuItemKind<R>>, checked: &[String]) {
        for item in items {
            match item {
                MenuItemKind::Check(item) => {
                    let _ = item.set_checked(checked.iter().any(|id| id == item.id().as_ref()));
                }
                MenuItemKind::Submenu(submenu) => {
                    visit(submenu.items().unwrap_or_default(), checked)
                }
                _ => {}
            }
        }
    }

    if let Some(menu) = app.menu() {
        visit(menu.items().unwrap_or_default(), &checked);
    }
}

// Custom IDs are dispatched by useDesktop to the commands in src/App.tsx.
pub fn build_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let item = |id: &str, label: &str, shortcut: &str| {
        MenuItem::with_id(app, id, label, true, Some(shortcut))
    };
    let check = |id: &str, label: &str, shortcut: &str| {
        CheckMenuItem::with_id(app, id, label, true, false, Some(shortcut))
    };
    let separator = || PredefinedMenuItem::separator(app);

    let file_menu = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &item("file.new", "New Tab", "CmdOrCtrl+N")?,
            &item("file.open", "Open...", "CmdOrCtrl+O")?,
            &separator()?,
            &item("file.save", "Save", "CmdOrCtrl+S")?,
            &item("file.save_as", "Save As...", "CmdOrCtrl+Shift+S")?,
            &item("file.rename", "Rename...", "CmdOrCtrl+Shift+R")?,
            &separator()?,
            &item("file.close_tab", "Close Tab", "CmdOrCtrl+W")?,
            &item("file.close_window", "Close Window", "CmdOrCtrl+Shift+W")?,
        ],
    )?;

    let edit_menu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &separator()?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &separator()?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    let theme_menu = Submenu::with_items(
        app,
        "Theme",
        true,
        &[
            &check("view.theme.system", "System", "Alt+CmdOrCtrl+1")?,
            &check("view.theme.light", "Light", "Alt+CmdOrCtrl+2")?,
            &check("view.theme.dark", "Dark", "Alt+CmdOrCtrl+3")?,
        ],
    )?;

    let font_menu = Submenu::with_items(
        app,
        "Font",
        true,
        &[
            &check("view.font.serif", "Serif", "Alt+CmdOrCtrl+4")?,
            &check("view.font.sans", "Sans", "Alt+CmdOrCtrl+5")?,
            &check("view.font.mono", "Mono", "Alt+CmdOrCtrl+6")?,
        ],
    )?;

    let view_menu = Submenu::with_items(
        app,
        "View",
        true,
        &[
            &theme_menu,
            &font_menu,
            &check("view.wide", "Wide Layout", "CmdOrCtrl+\\")?,
            &separator()?,
            &item("view.zoom_in", "Zoom In", "CmdOrCtrl+=")?,
            &item("view.zoom_out", "Zoom Out", "CmdOrCtrl+-")?,
            &item("view.zoom_reset", "Actual Size", "CmdOrCtrl+0")?,
        ],
    )?;

    let window_menu = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &item("window.next_tab", "Show Next Tab", "CmdOrCtrl+Shift+]")?,
            &item(
                "window.previous_tab",
                "Show Previous Tab",
                "CmdOrCtrl+Shift+[",
            )?,
            &separator()?,
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
        ],
    )?;

    let help_menu = Submenu::with_items(
        app,
        "Help",
        true,
        &[&MenuItem::with_id(
            app,
            "help.docs",
            "jot Help",
            true,
            None::<&str>,
        )?],
    )?;

    #[cfg(target_os = "macos")]
    {
        let app_menu = Submenu::with_items(
            app,
            "jot",
            true,
            &[
                &PredefinedMenuItem::about(app, None, None)?,
                &separator()?,
                &PredefinedMenuItem::hide(app, None)?,
                &PredefinedMenuItem::hide_others(app, None)?,
                &PredefinedMenuItem::show_all(app, None)?,
                &separator()?,
                // Not PredefinedMenuItem::quit, which exits immediately without letting the
                // frontend ask about unsaved changes.
                &item("app.quit", "Quit jot", "CmdOrCtrl+Q")?,
            ],
        )?;
        Menu::with_items(
            app,
            &[
                &app_menu,
                &file_menu,
                &edit_menu,
                &view_menu,
                &window_menu,
                &help_menu,
            ],
        )
    }

    #[cfg(not(target_os = "macos"))]
    Menu::with_items(
        app,
        &[&file_menu, &edit_menu, &view_menu, &window_menu, &help_menu],
    )
}
