//! Java und Gradle, einmalig geladen und danach wiederverwendet.
use std::path::{Path, PathBuf};

use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

use crate::archive::unzip;
use crate::download::Download;
use crate::error::{Error, Result};
use crate::events::{Report, SharedReport};
use crate::paths::{remove_dir, remove_file, retry};
use crate::task::{blocking, cancellable, check};

struct Tool {
    name: &'static str,
    dir: &'static str,
    url: &'static str,
    sha256: &'static str,
}

const JDK_25: Tool = Tool {
    name: "Java 25",
    dir: "jdk-25.0.5.1",
    url: "https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jdk_x64_windows_hotspot_25.0.5.1_2.zip",
    sha256: "849d380ab0a64d9098e7d3a2de28beb73841c3b255c8284f019ccd8748c5eb5b",
};
const JRE_21: Tool = Tool {
    name: "Java 21",
    dir: "jre-21.0.13.1",
    url: "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jre_x64_windows_hotspot_21.0.13.1_2.zip",
    sha256: "e15ee1e54a5a3b38027a09cedfa87bc3348d7dd3ce50866dd3d9671d7fffc6c1",
};
const JRE_17: Tool = Tool {
    name: "Java 17",
    dir: "jre-17.0.21.1",
    url: "https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jre_x64_windows_hotspot_17.0.21.1_2.zip",
    sha256: "739d8f2fd286dc2736d55cc8c9260980baefd275ad48cda242335bb0f08e0795",
};
const GRADLE: Tool = Tool {
    name: "Gradle 9.9.4",
    dir: "gradle-9.9.4",
    url: "https://services.gradle.org/distributions/gradle-9.9.4-bin.zip",
    sha256: "b2e9488498a2495d12f499d55c9a16fc48b1961ef051d384e13276e333de9f9b",
};

pub struct Toolchain {
    dir: PathBuf,
    /// Build und Testserver dürfen nicht gleichzeitig dasselbe Werkzeug laden.
    gate: Mutex<()>,
}

impl Toolchain {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            gate: Mutex::new(()),
        }
    }

    pub fn jdk(&self) -> PathBuf {
        self.dir.join(JDK_25.dir)
    }

    pub fn gradle(&self) -> PathBuf {
        self.dir.join(GRADLE.dir).join("bin").join("gradle.bat")
    }

    pub fn ready(&self) -> bool {
        java_exe(&self.jdk()).is_file() && self.gradle().is_file()
    }

    pub async fn install_build_tools(
        &self,
        report: &SharedReport,
        cancel: &CancellationToken,
    ) -> Result<()> {
        self.install(&JDK_25, report, cancel).await?;
        self.install(&GRADLE, report, cancel).await?;
        Ok(())
    }

    /// Liefert java.exe in der gewünschten Hauptversion und lädt sie bei Bedarf.
    pub async fn java(
        &self,
        version: u32,
        report: &SharedReport,
        cancel: &CancellationToken,
    ) -> Result<PathBuf> {
        let tool = match version {
            25.. => &JDK_25,
            21.. => &JRE_21,
            _ => &JRE_17,
        };
        Ok(java_exe(&self.install(tool, report, cancel).await?))
    }

    async fn install(
        &self,
        tool: &'static Tool,
        report: &SharedReport,
        cancel: &CancellationToken,
    ) -> Result<PathBuf> {
        let _gate = cancellable(cancel, async { Ok(self.gate.lock().await) }).await?;
        let target = self.dir.join(tool.dir);
        if target.is_dir() {
            return Ok(target);
        }
        let zip = self.dir.join(format!("{}.zip", tool.dir));
        let download = Download {
            name: tool.name,
            url: tool.url,
            hash: Some(tool.sha256),
            target: &zip,
        };
        download.run(report.as_ref(), cancel).await?;
        let (dir, report, cancel) = (target.clone(), report.clone(), cancel.clone());
        blocking(move || unpack(tool.name, &zip, &dir, report.as_ref(), &cancel)).await?;
        Ok(target)
    }
}

fn java_exe(dir: &Path) -> PathBuf {
    dir.join("bin").join("java.exe")
}

/// Das Archiv enthält genau einen Ordner, sein Inhalt wird zu `target`.
fn unpack(
    name: &str,
    zip: &Path,
    target: &Path,
    report: Report,
    cancel: &CancellationToken,
) -> Result<()> {
    let temp = target.with_extension("tmp");
    remove_dir(&temp)?;
    unzip(name, zip, &temp, report, cancel)?;
    check(cancel)?;
    let inner = std::fs::read_dir(&temp)?
        .flatten()
        .map(|entry| entry.path())
        .find(|path| path.is_dir())
        .ok_or_else(|| Error::new(format!("{name}: Das Archiv ist beschädigt.")))?;
    retry(|| std::fs::rename(&inner, target))?;
    remove_dir(&temp)?;
    remove_file(zip)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::archive::tests::make_zip;

    #[test]
    fn unpacks_the_inner_folder() {
        let dir = tempfile::tempdir().unwrap();
        let zip = dir.path().join("jdk.zip");
        make_zip(&zip, &[("jdk-1+2/bin/java.exe", "x")]);
        let target = dir.path().join("jdk-25.0.5.1");
        unpack("Java", &zip, &target, &|_, _| {}, &CancellationToken::new()).unwrap();
        assert!(java_exe(&target).is_file());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}
