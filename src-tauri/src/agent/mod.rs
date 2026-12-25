//! Agentenmodus: Claude arbeitet mit Werkzeugen am Projekt, am PC, am Testserver und in Minecraft.
//! Dieselben Werkzeuge gehen über Tauri an das AI SDK und über MCP an Claude Code.
pub mod api;
pub mod cli;
mod input;
mod mcp;
mod minecraft;
mod pc_tools;
mod screen;
mod tools;
mod workspace;

use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::sync::oneshot;
use tokio_util::sync::CancellationToken;

use crate::builder::Builder;
use crate::error::{Error, Result};
use crate::events::{AgentAsk, Emit, Event, ServerState};
use crate::paths::{Files, Paths, check_id};
use crate::server::{Server, ServerRequest};
use crate::task::{blocking, lock};
use crate::toolchain::Toolchain;

use minecraft::Minecraft;
pub use tools::{Definition, Output, definitions};

/// Letzte Zeilen von Build, Server und Minecraft, damit Claude sie nachlesen kann.
#[derive(Default)]
pub struct Logs {
    build: Mutex<VecDeque<String>>,
    server: Mutex<VecDeque<String>>,
    minecraft: Mutex<VecDeque<String>>,
    server_state: Mutex<Option<ServerState>>,
}

const LOG_LINES: usize = 4000;

fn push(log: &Mutex<VecDeque<String>>, line: &str) {
    let mut log = lock(log);
    if log.len() == LOG_LINES {
        log.pop_front();
    }
    log.push_back(line.to_string());
}

impl Logs {
    pub fn record(&self, event: &Event) {
        match event {
            Event::BuildLog(line) => push(&self.build, &line.line),
            Event::ServerLog(line) => push(&self.server, &line.line),
            Event::MinecraftLog(line) => push(&self.minecraft, &line.line),
            Event::ServerState(state) => *lock(&self.server_state) = Some(state.clone()),
            _ => {}
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientPlan {
    pub ver: String,
    /// Eigenes Gradle-Projekt für den Client. Ohne Angabe startet das Projekt selbst (Mods).
    pub files: Option<Files>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunRequest {
    pub id: String,
    pub files: Files,
    /// true: Ergebnis ist ein ZIP statt einer JAR
    pub dist: bool,
    /// Ohne Rückfragen arbeiten
    pub full_access: bool,
    /// Passender Testserver oder der Grund, warum es keinen gibt
    pub server: Option<ServerRequest>,
    pub server_error: String,
    pub client: Option<ClientPlan>,
}

/// Ein laufender Auftrag an Claude.
pub struct Run {
    pub id: String,
    pub dir: PathBuf,
    pub cancel: CancellationToken,
    /// Größe des zuletzt gezeigten Bildes, Klicks beziehen sich darauf
    shot: Mutex<Option<screen::Shot>>,
    request: RunRequest,
}

pub struct Agent {
    root: PathBuf,
    emit: Emit,
    logs: Arc<Logs>,
    builder: Arc<Builder>,
    server: Arc<Server>,
    minecraft: Arc<Minecraft>,
    run: Mutex<Option<Arc<Run>>>,
    asks: Mutex<HashMap<String, oneshot::Sender<bool>>>,
}

#[derive(Serialize)]
pub struct Workspace {
    pub dir: PathBuf,
}

impl Agent {
    pub fn new(
        paths: &Paths,
        tools: Arc<Toolchain>,
        builder: Arc<Builder>,
        server: Arc<Server>,
        logs: Arc<Logs>,
        emit: Emit,
    ) -> Self {
        Self {
            root: paths.root.join("agent"),
            minecraft: Arc::new(Minecraft::new(paths, tools, emit.clone())),
            emit,
            logs,
            builder,
            server,
            run: Mutex::default(),
            asks: Mutex::default(),
        }
    }

    /// Legt die Projektdateien in den Arbeitsordner und erlaubt Werkzeugaufrufe.
    pub async fn begin(&self, request: RunRequest) -> Result<Workspace> {
        check_id(&request.id)?;
        let run = Arc::new(Run {
            id: request.id.clone(),
            dir: self.root.join(&request.id),
            cancel: CancellationToken::new(),
            shot: Mutex::default(),
            request,
        });
        {
            let mut current = lock(&self.run);
            if current.is_some() {
                return Err(Error::new("Claude arbeitet schon an einer Aufgabe."));
            }
            *current = Some(run.clone());
        }
        let (dir, files) = (run.dir.clone(), run.request.files.clone());
        if let Err(error) = blocking(move || workspace::write(&dir, &files)).await {
            *lock(&self.run) = None;
            return Err(error);
        }
        Ok(Workspace {
            dir: run.dir.clone(),
        })
    }

    pub fn current(&self) -> Result<Arc<Run>> {
        lock(&self.run)
            .clone()
            .ok_or_else(|| Error::new("Gerade läuft keine Aufgabe für Claude."))
    }

    pub async fn files(&self) -> Result<Files> {
        let run = self.current()?;
        blocking(move || workspace::read(&run.dir, &run.request.files)).await
    }

    /// Bricht laufende Werkzeuge und offene Rückfragen ab. Minecraft und Server laufen weiter.
    pub fn cancel(&self) {
        if let Some(run) = lock(&self.run).as_ref() {
            run.cancel.cancel();
        }
        lock(&self.asks).clear();
    }

    pub fn end(&self) {
        self.cancel();
        *lock(&self.run) = None;
    }

    pub fn answer(&self, id: &str, allow: bool) {
        if let Some(sender) = lock(&self.asks).remove(id) {
            let _ = sender.send(allow);
        }
    }

    pub async fn stop_minecraft(&self, limit: Duration) {
        self.minecraft.stop(limit).await;
    }

    pub fn minecraft_running(&self) -> bool {
        self.minecraft.running()
    }

    /// Fragt den Nutzer. Bei vollem Zugriff gilt alles als erlaubt.
    async fn ask(&self, run: &Run, tool: &str, detail: String) -> Result<()> {
        if run.request.full_access {
            return Ok(());
        }
        if self.confirm(run, tool, detail).await? {
            Ok(())
        } else {
            Err(Error::new(
                "Der Nutzer hat das abgelehnt. Versuche es nicht noch einmal auf anderem Weg, sondern frage nach oder arbeite ohne diesen Schritt weiter.",
            ))
        }
    }

    async fn confirm(&self, run: &Run, tool: &str, detail: String) -> Result<bool> {
        let id = uuid::Uuid::new_v4().to_string();
        let (sender, receiver) = oneshot::channel();
        lock(&self.asks).insert(id.clone(), sender);
        (self.emit)(Event::AgentAsk(AgentAsk {
            id: id.clone(),
            tool: tool.to_string(),
            detail,
        }));
        let answer = tokio::select! {
            answer = receiver => answer.map_err(|_| Error::cancelled()),
            () = run.cancel.cancelled() => Err(Error::cancelled()),
        };
        lock(&self.asks).remove(&id);
        answer
    }

    /// Rückfrage von Claude Code zu einem seiner eigenen Werkzeuge.
    async fn approve(&self, args: &Value) -> Result<Output> {
        let run = self.current()?;
        let tool = args["tool_name"].as_str().unwrap_or("Unbekannt");
        let input = &args["input"];
        let detail = ["command", "file_path", "url", "path"]
            .iter()
            .find_map(|key| input[key].as_str().map(str::to_string))
            .unwrap_or_else(|| input.to_string());
        let answer = match self.ask(&run, tool, detail).await {
            Ok(()) => json!({ "behavior": "allow", "updatedInput": input }),
            Err(error) => json!({ "behavior": "deny", "message": error.message }),
        };
        Ok(Output::text(answer.to_string()))
    }

    pub async fn wipe(&self) -> Result<()> {
        self.end();
        self.minecraft.wipe().await?;
        let root = self.root.clone();
        blocking(move || crate::paths::remove_dir(&root)).await
    }

    pub async fn delete(&self, id: &str) -> Result<()> {
        check_id(id)?;
        self.minecraft.delete(id).await?;
        let dir = self.root.join(id);
        blocking(move || crate::paths::remove_dir(&dir)).await
    }
}
