//! Entpackt ZIP-Archive, ohne Pfade außerhalb des Zielordners zuzulassen.
use std::fs::File;
use std::io::{BufReader, Read, Write};
use std::path::Path;

use tokio_util::sync::CancellationToken;
use zip::ZipArchive;

use crate::error::{Error, Result};
use crate::events::Report;
use crate::paths::relative;
use crate::task::check;

/// Blockiert, deshalb nur über `task::blocking` aufrufen.
pub fn unzip(
    name: &str,
    zip: &Path,
    dir: &Path,
    report: Report,
    cancel: &CancellationToken,
) -> Result<()> {
    let broken = |_| Error::new(format!("{name}: Das Archiv ist beschädigt."));
    let mut archive = ZipArchive::new(BufReader::new(File::open(zip)?)).map_err(broken)?;
    let mut total = 0;
    for index in 0..archive.len() {
        total += archive.by_index_raw(index).map_err(broken)?.size();
    }
    let (mut done, mut last) = (0, -1);
    let mut buffer = vec![0; 256 * 1024];
    std::fs::create_dir_all(dir)?;
    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(broken)?;
        let entry_name = entry.name().map_err(broken)?.into_owned();
        let path = relative(&entry_name).ok_or_else(|| Error::new("Ungültiger Pfad im Archiv"))?;
        let path = dir.join(path);
        if entry_name.ends_with(['/', '\\']) {
            std::fs::create_dir_all(path)?;
            continue;
        }
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut output = File::create(path)?;
        loop {
            check(cancel)?;
            let count = entry.read(&mut buffer)?;
            if count == 0 {
                break;
            }
            output.write_all(&buffer[..count])?;
            done += count as u64;
            let pct = (done * 100 / total.max(1)).min(100) as i32;
            if pct != last {
                last = pct;
                report(&format!("{name} wird entpackt"), pct);
            }
        }
    }
    Ok(())
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use zip::write::{SimpleFileOptions, ZipWriter};

    pub fn make_zip(path: &Path, entries: &[(&str, &str)]) {
        let mut writer = ZipWriter::new(File::create(path).unwrap());
        for (name, content) in entries {
            writer
                .start_file(*name, SimpleFileOptions::default())
                .unwrap();
            writer.write_all(content.as_bytes()).unwrap();
        }
        writer.finish().unwrap();
    }

    #[test]
    fn unpacks_files() {
        let dir = tempfile::tempdir().unwrap();
        let zip = dir.path().join("a.zip");
        make_zip(&zip, &[("x/y.txt", "hallo"), ("z.txt", "")]);
        let out = dir.path().join("out");
        unzip("Test", &zip, &out, &|_, _| {}, &CancellationToken::new()).unwrap();
        assert_eq!(
            std::fs::read_to_string(out.join("x/y.txt")).unwrap(),
            "hallo"
        );
        assert!(out.join("z.txt").exists());
    }

    #[test]
    fn blocks_zip_slip() {
        let dir = tempfile::tempdir().unwrap();
        for bad in [
            "../evil.txt",
            "a/../../evil.txt",
            "..\\evil.txt",
            "C:/evil.txt",
            "/evil.txt",
        ] {
            let zip = dir.path().join("a.zip");
            make_zip(&zip, &[(bad, "x")]);
            let out = dir.path().join("out");
            let result = unzip("Test", &zip, &out, &|_, _| {}, &CancellationToken::new());
            assert!(result.is_err(), "{bad}");
            assert!(!dir.path().join("evil.txt").exists());
        }
    }

    #[test]
    fn stops_when_cancelled() {
        let dir = tempfile::tempdir().unwrap();
        let zip = dir.path().join("a.zip");
        make_zip(&zip, &[("a.txt", "x")]);
        let cancel = CancellationToken::new();
        cancel.cancel();
        let result = unzip("Test", &zip, &dir.path().join("out"), &|_, _| {}, &cancel);
        assert!(result.unwrap_err().cancelled);
    }
}
