//! Claude Code des Nutzers finden, prüfen und als Unterprozess steuern.
//! Zugangsdaten liest BlockForge nie, die Anmeldung erledigt das Programm selbst.
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

use super::{Agent, Run, mcp};
use crate::error::{Error, Result};
use crate::ollama::Ndjson;
use crate::process;

/// Ab hier gibt es alle benutzten Schalter.
const MIN_VERSION: [u32; 3] = [2, 1, 259];
const CREATE_NEW_CONSOLE: u32 = 0x10;

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliStatus {
    pub installed: bool,
    pub version: String,
    pub outdated: bool,
    pub logged_in: bool,
    /// Art der Anmeldung laut Claude Code, zum Beispiel `claude.ai` oder `api_key`
    pub auth: String,
}

fn candidates() -> Vec<PathBuf> {
    let from_path = std::env::var_os("PATH")
        .map(|path| std::env::split_paths(&path).collect::<Vec<_>>())
        .unwrap_or_default();
    let dir = |name: &str| std::env::var_os(name).map(PathBuf::from);
    let mut files: Vec<PathBuf> = Vec::new();
    for folder in from_path {
        // Nur absolute Ordner, sonst könnte ein Projekt sein eigenes claude.exe unterschieben.
        if folder.is_absolute() {
            files.push(folder.join("claude.exe"));
            files.push(folder.join("node_modules/@anthropic-ai/claude-code/bin/claude.exe"));
        }
    }
    if let Some(home) = dir("USERPROFILE") {
        files.push(home.join(".local/bin/claude.exe"));
    }
    if let Some(roaming) = dir("APPDATA") {
        files.push(roaming.join("npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe"));
    }
    if let Some(local) = dir("LOCALAPPDATA") {
        files.push(local.join(
            "Microsoft/WinGet/Packages/Anthropic.ClaudeCode_Microsoft.Winget.Source_8wekyb3d8bbwe/claude.exe",
        ));
    }
    files
}

fn find() -> Option<PathBuf> {
    candidates().into_iter().find(|file| file.is_file())
}

fn command(exe: &Path, dir: &Path) -> tokio::process::Command {
    let mut command = process::command(exe, dir);
    // Sonst hält sich Claude Code für einen Unterprozess von sich selbst.
    for name in [
        "CLAUDECODE",
        "CLAUDE_CODE_ENTRYPOINT",
        "CLAUDE_CODE_SESSION_ID",
    ] {
        command.env_remove(name);
    }
    command
}

async fn output(exe: &Path, args: &[&str]) -> Option<String> {
    let mut command = command(exe, &std::env::temp_dir());
    let mut process = process::spawn(command.args(args)).ok()?;
    let mut stdout = process.child.stdout.take()?;
    let read = async {
        let mut text = Vec::new();
        stdout.read_to_end(&mut text).await.ok()?;
        String::from_utf8(text).ok()
    };
    tokio::time::timeout(Duration::from_secs(20), read)
        .await
        .ok()?
}

fn version_of(text: &str) -> Option<[u32; 3]> {
    let mut parts = text.split_whitespace().next()?.split('.');
    let mut next = || parts.next()?.parse().ok();
    Some([next()?, next()?, next()?])
}

pub async fn status() -> CliStatus {
    let Some(exe) = find() else {
        return CliStatus::default();
    };
    let (version, auth) = tokio::join!(
        output(&exe, &["--version"]),
        output(&exe, &["auth", "status", "--json"])
    );
    let version = version.unwrap_or_default();
    let auth: Value = serde_json::from_str(&auth.unwrap_or_default()).unwrap_or_default();
    let number = version_of(&version);
    CliStatus {
        installed: true,
        version: number
            .map(|v| v.map(|part| part.to_string()).join("."))
            .unwrap_or_default(),
        outdated: number.is_none_or(|version| version < MIN_VERSION),
        logged_in: auth["loggedIn"] == true,
        auth: auth["authMethod"].as_str().unwrap_or_default().to_string(),
    }
}

/// Öffnet ein sichtbares Fenster, damit der Nutzer sieht, was passiert.
fn open_console(mut command: std::process::Command) -> Result<()> {
    use std::os::windows::process::CommandExt;
    command
        .creation_flags(CREATE_NEW_CONSOLE)
        .spawn()
        .map(drop)
        .map_err(Error::from)
}

/// Offizielles Installationsprogramm von Anthropic.
pub fn install() -> Result<()> {
    let mut command = std::process::Command::new("powershell.exe");
    command.args([
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        "irm https://claude.ai/install.ps1 | iex; Read-Host 'Fertig. Druecke Enter und kehre zu BlockForge AI zurueck'",
    ]);
    open_console(command)
}

pub fn login() -> Result<()> {
    let exe = find().ok_or_else(missing)?;
    let mut command = std::process::Command::new(exe);
    command.args(["auth", "login"]);
    open_console(command)
}

fn missing() -> Error {
    Error::new("Claude Code ist nicht installiert.")
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliRequest {
    /// Inhaltsblöcke der Nachricht im Format der Messages-Schnittstelle
    pub content: Value,
    pub system: String,
    pub model: String,
    /// Frühere Sitzung dieses Projekts fortsetzen
    pub session: Option<String>,
}

fn arguments(request: &CliRequest, run: &Run, config: &Path) -> Vec<String> {
    let mut args: Vec<String> = [
        "-p",
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--verbose",
        "--include-partial-messages",
        // Einstellungen und Hooks aus dem Projekt sind nicht vertrauenswürdig.
        "--setting-sources",
        "user",
        "--strict-mcp-config",
        "--allowedTools",
        "mcp__blockforge",
        "--disallowedTools",
        "AskUserQuestion,EnterPlanMode,EnterWorktree",
        "--permission-mode",
        if run.request.full_access {
            "bypassPermissions"
        } else {
            "acceptEdits"
        },
    ]
    .map(String::from)
    .into();
    if !run.request.full_access {
        args.extend(["--permission-prompt-tool", "mcp__blockforge__approve"].map(String::from));
    }
    args.extend(["--mcp-config".into(), config.display().to_string()]);
    args.extend(["--append-system-prompt".into(), request.system.clone()]);
    args.extend(["--model".into(), request.model.clone()]);
    if let Some(session) = &request.session {
        args.extend(["--resume".into(), session.clone()]);
    }
    args
}

/// Schickt eine Nachricht an Claude Code und meldet jede Zeile der Antwort.
pub async fn chat(agent: &Arc<Agent>, request: CliRequest, on_event: impl Fn(Value)) -> Result<()> {
    let run = agent.current()?;
    if request
        .session
        .as_deref()
        .is_some_and(|id| uuid::Uuid::parse_str(id).is_err())
        || !request
            .model
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-.".contains(&b))
    {
        return Err(Error::new("Ungültige Angaben"));
    }
    let exe = find().ok_or_else(missing)?;
    let endpoint = mcp::serve(agent.clone()).await?;
    let config = run.dir.with_extension("mcp.json");
    let servers = json!({ "mcpServers": { "blockforge": {
        "type": "http",
        "url": endpoint.url,
        "headers": { "Authorization": format!("Bearer {}", endpoint.token) },
    } } });
    tokio::fs::write(&config, servers.to_string()).await?;

    let mut command = command(&exe, &run.dir);
    command
        .args(arguments(&request, &run, &config))
        .stdin(Stdio::piped())
        // Builds, Spielstart und Rückfragen dürfen länger dauern.
        .env("MCP_TOOL_TIMEOUT", "3600000")
        // Sonst muss Claude die Werkzeuge von BlockForge erst suchen.
        .env("ENABLE_TOOL_SEARCH", "false");
    let result = talk(&mut command, &run, request.content, on_event).await;
    let _ = tokio::fs::remove_file(&config).await;
    result
}

async fn talk(
    command: &mut tokio::process::Command,
    run: &Run,
    content: Value,
    on_event: impl Fn(Value),
) -> Result<()> {
    let mut process = process::spawn(command)?;
    let (Some(mut stdin), Some(mut stdout), Some(mut stderr)) = (
        process.child.stdin.take(),
        process.child.stdout.take(),
        process.child.stderr.take(),
    ) else {
        return Err(Error::new("Claude Code konnte nicht gestartet werden."));
    };
    let message = json!({ "type": "user", "message": { "role": "user", "content": content } });
    let work = async {
        let write = async move {
            let _ = stdin.write_all(format!("{message}\n").as_bytes()).await;
            // Mit dem Ende der Eingabe beendet sich Claude Code nach der Antwort.
            drop(stdin);
        };
        let read = async {
            let mut lines = Ndjson::default();
            let mut buffer = vec![0; 64 * 1024];
            let mut finished = false;
            loop {
                let count = stdout.read(&mut buffer).await?;
                if count == 0 {
                    return Ok::<_, Error>(finished);
                }
                for value in lines.push(&buffer[..count])? {
                    finished |= value["type"] == "result";
                    // Ergebnisse der Werkzeuge enthalten ganze Bilder und werden nicht angezeigt.
                    if value["type"] != "user" {
                        on_event(value);
                    }
                }
            }
        };
        let errors = async {
            let mut text = Vec::new();
            let _ = (&mut stderr).take(64 * 1024).read_to_end(&mut text).await;
            // Rest verwerfen, sonst bleibt das Programm an einer vollen Leitung hängen.
            let _ = tokio::io::copy(&mut stderr, &mut tokio::io::sink()).await;
            String::from_utf8_lossy(&text).trim().to_string()
        };
        let ((), finished, errors) = tokio::join!(write, read, errors);
        Ok::<_, Error>((finished?, errors))
    };
    let result = tokio::select! {
        result = work => result,
        () = run.cancel.cancelled() => Err(Error::cancelled()),
    };
    process.kill();
    let _ = process.wait().await;
    let (finished, errors) = result?;
    if finished {
        return Ok(());
    }
    let last = errors.lines().last().unwrap_or("Keine Antwort");
    Err(Error::new(format!(
        "Claude Code hat sich unerwartet beendet: {}",
        last.chars().take(300).collect::<String>()
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_versions() {
        assert_eq!(version_of("2.1.358 (Claude Code)"), Some([2, 1, 358]));
        assert!(version_of("2.1.99").unwrap() < MIN_VERSION);
        assert!(version_of("3.0.0").unwrap() > MIN_VERSION);
        assert_eq!(version_of("kaputt"), None);
    }
}
