//! Allgemeine Werkzeuge für den PC: PowerShell und Dateien.
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD as BASE64;

use super::Run;
use crate::error::{Error, Result};
use crate::events::{LogKind, LogLine};
use crate::process;
use crate::task::{blocking, lock};

const MAX_OUTPUT: usize = 30_000;
const MAX_READ: u64 = 10_000_000;

/// Kürzt in der Mitte, Anfang und Ende sind bei Ausgaben am wichtigsten.
pub fn shorten(text: &str, max: usize) -> String {
    let count = text.chars().count();
    if count <= max {
        return text.to_string();
    }
    let head: String = text.chars().take(max / 3).collect();
    let tail: String = text.chars().skip(count - (max - max / 3)).collect();
    format!("{head}\n… {} Zeichen ausgelassen …\n{tail}", count - max)
}

/// Absoluter Pfad ohne `..`. Relative Angaben beziehen sich auf das Projekt.
pub fn resolve(run: &Run, path: &str) -> Result<PathBuf> {
    if path.trim().is_empty() || path.contains('\0') {
        return Err(Error::new("Der Pfad ist leer oder ungültig."));
    }
    let full = std::path::absolute(run.dir.join(path.trim()))?;
    // `absolute` löst `..` unter Windows schon auf, hier nur zur Sicherheit.
    if full.components().any(|part| part == Component::ParentDir) {
        return Err(Error::new("Der Pfad ist ungültig."));
    }
    Ok(full)
}

/// Liegt der Pfad wirklich im Projektordner, auch nach dem Auflösen von Verknüpfungen?
pub fn is_inside(run: &Run, path: &Path) -> bool {
    let Ok(root) = run.dir.canonicalize() else {
        return false;
    };
    let mut existing = path;
    loop {
        if let Ok(real) = existing.canonicalize() {
            return real.starts_with(&root);
        }
        match existing.parent() {
            Some(parent) => existing = parent,
            None => return false,
        }
    }
}

pub async fn powershell(run: &Run, command: &str, seconds: u64) -> Result<String> {
    if command.trim().is_empty() {
        return Err(Error::new("Der Befehl ist leer."));
    }
    // Als Base64, damit Anführungszeichen und Umlaute unverändert ankommen.
    let script = format!(
        "$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8;$OutputEncoding=[Text.Encoding]::UTF8;\n{command}\nif ($LASTEXITCODE) {{ exit $LASTEXITCODE }}"
    );
    let utf16: Vec<u8> = script.encode_utf16().flat_map(u16::to_le_bytes).collect();
    let mut cmd = process::command("powershell.exe", &run.dir);
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-OutputFormat",
        "Text",
        "-ExecutionPolicy",
        "Bypass",
        "-EncodedCommand",
        &BASE64.encode(utf16),
    ]);
    let lines = Arc::new(Mutex::new(Vec::new()));
    let sink = lines.clone();
    // Eigenes Ende statt `timeout`, damit auch Unterprozesse beendet werden.
    let limit = run.cancel.child_token();
    let timer = limit.clone();
    let clock = tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(seconds.clamp(1, 600))).await;
        timer.cancel();
    });
    let result = process::run_logged(
        &mut cmd,
        &limit,
        move |line| lock(&sink).push(line.line),
        |line, _| LogLine::new(line, LogKind::Plain),
    )
    .await;
    clock.abort();
    let output = shorten(&lock(&lines).join("\n"), MAX_OUTPUT);
    match result {
        Ok(0) if output.is_empty() => Ok("Fertig, ohne Ausgabe.".into()),
        Ok(0) => Ok(output),
        Ok(code) => Err(Error::new(format!("Code {code}\n{output}"))),
        Err(_) if run.cancel.is_cancelled() => Err(Error::cancelled()),
        Err(error) if error.cancelled => Err(Error::new(format!(
            "Nach {seconds} Sekunden abgebrochen.\n{output}"
        ))),
        Err(error) => Err(error),
    }
}

fn read_text(path: &Path) -> Result<String> {
    if std::fs::metadata(path)?.len() > MAX_READ {
        return Err(Error::new(
            "Die Datei ist zu groß. Lies sie mit PowerShell in Teilen.",
        ));
    }
    String::from_utf8(std::fs::read(path)?).map_err(|_| Error::new("Das ist keine Textdatei."))
}

pub async fn read_file(path: PathBuf, offset: usize, limit: usize) -> Result<String> {
    blocking(move || {
        if path.is_dir() {
            let mut names: Vec<String> = std::fs::read_dir(&path)?
                .flatten()
                .map(|entry| {
                    let slash = if entry.path().is_dir() { "/" } else { "" };
                    format!("{}{slash}", entry.file_name().to_string_lossy())
                })
                .collect();
            names.sort();
            return Ok(shorten(&names.join("\n"), MAX_OUTPUT));
        }
        let text = read_text(&path)?;
        let total = text.lines().count();
        let start = offset.max(1) - 1;
        let part: Vec<&str> = text.lines().skip(start).take(limit).collect();
        let end = start + part.len();
        let mut part = shorten(&part.join("\n"), MAX_OUTPUT * 2);
        if end < total {
            part.push_str(&format!("\n… bis Zeile {end} von {total}"));
        }
        Ok(part)
    })
    .await
}

pub async fn write_file(path: PathBuf, content: String) -> Result<String> {
    blocking(move || {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(&path, content)?;
        Ok("Gespeichert.".into())
    })
    .await
}

pub async fn edit_file(path: PathBuf, old: String, new: String) -> Result<String> {
    blocking(move || {
        let mut text = read_text(&path)?;
        let (mut old, mut new) = (old, new);
        // Claude schreibt nur \n. In Dateien mit Windows-Umbrüchen muss die Suche dazu passen.
        if text.contains("\r\n") && !old.contains('\r') {
            old = old.replace('\n', "\r\n");
            new = new.replace('\n', "\r\n");
        }
        match if old.is_empty() {
            0
        } else {
            text.matches(&old).count()
        } {
            1 => text = text.replacen(&old, &new, 1),
            0 => return Err(Error::new("Der alte Text kommt in der Datei nicht vor.")),
            count => {
                return Err(Error::new(format!(
                    "Der alte Text kommt {count}-mal vor. Nimm mehr Text drumherum dazu."
                )));
            }
        }
        std::fs::write(&path, text)?;
        Ok("Geändert.".into())
    })
    .await
}
