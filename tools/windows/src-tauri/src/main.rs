// Astro Traveller for Windows: a window showing the web app (see ../tauri.conf.json and ../../launcher.html).
// No console window in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Astro Traveller");
}
