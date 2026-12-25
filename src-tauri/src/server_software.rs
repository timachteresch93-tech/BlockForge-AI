//! Findet und lädt die passende Server-Software und liefert ihre Startparameter.
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use serde::Deserialize;
use serde_json::Value;
use tokio_util::sync::CancellationToken;

use crate::download::{Download, text};
use crate::error::{Error, Result};
use crate::events::{Emit, Event, LogKind, LogLine, SharedReport};
use crate::paths::{remove_file, write_files};
use crate::process;
use crate::server_config::{classify, clean_line};
use crate::task::blocking;

const FABRIC_LOADER: &str = "0.20.1";
const FABRIC_INSTALLER: &str = "2.0.1";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ServerKind {
    Paper,
    Folia,
    Purpur,
    Velocity,
    Vanilla,
    Fabric,
    Forge,
    Neoforge,
}

impl ServerKind {
    /// Ordner, in den die gebaute JAR gehört.
    pub fn jar_folder(self) -> &'static str {
        match self {
            Self::Fabric | Self::Forge | Self::Neoforge => "mods",
            _ => "plugins",
        }
    }
}

pub struct Software<'a> {
    pub kind: ServerKind,
    pub version: &'a str,
    pub loader: &'a str,
    /// Ordner dieses Testservers
    pub dir: &'a Path,
    /// Gemeinsamer Ordner für geladene Server-Dateien
    pub cache: &'a Path,
    pub java: &'a Path,
    pub report: &'a SharedReport,
    pub emit: &'a Emit,
    pub cancel: &'a CancellationToken,
}

impl Software<'_> {
    pub async fn launch_args(&self) -> Result<Vec<OsString>> {
        (self.report)("Passende Server-Version wird gesucht", -1);
        let version = self.version;
        let jar = match self.kind {
            ServerKind::Paper => self.paper("paper").await?,
            ServerKind::Folia => self.paper("folia").await?,
            ServerKind::Velocity => self.paper("velocity").await?,
            ServerKind::Purpur => {
                let base = format!("https://api.purpurmc.org/v2/purpur/{version}");
                let info = self.json(&format!("{base}/latest")).await?;
                let build = field(&info, "/build")?;
                let url = format!("{base}/{build}/download");
                let name = format!("purpur-{version}-{build}.jar");
                self.cached(&name, &url, field(&info, "/md5")?).await?
            }
            ServerKind::Vanilla => self.vanilla().await?,
            ServerKind::Fabric => self.fabric().await?,
            ServerKind::Forge | ServerKind::Neoforge => return self.installer().await,
        };
        Ok(vec!["-jar".into(), jar.into()])
    }

    async fn json(&self, url: &str) -> Result<Value> {
        serde_json::from_str(&text(url, self.cancel).await?).map_err(|_| unexpected())
    }

    async fn download(
        &self,
        name: &str,
        url: &str,
        hash: Option<&str>,
        target: &Path,
    ) -> Result<()> {
        let download = Download {
            name,
            url,
            hash,
            target,
        };
        download.run(self.report.as_ref(), self.cancel).await
    }

    async fn cached(&self, name: &str, url: &str, hash: &str) -> Result<PathBuf> {
        let file = self.cache.join(file_name(name)?);
        if !file.is_file() {
            let title = name.trim_end_matches(".jar");
            self.download(title, url, Some(hash), &file).await?;
        }
        Ok(file)
    }

    async fn paper(&self, project: &str) -> Result<PathBuf> {
        let url = format!(
            "https://fill.papermc.io/v3/projects/{project}/versions/{}/builds/latest",
            self.version
        );
        let info = self.json(&url).await?;
        let file = info
            .pointer("/downloads/server:default")
            .ok_or_else(unexpected)?;
        self.cached(
            field(file, "/name")?,
            field(file, "/url")?,
            field(file, "/checksums/sha256")?,
        )
        .await
    }

    async fn vanilla(&self) -> Result<PathBuf> {
        let version = self.version;
        let manifest = self
            .json("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
            .await?;
        let entry = manifest["versions"]
            .as_array()
            .and_then(|all| all.iter().find(|entry| entry["id"] == version))
            .ok_or_else(|| Error::new(format!("Minecraft {version} wurde nicht gefunden.")))?;
        let info = self.json(field(entry, "/url")?).await?;
        self.cached(
            &format!("minecraft-{version}.jar"),
            field(&info, "/downloads/server/url")?,
            field(&info, "/downloads/server/sha1")?,
        )
        .await
    }

    async fn fabric(&self) -> Result<PathBuf> {
        let version = self.version;
        let (dir, wanted) = (self.dir.to_path_buf(), version.to_string());
        blocking(move || forget_other_fabric(&dir, &wanted)).await?;
        let jar = self.dir.join("fabric-server.jar");
        if !jar.is_file() {
            let url = format!(
                "https://meta.fabricmc.net/v2/versions/loader/{version}/{FABRIC_LOADER}/{FABRIC_INSTALLER}/server/jar"
            );
            self.download(&format!("Fabric-Server {version}"), &url, None, &jar)
                .await?;
        }
        let mods = self.dir.join("mods");
        if fabric_apis(&mods).is_empty() {
            let url = format!(
                "https://api.modrinth.com/v2/project/fabric-api/version?loaders=%5B%22fabric%22%5D&game_versions=%5B%22{version}%22%5D"
            );
            let list = self.json(&url).await?;
            if let Some(file) = list.pointer("/0/files/0") {
                let target = mods.join(file_name(field(file, "/filename")?)?);
                let hash = field(file, "/hashes/sha512")?;
                self.download("Fabric API", field(file, "/url")?, Some(hash), &target)
                    .await?;
            } else {
                (self.emit)(Event::ServerLog(LogLine::new(
                    format!(
                        "Für {version} gibt es noch keine Fabric API. Mods, die sie brauchen, laden nicht."
                    ),
                    LogKind::Warn,
                )));
            }
        }
        Ok(jar)
    }

    /// Forge und NeoForge richten sich mit einem eigenen Installationsprogramm ein.
    async fn installer(&self) -> Result<Vec<OsString>> {
        let (name, version, base) = if self.kind == ServerKind::Forge {
            (
                "forge",
                format!("{}-{}", self.version, self.loader),
                "https://maven.minecraftforge.net/net/minecraftforge/forge",
            )
        } else {
            (
                "neoforge",
                self.loader.to_string(),
                "https://maven.neoforged.net/releases/net/neoforged/neoforge",
            )
        };
        let stamp = self.dir.join(format!("installiert-{version}.txt"));
        if !stamp.is_file() {
            let file = format!("{name}-{version}-installer.jar");
            let url = format!("{base}/{version}/{file}");
            let hash = text(&format!("{url}.sha256"), self.cancel).await?;
            let jar = self.cached(&file, &url, hash.trim()).await?;
            self.run_installer(&jar).await?;
            tokio::fs::write(&stamp, "").await?;
        }
        let dir = self.dir.to_path_buf();
        blocking(move || {
            installed_args(&dir, &version)
                .ok_or_else(|| Error::new("Die Startdatei des Servers fehlt."))
        })
        .await
    }

    async fn run_installer(&self, jar: &Path) -> Result<()> {
        (self.report)(
            "Server wird einmalig eingerichtet, das kann einige Minuten dauern",
            -1,
        );
        let mut command = process::command(self.java, self.dir);
        command
            .args(["-Duser.language=en", "-jar"])
            .arg(jar)
            .arg("--installServer")
            .arg(self.dir);
        let emit = self.emit.clone();
        let code = process::run_logged(
            &mut command,
            self.cancel,
            move |line| emit(Event::ServerLog(line)),
            |line, _| {
                let line = clean_line(&line);
                let kind = classify(&line);
                LogLine::new(line, kind)
            },
        )
        .await?;
        if code != 0 {
            return Err(Error::new(
                "Die Einrichtung des Servers ist fehlgeschlagen. Prüfe deine Internetverbindung und starte erneut.",
            ));
        }
        Ok(())
    }
}

fn unexpected() -> Error {
    Error::new("Der Download-Server hat unerwartet geantwortet. Versuche es später erneut.")
}

/// Liest ein Textfeld aus einer Antwort.
fn field<'a>(value: &'a Value, pointer: &str) -> Result<&'a str> {
    value
        .pointer(pointer)
        .and_then(Value::as_str)
        .ok_or_else(unexpected)
}

/// Lässt nur einen einfachen Dateinamen zu, weil er von einem fremden Server stammt.
fn file_name(name: &str) -> Result<&str> {
    let single = crate::paths::relative(name).is_some_and(|path| path.components().count() == 1);
    if single && !name.contains(['/', '\\']) {
        Ok(name)
    } else {
        Err(unexpected())
    }
}

fn fabric_apis(mods: &Path) -> Vec<PathBuf> {
    files_in(mods)
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with("fabric-api-") && name.ends_with(".jar"))
        })
        .collect()
}

fn files_in(dir: &Path) -> impl Iterator<Item = PathBuf> {
    std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
}

/// Entfernt Fabric-Dateien einer anderen Minecraft-Version, sie würden den Start verhindern.
fn forget_other_fabric(dir: &Path, version: &str) -> Result<()> {
    let note = dir.join("fabric-version.txt");
    if std::fs::read_to_string(&note).is_ok_and(|old| old == version) {
        return Ok(());
    }
    remove_file(&dir.join("fabric-server.jar"))?;
    for file in fabric_apis(&dir.join("mods")) {
        remove_file(&file)?;
    }
    write_files(
        dir,
        &[("fabric-version.txt".to_string(), version.to_string())].into(),
    )
}

/// Startparameter nach der Einrichtung: neue Versionen nutzen win_args.txt, alte eine JAR.
fn installed_args(dir: &Path, version: &str) -> Option<Vec<OsString>> {
    if let Some(args) = find_win_args(&dir.join("libraries"), version) {
        let relative = args.strip_prefix(dir).ok()?;
        let relative = relative.to_string_lossy().replace('\\', "/");
        return Some(vec![format!("@{relative}").into()]);
    }
    let jar = files_in(dir).find(|path| {
        path.file_name()
            .and_then(|name| name.to_str())
            .is_some_and(|name| {
                (name.starts_with("forge-") || name.starts_with("neoforge-"))
                    && name.ends_with(".jar")
                    && !name.ends_with("installer.jar")
            })
    })?;
    Some(vec!["-jar".into(), jar.into()])
}

fn find_win_args(dir: &Path, version: &str) -> Option<PathBuf> {
    let (dirs, files): (Vec<_>, Vec<_>) = files_in(dir).partition(|path| path.is_dir());
    if dir.file_name().is_some_and(|name| name == version)
        && let Some(file) = files
            .into_iter()
            .find(|path| path.ends_with("win_args.txt"))
    {
        return Some(file);
    }
    dirs.iter().find_map(|dir| find_win_args(dir, version))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::paths::Files;

    fn folder(files: &[&str]) -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        let files: Files = files
            .iter()
            .map(|name| (name.to_string(), String::new()))
            .collect();
        write_files(dir.path(), &files).unwrap();
        dir
    }

    #[test]
    fn finds_the_start_arguments_of_the_right_version() {
        let dir = folder(&[
            "libraries/net/neoforged/neoforge/21.0.1/win_args.txt",
            "libraries/net/neoforged/neoforge/21.0.2/win_args.txt",
        ]);
        assert_eq!(
            installed_args(dir.path(), "21.0.2").unwrap(),
            ["@libraries/net/neoforged/neoforge/21.0.2/win_args.txt"]
        );
        let dir = folder(&["forge-1.20.4-49.0.3-shim.jar", "forge-1-installer.jar"]);
        let args = installed_args(dir.path(), "1.20.4-49.0.3").unwrap();
        assert!(args[1].to_string_lossy().ends_with("-shim.jar"));
        assert!(installed_args(folder(&["a.jar"]).path(), "1").is_none());
    }

    #[test]
    fn replaces_fabric_after_a_version_change() {
        let dir = folder(&[
            "fabric-server.jar",
            "mods/fabric-api-1.jar",
            "mods/eigene.jar",
        ]);
        forget_other_fabric(dir.path(), "1.21").unwrap();
        assert!(!dir.path().join("fabric-server.jar").exists());
        assert!(fabric_apis(&dir.path().join("mods")).is_empty());
        assert!(dir.path().join("mods/eigene.jar").exists());
        std::fs::write(dir.path().join("fabric-server.jar"), "").unwrap();
        forget_other_fabric(dir.path(), "1.21").unwrap();
        assert!(dir.path().join("fabric-server.jar").exists());
    }

    #[test]
    fn rejects_foreign_paths_as_file_names() {
        assert!(file_name("fabric-api-0.1+1.21.jar").is_ok());
        for name in ["../x.jar", "a/b.jar", "C:x.jar", "", "nul.jar", "/x.jar"] {
            assert!(file_name(name).is_err(), "{name}");
        }
    }

    /// Richtet Forge oder NeoForge echt ein (etwa 100 MB), startet aber keinen Server.
    async fn install_real(kind: ServerKind, version: &str, loader: &str) {
        let dir = tempfile::tempdir().unwrap();
        let cancel = CancellationToken::new();
        let report: SharedReport = std::sync::Arc::new(|text, pct| println!("{pct} {text}"));
        let emit: Emit = std::sync::Arc::new(|event| println!("{event:?}"));
        let java = crate::testing::real_tools()
            .java(25, &report, &cancel)
            .await
            .unwrap();
        let args = Software {
            kind,
            version,
            loader,
            dir: dir.path(),
            cache: &dir.path().join("downloads"),
            java: &java,
            report: &report,
            emit: &emit,
            cancel: &cancel,
        }
        .launch_args()
        .await
        .unwrap();
        println!("{args:?}");
        let file = args.last().unwrap().to_string_lossy().to_string();
        assert!(dir.path().join(file.trim_start_matches('@')).is_file());
    }

    #[tokio::test]
    #[ignore = "lädt und installiert Forge"]
    async fn installs_real_forge() {
        install_real(ServerKind::Forge, "1.21.4", "54.1.22").await;
    }

    #[tokio::test]
    #[ignore = "lädt und installiert NeoForge"]
    async fn installs_real_neoforge() {
        install_real(ServerKind::Neoforge, "1.21.4", "21.4.161").await;
    }
}
