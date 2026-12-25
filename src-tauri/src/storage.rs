//! Gespeicherter Zustand der Oberfläche (Projekte, Verlauf, Einstellungen).
use std::fs::File;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::de::IgnoredAny;

use crate::error::{Error, Result};
use crate::paths::{remove_file, retry};
use crate::task::lock;

/// Alle Methoden blockieren, deshalb nur über `task::blocking` aufrufen.
pub struct Storage {
    root: PathBuf,
    gate: Mutex<()>,
}

impl Storage {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            gate: Mutex::new(()),
        }
    }

    fn state(&self) -> PathBuf {
        self.root.join("state.json")
    }

    fn backup(&self) -> PathBuf {
        self.root.join("state.bak.json")
    }

    /// Liefert den letzten Stand oder die Sicherung, wenn die Datei beschädigt ist oder fehlt.
    pub fn load(&self) -> Result<Option<String>> {
        let _gate = lock(&self.gate);
        // Lesefehler werden gemeldet: Ein leerer Start würde vorhandene Projekte überschreiben.
        if let Some(json) = read_json(&self.state())? {
            return Ok(Some(json));
        }
        match read_json(&self.backup())? {
            None if self.state().exists() || self.backup().exists() => {
                Err(Error::new("Die gespeicherten Daten sind beschädigt."))
            }
            backup => Ok(backup),
        }
    }

    pub fn save(&self, json: &str) -> Result<()> {
        if !is_json(json) {
            return Err(Error::new(
                "Der Zustand ist beschädigt und wurde nicht gespeichert.",
            ));
        }
        let _gate = lock(&self.gate);
        std::fs::create_dir_all(&self.root)?;
        let (state, temp) = (self.state(), self.root.join("state.tmp.json"));
        let mut file = File::create(&temp)?;
        file.write_all(json.as_bytes())?;
        file.sync_all()?;
        drop(file);
        make_writable(&state)?;
        make_writable(&self.backup())?;
        // Eine beschädigte Datei darf die gute Sicherung nicht ersetzen.
        if read_json(&state)?.is_some() {
            retry(|| std::fs::rename(&state, self.backup()))?;
        }
        retry(|| std::fs::rename(&temp, &state))?;
        Ok(())
    }

    pub fn clear(&self) -> Result<()> {
        let _gate = lock(&self.gate);
        // Zuerst die Sicherung, sonst käme sie nach einem Abbruch beim nächsten Start zurück.
        remove_file(&self.backup())?;
        remove_file(&self.state())
    }
}

/// Ein Schreibschutz würde das Ersetzen der Datei verhindern.
#[allow(clippy::permissions_set_readonly_false)]
fn make_writable(path: &Path) -> Result<()> {
    let Ok(meta) = std::fs::metadata(path) else {
        return Ok(());
    };
    let mut permissions = meta.permissions();
    if permissions.readonly() {
        permissions.set_readonly(false);
        std::fs::set_permissions(path, permissions)?;
    }
    Ok(())
}

fn is_json(text: &str) -> bool {
    serde_json::from_str::<IgnoredAny>(text).is_ok()
}

/// `None`, wenn die Datei fehlt oder kein gültiges JSON enthält.
fn read_json(path: &Path) -> Result<Option<String>> {
    match retry(|| std::fs::read(path)) {
        Ok(bytes) => Ok(String::from_utf8(bytes).ok().filter(|text| is_json(text))),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn storage() -> (tempfile::TempDir, Storage) {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::new(dir.path().join("daten"));
        (dir, storage)
    }

    #[test]
    fn saves_and_loads() {
        let (_dir, storage) = storage();
        assert_eq!(storage.load(), Ok(None));
        storage.save(r#"{"a":"ä"}"#).unwrap();
        storage.save(r#"{"a":2}"#).unwrap();
        assert_eq!(storage.load().unwrap().unwrap(), r#"{"a":2}"#);
        let backup = std::fs::read_to_string(storage.backup()).unwrap();
        assert_eq!(backup, r#"{"a":"ä"}"#);
        assert!(!storage.root.join("state.tmp.json").exists());
    }

    #[test]
    fn falls_back_to_the_backup() {
        let (_dir, storage) = storage();
        storage.save("1").unwrap();
        storage.save("2").unwrap();
        for broken in ["{\"a\":", "", "\0\0\0"] {
            std::fs::write(storage.state(), broken).unwrap();
            assert_eq!(storage.load().unwrap().unwrap(), "1");
        }
        std::fs::remove_file(storage.state()).unwrap();
        assert_eq!(storage.load().unwrap().unwrap(), "1");
    }

    #[test]
    fn a_broken_file_never_replaces_the_backup() {
        let (_dir, storage) = storage();
        storage.save("1").unwrap();
        storage.save("2").unwrap();
        std::fs::write(storage.state(), "{kaputt").unwrap();
        storage.save("3").unwrap();
        assert_eq!(std::fs::read_to_string(storage.backup()).unwrap(), "1");
        assert_eq!(storage.load().unwrap().unwrap(), "3");
        assert!(storage.save("{kaputt").is_err());
        assert_eq!(storage.load().unwrap().unwrap(), "3");
    }

    #[test]
    fn saves_over_write_protected_files() {
        let (_dir, storage) = storage();
        storage.save("1").unwrap();
        storage.save("2").unwrap();
        for path in [storage.state(), storage.backup()] {
            let mut permissions = std::fs::metadata(&path).unwrap().permissions();
            permissions.set_readonly(true);
            std::fs::set_permissions(&path, permissions).unwrap();
        }
        for json in ["3", "4", "5"] {
            storage.save(json).unwrap();
        }
        assert_eq!(storage.load().unwrap().unwrap(), "5");
    }

    #[test]
    fn reports_unreadable_data_until_it_is_replaced() {
        let (_dir, storage) = storage();
        storage.save("1").unwrap();
        std::fs::write(storage.state(), "{kaputt").unwrap();
        assert!(storage.load().is_err());
        storage.save("2").unwrap();
        assert_eq!(storage.load().unwrap().unwrap(), "2");
        storage.save("3").unwrap();
        storage.clear().unwrap();
        assert_eq!(storage.load(), Ok(None));
    }
}
