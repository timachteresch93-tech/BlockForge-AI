//! Windows-Seite von BlockForge AI: Downloads, Builds, Testserver, lokale KI und Speicher.
mod agent;
mod app;
mod archive;
mod builder;
mod commands;
mod download;
mod engine;
mod error;
mod events;
mod ollama;
mod paths;
mod pc;
mod process;
mod secrets;
mod server;
mod server_config;
mod server_software;
mod storage;
mod task;
#[cfg(test)]
mod testing;
mod toolchain;

use tauri::{Manager, RunEvent, WindowEvent};

pub fn run() {
    let mut builder = tauri::Builder::default();
    // Testläufe mit eigenem Datenordner dürfen neben der normalen App laufen.
    if paths::test_root().is_none() {
        builder = builder.plugin(tauri_plugin_single_instance::init(|handle, _, _| {
            app::show_window(handle);
        }));
    }
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|tauri| {
            let handle = tauri.handle();
            tauri.manage(app::App::new(handle));
            tauri.resources_table().add(app::ExitHook(handle.clone()));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                app::save_and_close(window.app_handle());
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::host_info,
            commands::load_state,
            commands::save_state,
            commands::save_file,
            commands::wipe,
            commands::set_close_guard,
            commands::saved_before_close,
            commands::build_project,
            commands::cancel_build,
            commands::open_output_folder,
            commands::server_start,
            commands::server_stop,
            commands::server_command,
            commands::server_open_folder,
            commands::server_reset_world,
            commands::delete_project_data,
            commands::ai_start,
            commands::ai_cancel_start,
            commands::ai_remove,
            commands::ai_models,
            commands::ai_pull,
            commands::ai_delete_model,
            commands::ai_unload_model,
            commands::ai_chat,
            commands::ai_cancel_request,
            commands::claude_has_key,
            commands::claude_save_key,
            commands::claude_delete_key,
            commands::claude_messages,
            commands::claude_cli_status,
            commands::claude_cli_install,
            commands::claude_cli_login,
            commands::claude_cli_chat,
            commands::agent_begin,
            commands::agent_files,
            commands::agent_cancel,
            commands::agent_end,
            commands::agent_answer,
            commands::agent_tools,
            commands::agent_call,
        ])
        .build(tauri::generate_context!())
        .expect("BlockForge AI konnte nicht gestartet werden")
        .run(|handle, event| {
            if let RunEvent::Exit = event {
                app::shutdown_blocking(handle);
            }
        });
}
