//! Liste und Ausführung aller Werkzeuge.
use std::sync::Arc;
use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD as BASE64;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::input::{self, Action};
use super::minecraft::Launch;
use super::{Agent, Run, pc_tools, screen, workspace};
use crate::builder::BuildRequest;
use crate::error::{Error, Result};
use crate::events::ServerPhase;
use crate::paths::Files;
use crate::task::{blocking, cancellable, lock};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Output {
    pub text: String,
    /// PNG als base64
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
}

impl Output {
    pub fn text(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            image: None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Definition {
    pub name: &'static str,
    pub description: &'static str,
    pub input_schema: Value,
}

fn tool(
    name: &'static str,
    description: &'static str,
    properties: Value,
    required: &[&str],
) -> Definition {
    Definition {
        name,
        description,
        input_schema: json!({
            "type": "object",
            "properties": properties,
            "required": required,
            "additionalProperties": false,
        }),
    }
}

/// `own_pc_tools`: Claude Code bringt eigene Werkzeuge für Dateien und Befehle mit.
pub fn definitions(own_pc_tools: bool) -> Vec<Definition> {
    let target = json!({
        "type": "string",
        "enum": ["minecraft", "screen"],
        "description": "minecraft: nur das Spielfenster. screen: der ganze Hauptbildschirm.",
    });
    let mut tools = vec![
        tool(
            "build_project",
            "Baut das Projekt im Arbeitsordner mit Gradle und liefert die fertige Datei oder die Compilerfehler. Nach Änderungen immer benutzen, nie selbst gradle aufrufen.",
            json!({}),
            &[],
        ),
        tool(
            "server_start",
            "Startet den lokalen Minecraft-Testserver mit dem zuletzt gebauten Stand und wartet, bis er bereit ist. Ein laufender Server wird vorher gestoppt.",
            json!({}),
            &[],
        ),
        tool("server_stop", "Stoppt den Testserver.", json!({}), &[]),
        tool(
            "server_command",
            "Führt einen Befehl in der Konsole des Testservers aus und liefert die neuen Log-Zeilen. Ohne Schrägstrich am Anfang.",
            json!({ "command": { "type": "string" } }),
            &["command"],
        ),
        tool(
            "read_log",
            "Liest die letzten Zeilen eines Protokolls.",
            json!({
                "source": { "type": "string", "enum": ["build", "server", "minecraft"] },
                "lines": { "type": "integer", "description": "Standard 100, höchstens 1000" },
            }),
            &["source"],
        ),
        tool(
            "minecraft_start",
            "Startet Minecraft als Entwicklungs-Client mit dem Spieler „BlockForge“. Mods aus dem Projekt sind geladen. Kehrt zurück, sobald das Fenster da ist, danach lädt das Spiel noch einige Sekunden. Mit join_server tritt es gleich dem laufenden Testserver bei.",
            json!({ "join_server": { "type": "boolean" } }),
            &[],
        ),
        tool("minecraft_stop", "Beendet Minecraft.", json!({}), &[]),
        tool(
            "screenshot",
            "Macht ein Bildschirmfoto. Koordinaten bei input beziehen sich auf das zuletzt gemachte Bild.",
            json!({ "target": target }),
            &["target"],
        ),
        tool(
            "input",
            "Bedient Maus und Tastatur. Aktionen laufen nacheinander und danach kommt ein neues Bild zurück. Im Spiel: look dreht den Blick (dx > 0 nach rechts, dy > 0 nach unten), key mit ms hält eine Taste (w zum Laufen), click ohne x und y benutzt den Punkt in der Bildmitte und baut mit ms Blöcke ab. Chat: Taste t, kurz warten, type, Taste enter.",
            json!({
                "target": target,
                "actions": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": 40,
                    "items": {
                        "type": "object",
                        "properties": {
                            "do": { "type": "string", "enum": ["click", "move", "look", "scroll", "key", "type", "wait"] },
                            "x": { "type": "number", "description": "click, move: Bildpunkt" },
                            "y": { "type": "number", "description": "click, move: Bildpunkt" },
                            "button": { "type": "string", "enum": ["left", "right", "middle"] },
                            "dx": { "type": "integer", "description": "look" },
                            "dy": { "type": "integer", "description": "look" },
                            "amount": { "type": "integer", "description": "scroll: Rasten, positiv nach oben" },
                            "key": { "type": "string", "description": "key: zum Beispiel w, e, escape, f3, ctrl+a" },
                            "text": { "type": "string", "description": "type" },
                            "ms": { "type": "integer", "description": "Dauer für click, key und wait" },
                        },
                        "required": ["do"],
                    },
                },
            }),
            &["target", "actions"],
        ),
    ];
    if own_pc_tools {
        return tools;
    }
    let path = json!({ "type": "string", "description": "Relativ zum Projekt oder absolut" });
    tools.extend([
        tool(
            "powershell",
            "Führt einen Befehl in Windows PowerShell 5.1 aus, Startordner ist das Projekt. Für alles am PC, wofür es kein eigenes Werkzeug gibt: suchen, Programme starten, Dateien verwalten. Fragt nie interaktiv nach.",
            json!({
                "command": { "type": "string" },
                "timeout_seconds": { "type": "integer", "description": "Standard 60, höchstens 600" },
            }),
            &["command"],
        ),
        tool(
            "read_file",
            "Liest eine Textdatei oder listet einen Ordner auf.",
            json!({
                "path": path,
                "offset": { "type": "integer", "description": "Erste Zeile, ab 1" },
                "limit": { "type": "integer", "description": "Anzahl Zeilen, Standard 2000" },
            }),
            &["path"],
        ),
        tool(
            "write_file",
            "Legt eine Textdatei an oder ersetzt sie vollständig.",
            json!({ "path": path, "content": { "type": "string" } }),
            &["path", "content"],
        ),
        tool(
            "edit_file",
            "Ersetzt eine Textstelle in einer Datei. old muss genau einmal vorkommen.",
            json!({ "path": path, "old": { "type": "string" }, "new": { "type": "string" } }),
            &["path", "old", "new"],
        ),
    ]);
    tools
}

#[derive(Deserialize)]
struct Command {
    command: String,
    timeout_seconds: Option<u64>,
}

#[derive(Deserialize)]
struct ReadFile {
    path: String,
    offset: Option<usize>,
    limit: Option<usize>,
}

#[derive(Deserialize)]
struct WriteFile {
    path: String,
    content: String,
}

#[derive(Deserialize)]
struct EditFile {
    path: String,
    old: String,
    new: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Source {
    Build,
    Server,
    Minecraft,
}

#[derive(Deserialize)]
struct ReadLog {
    source: Source,
    lines: Option<usize>,
}

#[derive(Deserialize)]
struct StartMinecraft {
    #[serde(default)]
    join_server: bool,
}

#[derive(Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Target {
    Minecraft,
    Screen,
}

#[derive(Deserialize)]
struct Screenshot {
    target: Target,
}

#[derive(Deserialize)]
struct Input {
    target: Target,
    actions: Vec<Action>,
}

fn parse<T: DeserializeOwned>(args: Value) -> Result<T> {
    let args = if args.is_null() { json!({}) } else { args };
    serde_json::from_value(args).map_err(|error| Error::new(format!("Ungültige Angaben: {error}")))
}

const SERVER_LIMIT: Duration = Duration::from_secs(600);

impl Agent {
    /// Führt ein Werkzeug aus. Fehler sind Antworten an Claude, nur Abbrüche beenden den Auftrag.
    pub async fn call(&self, name: &str, args: Value) -> Result<Output> {
        let run = self.current()?;
        if run.cancel.is_cancelled() {
            return Err(Error::cancelled());
        }
        match name {
            "approve" => self.approve(&args).await,
            "powershell" => {
                let Command {
                    command,
                    timeout_seconds,
                } = parse(args)?;
                self.ask(&run, name, command.clone()).await?;
                let text =
                    pc_tools::powershell(&run, &command, timeout_seconds.unwrap_or(60)).await?;
                Ok(Output::text(text))
            }
            "read_file" => {
                let file: ReadFile = parse(args)?;
                let path = self.checked_path(&run, name, &file.path).await?;
                let (offset, limit) = (file.offset.unwrap_or(1), file.limit.unwrap_or(2000));
                pc_tools::read_file(path, offset, limit)
                    .await
                    .map(Output::text)
            }
            "write_file" => {
                let file: WriteFile = parse(args)?;
                let path = self.checked_path(&run, name, &file.path).await?;
                pc_tools::write_file(path, file.content)
                    .await
                    .map(Output::text)
            }
            "edit_file" => {
                let file: EditFile = parse(args)?;
                let path = self.checked_path(&run, name, &file.path).await?;
                pc_tools::edit_file(path, file.old, file.new)
                    .await
                    .map(Output::text)
            }
            "build_project" => self.build(&run).await,
            "server_start" => self.start_server(&run).await,
            "server_stop" => {
                self.server.stop().await;
                Ok(Output::text("Der Testserver ist aus."))
            }
            "server_command" => {
                let Command { command, .. } = parse(args)?;
                let before = lock(&self.logs.server).back().cloned();
                self.server.command(command.trim_start_matches('/'))?;
                cancellable(&run.cancel, async {
                    tokio::time::sleep(Duration::from_millis(1500)).await;
                    Ok(())
                })
                .await?;
                Ok(Output::text(self.new_server_lines(before.as_deref())))
            }
            "read_log" => {
                let ReadLog { source, lines } = parse(args)?;
                let log = match source {
                    Source::Build => &self.logs.build,
                    Source::Server => &self.logs.server,
                    Source::Minecraft => &self.logs.minecraft,
                };
                Ok(Output::text(tail(log, lines.unwrap_or(100).min(1000))))
            }
            "minecraft_start" => {
                let StartMinecraft { join_server } = parse(args)?;
                self.start_minecraft(&run, join_server).await
            }
            "minecraft_stop" => {
                self.stop_minecraft(Duration::from_secs(15)).await;
                Ok(Output::text("Minecraft ist beendet."))
            }
            "screenshot" => {
                let Screenshot { target } = parse(args)?;
                if target == Target::Screen {
                    self.ask(&run, name, "Ganzer Bildschirm".into()).await?;
                }
                self.screenshot(&run, target).await
            }
            "input" => {
                let Input { target, actions } = parse(args)?;
                self.input(&run, target, &actions).await
            }
            _ => Err(Error::new(format!("Dieses Werkzeug gibt es nicht: {name}"))),
        }
    }

    /// Außerhalb des Projekts entscheidet der Nutzer.
    async fn checked_path(&self, run: &Run, tool: &str, path: &str) -> Result<std::path::PathBuf> {
        let full = pc_tools::resolve(run, path)?;
        if !pc_tools::is_inside(run, &full) {
            self.ask(run, tool, full.display().to_string()).await?;
        }
        Ok(full)
    }

    async fn project_files(&self, run: &Run) -> Result<Files> {
        let (dir, before) = (run.dir.clone(), run.request.files.clone());
        blocking(move || workspace::read(&dir, &before)).await
    }

    /// Build-Skripte sind Programme, daher entscheidet die Oberfläche anhand des Inhalts.
    async fn ask_scripts(&self, run: &Run, tool: &str, files: &Files) -> Result<()> {
        self.ask(run, tool, json!(files).to_string()).await
    }

    async fn build(&self, run: &Run) -> Result<Output> {
        let files = self.project_files(run).await?;
        self.ask_scripts(run, "build_project", &files).await?;
        lock(&self.logs.build).clear();
        let request = BuildRequest {
            id: run.id.clone(),
            files,
            dist: run.request.dist,
        };
        let result = tokio::select! {
            result = self.builder.build(request) => result,
            () = run.cancel.cancelled() => {
                self.builder.cancel_and_wait(Duration::from_secs(10)).await;
                Err(Error::cancelled())
            }
        };
        match result {
            Ok(result) => Ok(Output::text(format!(
                "Erfolgreich gebaut: {} ({} Bytes)",
                result.file.display(),
                result.size
            ))),
            Err(error) if error.cancelled => Err(error),
            Err(error) => {
                let log = pc_tools::shorten(&tail(&self.logs.build, 300), 16_000);
                Err(Error::new(format!("{}\n{log}", error.message)))
            }
        }
    }

    async fn start_server(&self, run: &Run) -> Result<Output> {
        let mut request = run
            .request
            .server
            .clone()
            .ok_or_else(|| Error::new(run.request.server_error.clone()))?;
        if !request.files.is_empty() {
            request.files = self.project_files(run).await?;
        }
        // Der Entwicklungs-Client hat kein Konto. Der Server ist nur auf diesem PC erreichbar.
        request.online = false;
        self.server.stop().await;
        lock(&self.logs.server).clear();
        let jar = self.builder.file_of(&run.id);
        let wait = async {
            self.server.start(request, jar).await?;
            loop {
                let state = lock(&self.logs.server_state).clone();
                match state {
                    Some(state) if state.state == ServerPhase::On => return Ok(()),
                    Some(state) if state.state == ServerPhase::Off => {
                        return Err(Error::new(format!(
                            "{}\n{}",
                            state.text,
                            tail(&self.logs.server, 150)
                        )));
                    }
                    _ => tokio::time::sleep(Duration::from_millis(300)).await,
                }
            }
        };
        let result = tokio::select! {
            result = tokio::time::timeout(SERVER_LIMIT, wait) => {
                result.unwrap_or_else(|_| Err(Error::new("Der Testserver wird nicht fertig.")))
            }
            () = run.cancel.cancelled() => Err(Error::cancelled()),
        };
        if let Err(error) = result {
            self.server.stop().await;
            return Err(error);
        }
        Ok(Output::text(format!(
            "Der Testserver läuft.\n{}",
            tail(&self.logs.server, 60)
        )))
    }

    fn new_server_lines(&self, before: Option<&str>) -> String {
        let log = lock(&self.logs.server);
        let start = before
            .and_then(|line| log.iter().rposition(|other| other == line))
            .map_or(0, |index| index + 1);
        let lines: Vec<&str> = log.iter().skip(start).map(String::as_str).collect();
        if lines.is_empty() {
            return "Gesendet, der Server hat nichts ausgegeben.".into();
        }
        pc_tools::shorten(&lines.join("\n"), 16_000)
    }

    async fn start_minecraft(&self, run: &Run, join_server: bool) -> Result<Output> {
        let plan = run
            .request
            .client
            .clone()
            .ok_or_else(|| Error::new("Für dieses Projekt gibt es keinen passenden Client."))?;
        let join = if join_server {
            let running = lock(&self.logs.server_state)
                .as_ref()
                .is_some_and(|state| state.state == ServerPhase::On);
            let port = run.request.server.as_ref().map(|server| server.port as u16);
            Some(
                port.filter(|_| running)
                    .ok_or_else(|| Error::new("Starte zuerst den Testserver mit server_start."))?,
            )
        } else {
            None
        };
        let (key, files) = match plan.files {
            Some(files) => (format!("client-{}", plan.ver), files),
            None => {
                let files = self.project_files(run).await?;
                self.ask_scripts(run, "minecraft_start", &files).await?;
                (run.id.clone(), files)
            }
        };
        if !key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-.".contains(&b))
        {
            return Err(Error::new("Ungültige Version"));
        }
        lock(&self.logs.minecraft).clear();
        let launch = Launch {
            key,
            files,
            ver: plan.ver,
            join,
        };
        let started = self.minecraft.start(launch, &run.cancel).await;
        if let Err(error) = started {
            if error.cancelled {
                return Err(error);
            }
            let log = pc_tools::shorten(&tail(&self.logs.minecraft, 150), 12_000);
            return Err(Error::new(format!("{}\n{log}", error.message)));
        }
        Ok(Output::text(
            "Das Minecraft-Fenster ist da, das Spiel lädt noch. Warte einige Sekunden und mach dann ein Bildschirmfoto.",
        ))
    }

    fn window_for(&self, target: Target) -> Result<Option<screen::Window>> {
        match target {
            Target::Screen => Ok(None),
            Target::Minecraft => {
                self.minecraft.window().map(Some).ok_or_else(|| {
                    Error::new("Minecraft läuft nicht. Starte es mit minecraft_start.")
                })
            }
        }
    }

    async fn screenshot(&self, run: &Run, target: Target) -> Result<Output> {
        let window = self.window_for(target)?;
        let (png, shot) = blocking(move || screen::capture(window)).await?;
        *lock(&run.shot) = Some(shot);
        Ok(Output {
            text: "Bildschirmfoto".into(),
            image: Some(BASE64.encode(png)),
        })
    }

    async fn input(&self, run: &Arc<Run>, target: Target, actions: &[Action]) -> Result<Output> {
        let window = self.window_for(target)?;
        if target == Target::Screen {
            self.ask(run, "input", format!("{actions:?}")).await?;
        }
        // Ein Bild vom Bildschirm sagt nichts über Punkte im Spielfenster und umgekehrt.
        let shot = lock(&run.shot).filter(|shot| shot.window == window);
        input::perform(actions, window, shot, &run.cancel).await?;
        cancellable(&run.cancel, async {
            tokio::time::sleep(Duration::from_millis(300)).await;
            Ok(())
        })
        .await?;
        self.screenshot(run, target).await
    }
}

fn tail(log: &std::sync::Mutex<std::collections::VecDeque<String>>, count: usize) -> String {
    let log = lock(log);
    if log.is_empty() {
        return "Das Protokoll ist leer.".into();
    }
    let lines: Vec<&str> = log
        .iter()
        .skip(log.len().saturating_sub(count))
        .map(String::as_str)
        .collect();
    lines.join("\n")
}
