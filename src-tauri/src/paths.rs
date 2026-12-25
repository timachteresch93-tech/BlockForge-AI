//! Ordner der App und Prüfung nicht vertrauenswürdiger Pfade.
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD as BASE64;

use crate::error::{Error, Result, is_locked};

/// Inhalt der Projektdateien, `base64:` am Anfang kennzeichnet Binärdateien.
pub type Files = BTreeMap<String, String>;

#[derive(Debug, Clone)]
pub struct Paths {
    pub root: PathBuf,
    /// Hier landen die fertigen JARs.
    pub output: PathBuf,
}

/// Eigener Datenordner für Testläufe, nur in Entwickler-Builds.
pub fn test_root() -> Option<PathBuf> {
    if !cfg!(debug_assertions) {
        return None;
    }
    std::env::var_os("BLOCKFORGE_DATA_DIR")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
}

impl Paths {
    pub fn from_system() -> Self {
        if let Some(root) = test_root() {
            let output = root.join("output");
            return Self { root, output };
        }
        let local = std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .or_else(dirs::data_local_dir)
            .unwrap_or_else(std::env::temp_dir);
        let root = local.join("BlockForgeAI");
        let output = dirs::document_dir()
            .unwrap_or_else(|| root.join("output"))
            .join("BlockForge AI");
        Self { root, output }
    }
}

pub fn check_id(id: &str) -> Result<()> {
    let valid = (4..=40).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit());
    if valid {
        Ok(())
    } else {
        Err(Error::new("Ungültige Projekt-ID"))
    }
}

/// Liefert den bereinigten relativen Pfad oder `None`, wenn er aus dem Ordner führen könnte.
pub fn relative(path: &str) -> Option<PathBuf> {
    if path.starts_with(['/', '\\']) {
        return None;
    }
    let mut clean = PathBuf::new();
    for part in path.split(['/', '\\']) {
        if part.is_empty() || part == "." {
            continue;
        }
        let forbidden = |c: char| c.is_control() || ":<>\"|?*".contains(c);
        if part.ends_with(['.', ' ']) || part.contains(forbidden) || is_device(part) {
            return None;
        }
        clean.push(part);
    }
    Some(clean)
}

fn is_device(part: &str) -> bool {
    let stem = part.split('.').next().unwrap_or_default().trim_end();
    let name = stem.to_uppercase();
    if matches!(
        name.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) {
        return true;
    }
    ["COM", "LPT"].iter().any(|port| {
        name.strip_prefix(port).is_some_and(|rest| {
            let mut chars = rest.chars();
            let digit = chars.next();
            chars.next().is_none() && digit.is_some_and(|c| c.is_ascii_digit() || "¹²³".contains(c))
        })
    })
}

/// Schreibt Projektdateien, alle Pfade werden vor dem ersten Schreiben geprüft.
pub fn write_files(dir: &Path, files: &Files) -> Result<()> {
    let mut checked = Vec::with_capacity(files.len());
    for (name, content) in files {
        let path = relative(name)
            .filter(|p| !p.as_os_str().is_empty() && !name.ends_with(['/', '\\']))
            .ok_or_else(|| Error::new(format!("Ungültiger Dateipfad: {name}")))?;
        let bytes = match content.strip_prefix("base64:") {
            Some(data) => BASE64
                .decode(data)
                .map_err(|_| Error::new(format!("Die Datei {name} ist beschädigt.")))?,
            None => content.as_bytes().to_vec(),
        };
        checked.push((dir.join(path), bytes));
    }
    for (path, bytes) in checked {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(path, bytes)?;
    }
    Ok(())
}

/// Wiederholt Dateiaktionen kurz, weil Virenscanner neue Dateien oft einen Moment sperren.
pub fn retry<T>(action: impl Fn() -> std::io::Result<T>) -> std::io::Result<T> {
    let mut attempt = 0;
    loop {
        match action() {
            Err(error) if attempt < 12 && is_locked(&error) => {
                attempt += 1;
                std::thread::sleep(Duration::from_millis(250));
            }
            result => return result,
        }
    }
}

pub fn remove_dir(dir: &Path) -> Result<()> {
    retry(|| match std::fs::remove_dir_all(dir) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        // Ein Ordner kann kurz als „nicht leer“ gelten, während Windows noch löscht.
        Err(error) if error.kind() == std::io::ErrorKind::DirectoryNotEmpty => {
            Err(std::io::ErrorKind::PermissionDenied.into())
        }
        result => result,
    })?;
    Ok(())
}

pub fn remove_file(file: &Path) -> Result<()> {
    retry(|| match std::fs::remove_file(file) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        result => result,
    })?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_normal_paths() {
        for path in [
            "build.gradle",
            "src/main/java/de/test/Main.java",
            "src\\main\\plugin.yml",
            "./a/.gitignore",
            "common/console.txt",
            "com10.txt",
        ] {
            assert!(relative(path).is_some(), "{path}");
        }
    }

    #[test]
    fn rejects_dangerous_paths() {
        for path in [
            "../a",
            "a/../../b",
            "a\\..\\b",
            "/etc/x",
            "\\\\server\\share",
            "C:/x",
            "C:x",
            "a.txt:stream",
            "CON",
            "src/nul.txt",
            "aux.java",
            "x/COM1",
            "lpt¹.txt",
            "con .txt",
            "a./b",
            "a /b",
            ".../x",
            "a\0b",
            "a?b",
        ] {
            assert!(relative(path).is_none(), "{path}");
        }
    }

    #[test]
    fn checks_project_ids() {
        assert!(check_id("my2vsh2m66pqs").is_ok());
        for id in ["", "abc", "ABCD", "ab-cd", "../..", &"a".repeat(41)] {
            assert!(check_id(id).is_err(), "{id}");
        }
    }

    #[test]
    fn writes_text_and_binary_but_nothing_when_one_path_is_bad() {
        let dir = tempfile::tempdir().unwrap();
        let mut files = Files::from([
            ("a/b.txt".into(), "Grüße".into()),
            ("c.bin".into(), "base64:AAEC".into()),
        ]);
        write_files(dir.path(), &files).unwrap();
        assert_eq!(
            std::fs::read_to_string(dir.path().join("a/b.txt")).unwrap(),
            "Grüße"
        );
        assert_eq!(std::fs::read(dir.path().join("c.bin")).unwrap(), [0, 1, 2]);

        let other = tempfile::tempdir().unwrap();
        files.insert("../x".into(), String::new());
        assert!(write_files(other.path(), &files).is_err());
        assert_eq!(std::fs::read_dir(other.path()).unwrap().count(), 0);
    }
}
