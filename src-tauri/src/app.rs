//! Zustand der App und sauberes Beenden.
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Resource};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tokio::sync::Notify;

use crate::agent::{Agent, Logs};
use crate::builder::Builder;
use crate::engine::Engine;
use crate::events::{Emit, Event};
use crate::ollama::Requests;
use crate::paths::Paths;
use crate::server::Server;
use crate::storage::Storage;
use crate::task::lock;
use crate::toolchain::Toolchain;

pub struct App {
    pub paths: Paths,
    pub tools: Arc<Toolchain>,
    pub builder: Arc<Builder>,
    pub server: Arc<Server>,
    pub agent: Arc<Agent>,
    pub engine: Engine,
    pub requests: Requests,
    /// Laufende Modell-Downloads
    pub pulls: Mutex<usize>,
    pub storage: Arc<Storage>,
    pub close_guard: Mutex<Option<String>>,
    asking: AtomicBool,
    /// Die Oberfläche hat vor dem Schließen alles gespeichert.
    pub saved: Notify,
    saving: AtomicBool,
    closing: Arc<AtomicBool>,
}

impl App {
    pub fn new(handle: &AppHandle) -> Self {
        let closing = Arc::new(AtomicBool::new(false));
        let logs = Arc::new(Logs::default());
        let emit = emitter(handle.clone(), closing.clone(), logs.clone());
        let paths = Paths::from_system();
        let tools = Arc::new(Toolchain::new(paths.root.join("tools")));
        let builder = Arc::new(Builder::new(&paths, tools.clone(), emit.clone()));
        let server = Arc::new(Server::new(&paths.root, tools.clone(), emit.clone()));
        let agent = Agent::new(
            &paths,
            tools.clone(),
            builder.clone(),
            server.clone(),
            logs,
            emit.clone(),
        );
        Self {
            agent: Arc::new(agent),
            builder,
            server,
            engine: Engine::new(&paths.root, emit),
            requests: Requests::default(),
            pulls: Mutex::default(),
            storage: Arc::new(Storage::new(paths.root.clone())),
            close_guard: Mutex::default(),
            asking: AtomicBool::new(false),
            saved: Notify::new(),
            saving: AtomicBool::new(false),
            closing,
            tools,
            paths,
        }
    }

    /// Grund, vor dem Schließen nachzufragen.
    fn busy_reason(&self) -> Option<String> {
        if let Some(reason) = lock(&self.close_guard).clone() {
            return Some(reason);
        }
        let reason = if self.builder.busy() {
            "Es wird gerade gebaut."
        } else if self.server.running() {
            "Der Testserver läuft noch und wird gestoppt."
        } else if self.agent.minecraft_running() {
            "Minecraft läuft noch und wird beendet."
        } else if self.engine.busy() || *lock(&self.pulls) > 0 {
            "Der KI-Download läuft noch. Er wird beim nächsten Mal fortgesetzt."
        } else {
            return None;
        };
        Some(reason.into())
    }

    /// Beendet alle Kindprozesse. Darf mehrfach laufen.
    async fn shutdown(&self) {
        self.closing.store(true, Ordering::Relaxed);
        self.requests.cancel_all();
        self.agent.cancel();
        let _ = tokio::join!(
            self.agent.stop_minecraft(Duration::from_secs(5)),
            self.builder.cancel_and_wait(Duration::from_secs(5)),
            self.server.stop_within(Duration::from_secs(12)),
            tokio::time::timeout(Duration::from_secs(5), self.engine.stop()),
        );
    }
}

fn emitter(handle: AppHandle, closing: Arc<AtomicBool>, logs: Arc<Logs>) -> Emit {
    fn send(handle: &AppHandle, name: &str, payload: &(impl Serialize + Clone)) {
        let _ = handle.emit(name, payload);
    }
    Arc::new(move |event| {
        logs.record(&event);
        // Beim Beenden wartet der Hauptthread, dann darf nichts mehr an die Oberfläche gehen.
        if closing.load(Ordering::Relaxed) {
            return;
        }
        match event {
            Event::BuildLog(line) => send(&handle, "build-log", &line),
            Event::ServerLog(line) => send(&handle, "server-log", &line),
            Event::ServerState(state) => send(&handle, "server-state", &state),
            Event::AiState(state) => send(&handle, "ai-state", &state),
            Event::MinecraftLog(line) => send(&handle, "minecraft-log", &line),
            Event::AgentAsk(ask) => send(&handle, "agent-ask", &ask),
        }
    })
}

/// Das Fenster soll schließen: Die Oberfläche speichert zuerst, dann geht es weiter.
/// Dauert das zu lange oder hängt sie, entscheidet der Nutzer.
pub fn save_and_close(handle: &AppHandle) {
    let app = handle.state::<App>();
    if app.saving.swap(true, Ordering::Relaxed) {
        return;
    }
    let handle = handle.clone();
    tauri::async_runtime::spawn(async move {
        let app = handle.state::<App>();
        // Vor dem Senden anlegen, damit die Antwort nicht verpasst wird
        let saved = app.saved.notified();
        let _ = handle.emit("save-before-close", ());
        let in_time = tokio::time::timeout(Duration::from_secs(5), saved).await;
        app.saving.store(false, Ordering::Relaxed);
        let reason = match in_time {
            Ok(()) => app.busy_reason(),
            Err(_) => Some("Deine Änderungen werden noch gespeichert.".into()),
        };
        request_close(&handle, reason);
    });
}

/// Bei laufender Arbeit nachfragen, sonst sauber beenden.
fn request_close(handle: &AppHandle, reason: Option<String>) {
    let app = handle.state::<App>();
    let Some(reason) = reason else {
        return exit(handle);
    };
    if app.asking.swap(true, Ordering::Relaxed) {
        return;
    }
    let mut dialog = handle
        .dialog()
        .message(format!("{reason} Trotzdem beenden?"))
        .title("BlockForge AI")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::YesNo);
    if let Some(window) = handle.get_webview_window("main") {
        dialog = dialog.parent(&window);
    }
    let handle = handle.clone();
    dialog.show(move |yes| {
        handle.state::<App>().asking.store(false, Ordering::Relaxed);
        if yes {
            exit(&handle);
        }
    });
}

fn exit(handle: &AppHandle) {
    if let Some(window) = handle.get_webview_window("main") {
        let _ = window.hide();
    }
    let handle = handle.clone();
    tauri::async_runtime::spawn(async move {
        handle.state::<App>().shutdown().await;
        handle.exit(0);
    });
}

pub fn show_window(handle: &AppHandle) {
    if handle.state::<App>().closing.load(Ordering::Relaxed) {
        return;
    }
    if let Some(window) = handle.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Eigener Thread, weil Aufrufer schon in der asynchronen Laufzeit stecken können.
pub fn shutdown_blocking(handle: &AppHandle) {
    let handle = handle.clone();
    let _ = std::thread::spawn(move || {
        tauri::async_runtime::block_on(handle.state::<App>().shutdown());
    })
    .join();
}

/// Der Windows-Updater beendet die App ohne `RunEvent::Exit`, räumt vorher aber alle Ressourcen ab.
/// Diese hier sorgt dafür, dass auch dann der Testserver seine Welt noch speichert.
pub struct ExitHook(pub AppHandle);

impl Resource for ExitHook {}

impl Drop for ExitHook {
    fn drop(&mut self) {
        shutdown_blocking(&self.0);
    }
}
