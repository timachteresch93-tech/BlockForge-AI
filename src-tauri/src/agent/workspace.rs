//! Projektdateien als echter Ordner, damit Claude normal damit arbeiten kann.
use std::path::Path;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD as BASE64;

use crate::error::{Error, Result};
use crate::paths::{Files, remove_dir, write_files};

/// Ordner aus Builds und Werkzeugen, die nicht zum Projekt gehören.
const IGNORED: [&str; 9] = [
    ".git",
    ".gradle",
    ".idea",
    ".vscode",
    ".claude",
    "build",
    "run",
    "out",
    "node_modules",
];
const MAX_FILE: u64 = 8_000_000;
const MAX_FILES: usize = 2000;

pub fn write(dir: &Path, files: &Files) -> Result<()> {
    remove_dir(dir)?;
    std::fs::create_dir_all(dir)?;
    write_files(dir, files)
}

/// Liest den Ordner zurück. `before` ist der Stand vom Anfang: Was davon noch da ist, aber beim Lesen
/// übersprungen wird (Ordner wie `out`, sehr große Dateien), bleibt erhalten.
pub fn read(dir: &Path, before: &Files) -> Result<Files> {
    let mut files = Files::new();
    collect(dir, "", &mut files)?;
    for (path, content) in before {
        let file = dir.join(path);
        let Ok(info) = std::fs::symlink_metadata(&file) else {
            continue;
        };
        if files.contains_key(path) || !info.is_file() {
            continue;
        }
        let content = if info.len() > MAX_FILE {
            content.clone()
        } else {
            encode(std::fs::read(file)?)
        };
        files.insert(path.clone(), content);
    }
    Ok(files)
}

fn collect(dir: &Path, prefix: &str, files: &mut Files) -> Result<()> {
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let kind = entry.file_type()?;
        let Ok(name) = entry.file_name().into_string() else {
            continue;
        };
        let path = format!("{prefix}{name}");
        // Verknüpfungen könnten auf Dateien außerhalb des Projekts zeigen.
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            if !(prefix.is_empty() && IGNORED.contains(&name.to_lowercase().as_str())) {
                collect(&entry.path(), &format!("{path}/"), files)?;
            }
            continue;
        }
        if entry.metadata()?.len() > MAX_FILE {
            continue;
        }
        if files.len() == MAX_FILES {
            return Err(Error::new("Das Projekt hat zu viele Dateien."));
        }
        files.insert(path, encode(std::fs::read(entry.path())?));
    }
    Ok(())
}

fn encode(bytes: Vec<u8>) -> String {
    match String::from_utf8(bytes) {
        Ok(text) if !text.contains('\0') && !text.starts_with("base64:") => text,
        Ok(text) => format!("base64:{}", BASE64.encode(text)),
        Err(error) => format!("base64:{}", BASE64.encode(error.as_bytes())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn files_survive_the_round_trip() {
        let dir = tempfile::tempdir().unwrap();
        let files = Files::from([
            ("src/Ü.java".into(), "class Ü {}\r\n".into()),
            ("icon.png".into(), "base64:AAH/".into()),
            ("run.txt".into(), "x".into()),
            ("src/build/A.java".into(), "y".into()),
            ("out/keep.txt".into(), "z".into()),
        ]);
        write(dir.path(), &files).unwrap();
        std::fs::create_dir_all(dir.path().join("build/libs")).unwrap();
        std::fs::write(dir.path().join("build/libs/a.jar"), "z").unwrap();
        assert_eq!(read(dir.path(), &files).unwrap(), files);
        std::fs::remove_file(dir.path().join("run.txt")).unwrap();
        assert!(!read(dir.path(), &files).unwrap().contains_key("run.txt"));
        write(dir.path(), &Files::new()).unwrap();
        assert!(read(dir.path(), &files).unwrap().is_empty());
    }
}
