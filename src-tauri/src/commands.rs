//! Tauri-Befehle, Gegenstück zu `src/lib/host.ts`.
use std::path::Path;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD as BASE64;
use serde::{Deserialize, Serialize};
use tauri::ipc::{Channel, InvokeBody, Request};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::agent::api::{self, Part};
use crate::agent::cli::{self, CliRequest, CliStatus};
use crate::agent::{Output, RunRequest, Workspace, definitions};
use crate::app::App;
use crate::builder::{BuildRequest, BuildResult};
use crate::error::{Error, Result};
use crate::events::AiEngineState;
use crate::ollama::{self, AiMessage, AiModel, Chat, PullProgress};
use crate::paths::{Files, relative};
use crate::pc::{self, PcInfo};
use crate::secrets;
use crate::server::ServerRequest;
use crate::task::{blocking, lock};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostInfo {
    tools_ready: bool,
    ai_installed: bool,
    pc: PcInfo,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum AiEngineKind {
    Builtin,
    External,
}

#[derive(Deserialize)]
pub struct AiTarget {
    engine: AiEngineKind,
    url: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiChatRequest {
    request_id: String,
    target: AiTarget,
    model: String,
    messages: Vec<AiMessage>,
    num_ctx: u32,
    temperature: f64,
    num_predict: Option<i32>,
}

impl App {
    fn ai_url(&self, target: &AiTarget) -> Result<String> {
        match target.engine {
            AiEngineKind::Builtin => self.engine.url(),
            AiEngineKind::External => ollama::local_url(&target.url),
        }
    }
}

#[tauri::command]
pub async fn host_info(app: State<'_, App>) -> Result<HostInfo> {
    let root = app.paths.root.clone();
    Ok(HostInfo {
        tools_ready: app.tools.ready(),
        ai_installed: app.engine.installed(),
        pc: blocking(move || Ok(pc::info(&root))).await?,
    })
}

#[tauri::command]
pub async fn load_state(app: State<'_, App>) -> Result<Option<String>> {
    let storage = app.storage.clone();
    blocking(move || storage.load()).await
}

#[tauri::command]
pub async fn save_state(app: State<'_, App>, request: Request<'_>) -> Result<()> {
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => bytes.clone(),
        // Ersatzweg von Tauri, wenn der direkte Kanal gesperrt ist
        InvokeBody::Json(list) => Vec::<u8>::deserialize(list).unwrap_or_default(),
    };
    let storage = app.storage.clone();
    blocking(move || storage.save(&String::from_utf8(bytes).unwrap_or_default())).await
}

#[tauri::command]
pub async fn save_file(handle: AppHandle, name: String, base64: String) -> Result<bool> {
    blocking(move || {
        let bytes = BASE64
            .decode(base64)
            .map_err(|_| Error::new("Die Datei ist beschädigt."))?;
        let name = relative(&name)
            .filter(|path| path.components().count() == 1)
            .unwrap_or_else(|| "Projekt.zip".into());
        let mut dialog = handle.dialog().file().set_file_name(name.to_string_lossy());
        if let Some(extension) = name.extension().and_then(|e| e.to_str()) {
            let title = format!("{}-Datei", extension.to_uppercase());
            dialog = dialog.add_filter(title, &[extension]);
        }
        if let Some(window) = handle.get_webview_window("main") {
            dialog = dialog.set_parent(&window);
        }
        let Some(target) = dialog.blocking_save_file() else {
            return Ok(false);
        };
        let target = target
            .into_path()
            .map_err(|_| Error::new("Dieser Speicherort wird nicht unterstützt."))?;
        std::fs::write(target, bytes)?;
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn wipe(app: State<'_, App>) -> Result<()> {
    app.agent.wipe().await?;
    secrets::delete(secrets::ANTHROPIC)?;
    app.builder.wipe().await?;
    app.server.wipe().await?;
    let storage = app.storage.clone();
    blocking(move || storage.clear()).await
}

#[tauri::command]
pub fn set_close_guard(app: State<'_, App>, reason: Option<String>) {
    *lock(&app.close_guard) = reason.filter(|reason| !reason.trim().is_empty());
}

/// Antwort der Oberfläche auf `save-before-close`.
#[tauri::command]
pub fn saved_before_close(app: State<'_, App>) {
    app.saved.notify_waiters();
}

#[tauri::command]
pub async fn build_project(app: State<'_, App>, request: BuildRequest) -> Result<BuildResult> {
    app.builder.build(request).await
}

#[tauri::command]
pub fn cancel_build(app: State<'_, App>) {
    app.builder.cancel();
}

#[tauri::command]
pub async fn open_output_folder(app: State<'_, App>) -> Result<()> {
    let latest = app.builder.latest().filter(|file| file.is_file());
    let output = app.builder.output().to_path_buf();
    blocking(move || match latest {
        Some(file) => tauri_plugin_opener::reveal_item_in_dir(file).map_err(cannot_open),
        None => open_folder(&output),
    })
    .await
}

fn open_folder(dir: &Path) -> Result<()> {
    std::fs::create_dir_all(dir)?;
    tauri_plugin_opener::open_path(dir, None::<&str>).map_err(cannot_open)
}

fn cannot_open(error: tauri_plugin_opener::Error) -> Error {
    Error::new(format!("Der Ordner konnte nicht geöffnet werden: {error}"))
}

#[tauri::command]
pub async fn server_start(app: State<'_, App>, request: ServerRequest) -> Result<()> {
    let jar = app.builder.file_of(&request.id);
    app.server.start(request, jar).await
}

#[tauri::command]
pub async fn server_stop(app: State<'_, App>) -> Result<()> {
    app.server.stop().await;
    Ok(())
}

#[tauri::command]
pub fn server_command(app: State<'_, App>, text: String) -> Result<()> {
    app.server.command(&text)
}

#[tauri::command]
pub async fn server_open_folder(app: State<'_, App>, id: String) -> Result<()> {
    let dir = app.server.folder(&id)?;
    blocking(move || open_folder(&dir)).await
}

#[tauri::command]
pub async fn server_reset_world(app: State<'_, App>, id: String) -> Result<()> {
    app.server.reset_world(&id).await
}

/// Löscht Testserver und Arbeitskopie eines Projekts.
#[tauri::command]
pub async fn delete_project_data(app: State<'_, App>, id: String) -> Result<()> {
    app.agent.delete(&id).await?;
    app.server.delete(&id).await?;
    app.builder.delete(&id).await
}

#[tauri::command]
pub async fn ai_start(app: State<'_, App>, install: bool) -> Result<AiEngineState> {
    Ok(app.engine.start(install).await)
}

#[tauri::command]
pub fn ai_cancel_start(app: State<'_, App>) {
    app.engine.cancel_start();
}

#[tauri::command]
pub async fn ai_remove(app: State<'_, App>) -> Result<()> {
    app.engine.remove().await
}

#[tauri::command]
pub async fn ai_models(app: State<'_, App>, target: AiTarget) -> Result<Vec<AiModel>> {
    ollama::models(&app.ai_url(&target)?).await
}

#[tauri::command]
pub async fn ai_pull(
    app: State<'_, App>,
    request_id: String,
    target: AiTarget,
    model: String,
    on_progress: Channel<PullProgress>,
) -> Result<()> {
    let request = app.requests.begin(&request_id)?;
    let url = app.ai_url(&target)?;
    *lock(&app.pulls) += 1;
    let result = ollama::pull(&url, &model, &request.cancel, |progress| {
        let _ = on_progress.send(progress);
    })
    .await;
    *lock(&app.pulls) -= 1;
    result
}

#[tauri::command]
pub async fn ai_delete_model(app: State<'_, App>, target: AiTarget, model: String) -> Result<()> {
    ollama::delete(&app.ai_url(&target)?, &model).await
}

#[tauri::command]
pub async fn ai_unload_model(app: State<'_, App>, target: AiTarget, model: String) -> Result<()> {
    ollama::unload(&app.ai_url(&target)?, &model).await
}

#[tauri::command]
pub async fn ai_chat(
    app: State<'_, App>,
    request: AiChatRequest,
    on_delta: Channel<String>,
) -> Result<()> {
    let running = app.requests.begin(&request.request_id)?;
    let url = app.ai_url(&request.target)?;
    let chat = Chat {
        model: &request.model,
        messages: &request.messages,
        num_ctx: request.num_ctx,
        temperature: request.temperature,
        num_predict: request.num_predict,
    };
    ollama::chat(&url, &chat, &running.cancel, |text| {
        let _ = on_delta.send(text.to_string());
    })
    .await
}

#[tauri::command]
pub fn ai_cancel_request(app: State<'_, App>, request_id: String) {
    app.requests.cancel(&request_id);
}

// ------------------------------------------------------------------- Claude

#[tauri::command]
pub async fn claude_has_key() -> Result<bool> {
    blocking(|| Ok(api::has_key())).await
}

/// Prüft und speichert den Schlüssel. Zurück an die Oberfläche geht er nie.
#[tauri::command]
pub async fn claude_save_key(key: String) -> Result<()> {
    api::save_key(&key).await
}

#[tauri::command]
pub async fn claude_delete_key() -> Result<()> {
    blocking(|| secrets::delete(secrets::ANTHROPIC)).await
}

/// Anfrage des AI SDK. Kopfzeilen und Text kommen der Reihe nach über `on_part`.
#[tauri::command]
pub async fn claude_messages(
    app: State<'_, App>,
    request_id: String,
    body: String,
    beta: Option<String>,
    on_part: Channel<Part>,
) -> Result<()> {
    let running = app.requests.begin(&request_id)?;
    api::messages(body, beta, &running.cancel, |part| {
        let _ = on_part.send(part);
    })
    .await
}

#[tauri::command]
pub async fn claude_cli_status() -> Result<CliStatus> {
    Ok(cli::status().await)
}

#[tauri::command]
pub fn claude_cli_install() -> Result<()> {
    cli::install()
}

#[tauri::command]
pub fn claude_cli_login() -> Result<()> {
    cli::login()
}

#[tauri::command]
pub async fn claude_cli_chat(
    app: State<'_, App>,
    request: CliRequest,
    on_event: Channel<serde_json::Value>,
) -> Result<()> {
    cli::chat(&app.agent, request, |event| {
        let _ = on_event.send(event);
    })
    .await
}

#[tauri::command]
pub async fn agent_begin(app: State<'_, App>, request: RunRequest) -> Result<Workspace> {
    app.agent.begin(request).await
}

#[tauri::command]
pub async fn agent_files(app: State<'_, App>) -> Result<Files> {
    app.agent.files().await
}

#[tauri::command]
pub fn agent_cancel(app: State<'_, App>) {
    app.agent.cancel();
}

#[tauri::command]
pub fn agent_end(app: State<'_, App>) {
    app.agent.end();
}

#[tauri::command]
pub fn agent_answer(app: State<'_, App>, id: String, allow: bool) {
    app.agent.answer(&id, allow);
}

#[tauri::command]
pub fn agent_tools() -> Vec<crate::agent::Definition> {
    definitions(false)
}

#[tauri::command]
pub async fn agent_call(
    app: State<'_, App>,
    name: String,
    args: serde_json::Value,
) -> Result<Output> {
    app.agent.call(&name, args).await
}
