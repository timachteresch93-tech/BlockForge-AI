//! Baut Projekte mit Gradle zu fertigen JARs oder ZIPs.
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio_util::sync::CancellationToken;

use crate::error::{Error, Result, is_locked};
use crate::events::{Emit, Event, LogKind, LogLine, SharedReport};
use crate::paths::{Files, Paths, check_id, remove_dir, remove_file, write_files};
use crate::process;
use crate::server_config::clean_line;
use crate::task::{blocking, check, lock};
use crate::toolchain::Toolchain;

#[derive(Debug, Deserialize)]
pub struct BuildRequest {
    pub id: String,
    pub files: Files,
    /// true: ZIP aus `build/distributions` statt JAR
    pub dist: bool,
}

#[derive(Debug, Serialize)]
pub struct BuildResult {
    pub file: PathBuf,
    pub name: String,
    pub size: u64,
}

#[derive(Default)]
struct Finished {
    by_project: HashMap<String, PathBuf>,
    latest: Option<PathBuf>,
}

struct Active {
    cancel: CancellationToken,
    done: CancellationToken,
}

pub struct Builder {
    projects: PathBuf,
    gradle_home: PathBuf,
    output: PathBuf,
    tools: Arc<Toolchain>,
    emit: Emit,
    active: Mutex<Option<Active>>,
    finished: Mutex<Finished>,
}

impl Builder {
    pub fn new(paths: &Paths, tools: Arc<Toolchain>, emit: Emit) -> Self {
        Self {
            projects: paths.root.join("projects"),
            gradle_home: paths.root.join("gradle-home"),
            output: paths.output.clone(),
            tools,
            emit,
            active: Mutex::default(),
            finished: Mutex::default(),
        }
    }

    pub fn busy(&self) -> bool {
        lock(&self.active).is_some()
    }

    pub fn cancel(&self) {
        if let Some(active) = lock(&self.active).as_ref() {
            active.cancel.cancel();
        }
    }

    pub async fn cancel_and_wait(&self, limit: Duration) {
        self.cancel();
        let done = lock(&self.active).as_ref().map(|a| a.done.clone());
        if let Some(done) = done {
            let _ = tokio::time::timeout(limit, done.cancelled()).await;
        }
    }

    /// Zuletzt für dieses Projekt gebaute Datei. Nur sie darf auf den Testserver.
    pub fn file_of(&self, id: &str) -> Option<PathBuf> {
        lock(&self.finished).by_project.get(id).cloned()
    }

    pub fn latest(&self) -> Option<PathBuf> {
        lock(&self.finished).latest.clone()
    }

    pub async fn build(&self, request: BuildRequest) -> Result<BuildResult> {
        check_id(&request.id)?;
        let cancel = CancellationToken::new();
        let done = CancellationToken::new();
        {
            let mut active = lock(&self.active);
            if active.is_some() {
                return Err(Error::new("Es wird gerade schon gebaut."));
            }
            *active = Some(Active {
                cancel: cancel.clone(),
                done: done.clone(),
            });
        }
        let result = self.run(request, &cancel).await;
        *lock(&self.active) = None;
        done.cancel();
        if cancel.is_cancelled() {
            return Err(Error::cancelled());
        }
        result
    }

    async fn run(&self, request: BuildRequest, cancel: &CancellationToken) -> Result<BuildResult> {
        self.tools
            .install_build_tools(&self.install_report(), cancel)
            .await?;
        let BuildRequest { id, files, dist } = request;
        let dir = self.projects.join(&id);
        let target = dir.clone();
        blocking(move || prepare(&target, &files)).await?;
        check(cancel)?;

        self.log(
            "Gradle baut das Projekt. Beim ersten Mal werden Bibliotheken geladen, das kann mehrere Minuten dauern.",
            LogKind::Info,
        );
        if self.gradle(&dir, cancel).await? != 0 {
            return Err(Error::new("Der Build ist fehlgeschlagen."));
        }
        let output = self.output.clone();
        let result = blocking(move || publish(&dir, &output, dist)).await?;
        let mut finished = lock(&self.finished);
        finished.by_project.insert(id, result.file.clone());
        finished.latest = Some(result.file.clone());
        Ok(result)
    }

    async fn gradle(&self, dir: &Path, cancel: &CancellationToken) -> Result<i32> {
        let mut command = gradle_command(&self.tools, &self.gradle_home, dir);
        command.args(["build", "--console=plain", "--no-daemon"]);
        let emit = self.emit.clone();
        process::run_logged(
            &mut command,
            cancel,
            move |line| emit(Event::BuildLog(line)),
            |line, is_error| {
                let kind = if is_error {
                    LogKind::Err
                } else {
                    LogKind::Plain
                };
                LogLine::new(clean_line(&line), kind)
            },
        )
        .await
    }

    fn log(&self, line: &str, kind: LogKind) {
        (self.emit)(Event::BuildLog(LogLine::new(line, kind)));
    }

    /// Schreibt höchstens alle 10 % eine Zeile ins Protokoll.
    fn install_report(&self) -> SharedReport {
        let emit = self.emit.clone();
        let last = Mutex::new(String::new());
        Arc::new(move |text, pct| {
            let topic = text.split(':').next().unwrap_or_default();
            let step = format!("{topic} {}", if pct < 0 { -1 } else { pct / 10 });
            if std::mem::replace(&mut *lock(&last), step.clone()) == step {
                return;
            }
            let suffix = if pct < 0 || text.contains(" von ") {
                String::new()
            } else {
                format!(" ({pct} %)")
            };
            emit(Event::BuildLog(LogLine::new(
                format!("{text}{suffix}"),
                LogKind::Info,
            )));
        })
    }

    /// Löscht die Arbeitskopie eines Projekts.
    pub async fn delete(&self, id: &str) -> Result<()> {
        check_id(id)?;
        let dir = self.projects.join(id);
        blocking(move || remove_dir(&dir)).await
    }

    /// Löscht nur die internen Arbeitskopien, nicht die fertigen JARs.
    pub async fn wipe(&self) -> Result<()> {
        if self.busy() {
            return Err(Error::new(
                "Es wird gerade gebaut. Warte, bis der Build fertig ist, oder brich ihn ab.",
            ));
        }
        let projects = self.projects.clone();
        blocking(move || remove_dir(&projects)).await
    }

    pub fn output(&self) -> &Path {
        &self.output
    }
}

/// Gradle mit eigenem Java und eigenem Zwischenspeicher.
pub fn gradle_command(tools: &Toolchain, home: &Path, dir: &Path) -> tokio::process::Command {
    let mut command = process::command(tools.gradle(), dir);
    command
        .env("JAVA_HOME", tools.jdk())
        .env("GRADLE_USER_HOME", home)
        .env(
            "JAVA_OPTS",
            "-Duser.language=en -Duser.country=US -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8",
        )
        .env_remove("GRADLE_OPTS");
    command
}

/// Ordner, die beim Ersetzen der Quelldateien bleiben: Zwischenspeicher und Spielstände.
const KEPT: [&str; 3] = [".gradle", "build", "run"];

/// Ersetzt alte Quelldateien, der Zwischenspeicher von Gradle bleibt.
pub fn prepare(dir: &Path, files: &Files) -> Result<()> {
    std::fs::create_dir_all(dir)?;
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        if !entry.file_type()?.is_dir() {
            remove_file(&entry.path())?;
        } else if !KEPT.iter().any(|kept| entry.file_name() == *kept) {
            remove_dir(&entry.path())?;
        }
    }
    for name in ["libs", "distributions"] {
        remove_dir(&dir.join("build").join(name))?;
    }
    write_files(dir, files)
}

/// Name der zuletzt veröffentlichten Datei, liegt im Arbeitsordner des Projekts.
const OUTPUT_NOTE: &str = ".gradle/blockforge-output.txt";

/// Heißt die Datei eines anderen Projekts schon so, kommt eine Nummer dazu.
fn free_name(dir: &Path, name: &str) -> String {
    let taken: Vec<String> = dir
        .parent()
        .and_then(|projects| std::fs::read_dir(projects).ok())
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path() != dir)
        .filter_map(|entry| std::fs::read_to_string(entry.path().join(OUTPUT_NOTE)).ok())
        .map(|name| name.to_lowercase())
        .collect();
    let (stem, extension) = name.rsplit_once('.').unwrap_or((name, ""));
    let mut free = name.to_string();
    let mut number = 2;
    while taken.contains(&free.to_lowercase()) {
        free = format!("{stem} ({number}).{extension}");
        number += 1;
    }
    free
}

/// Sucht das Ergebnis und kopiert es in den Ausgabeordner.
fn publish(dir: &Path, output: &Path, dist: bool) -> Result<BuildResult> {
    let (folder, extension) = if dist {
        ("distributions", ".zip")
    } else {
        ("libs", ".jar")
    };
    let mut best: Option<(u64, PathBuf, String)> = None;
    if let Ok(entries) = std::fs::read_dir(dir.join("build").join(folder)) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let size = entry.metadata()?.len();
            if name.ends_with(extension)
                && !is_side_product(&name)
                && best.as_ref().is_none_or(|(largest, ..)| size > *largest)
            {
                best = Some((size, entry.path(), name));
            }
        }
    }
    let (size, source, name) =
        best.ok_or_else(|| Error::new("Gradle war erfolgreich, hat aber keine Datei erzeugt."))?;
    std::fs::create_dir_all(output)?;
    let name = free_name(dir, &name);
    let file = output.join(&name);
    std::fs::copy(source, &file).map_err(|error| {
        if is_locked(&error) {
            Error::new(format!(
                "{} ist gerade geöffnet. Stoppe den Server, der die Datei benutzt, und baue erneut.",
                file.display()
            ))
        } else {
            error.into()
        }
    })?;
    let note = dir.join(OUTPUT_NOTE);
    std::fs::create_dir_all(note.parent().unwrap_or(dir))?;
    std::fs::write(note, &name)?;
    Ok(BuildResult { file, name, size })
}

fn is_side_product(name: &str) -> bool {
    ["sources", "javadoc", "dev", "slim", "plain", "unobfuscated"]
        .iter()
        .any(|kind| name.ends_with(&format!("-{kind}.jar")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::real_tools;

    #[test]
    fn prepare_keeps_only_the_gradle_cache() {
        let dir = tempfile::tempdir().unwrap();
        let old = Files::from([
            (".gradle/cache".into(), String::new()),
            ("build/classes/A.class".into(), String::new()),
            ("build/libs/alt.jar".into(), String::new()),
            ("src/Alt.java".into(), String::new()),
            ("alt.txt".into(), String::new()),
        ]);
        write_files(dir.path(), &old).unwrap();
        prepare(
            dir.path(),
            &Files::from([("src/Neu.java".into(), String::new())]),
        )
        .unwrap();
        for kept in [".gradle/cache", "build/classes/A.class", "src/Neu.java"] {
            assert!(dir.path().join(kept).exists(), "{kept}");
        }
        for gone in ["build/libs", "src/Alt.java", "alt.txt"] {
            assert!(!dir.path().join(gone).exists(), "{gone}");
        }
    }

    #[test]
    fn publish_picks_the_main_jar() {
        let dir = tempfile::tempdir().unwrap();
        let output = dir.path().join("out");
        assert!(publish(dir.path(), &output, false).is_err());
        let files = Files::from([
            ("build/libs/mod-1.0.jar".into(), "xx".into()),
            ("build/libs/mod-1.0-sources.jar".into(), "xxxxxx".into()),
            ("build/libs/klein.jar".into(), "x".into()),
        ]);
        write_files(dir.path(), &files).unwrap();
        let result = publish(dir.path(), &output, false).unwrap();
        assert_eq!((result.name.as_str(), result.size), ("mod-1.0.jar", 2));
        assert!(output.join("mod-1.0.jar").exists());
    }

    #[test]
    fn publish_keeps_the_files_of_other_projects() {
        let dir = tempfile::tempdir().unwrap();
        let output = dir.path().join("out");
        let build = |id: &str, content: &str| {
            let project = dir.path().join("projects").join(id);
            let files = Files::from([("build/libs/Doppelt-1.0.0.jar".into(), content.into())]);
            write_files(&project, &files).unwrap();
            publish(&project, &output, false).unwrap().name
        };
        assert_eq!(build("eins", "1"), "Doppelt-1.0.0.jar");
        assert_eq!(build("zwei", "2"), "Doppelt-1.0.0 (2).jar");
        assert_eq!(build("eins", "3"), "Doppelt-1.0.0.jar");
        assert_eq!(build("zwei", "4"), "Doppelt-1.0.0 (2).jar");
        let first = std::fs::read_to_string(output.join("Doppelt-1.0.0.jar")).unwrap();
        assert_eq!(first, "3");
    }

    /// Braucht Java 25 und Gradle in %LOCALAPPDATA%\BlockForgeAI\tools (wird nur gelesen).
    #[tokio::test]
    #[ignore = "baut echt mit Gradle"]
    async fn builds_a_real_project() {
        let dir = tempfile::tempdir().unwrap();
        let paths = Paths {
            root: dir.path().join("Daten & Ümläute"),
            output: dir.path().join("out"),
        };
        let seen = Arc::new(Mutex::new(Vec::new()));
        let sink = seen.clone();
        let emit: Emit = Arc::new(move |event| {
            if let Event::BuildLog(line) = event {
                println!("{line:?}");
                lock(&sink).push(line.line);
            }
        });
        let builder = Arc::new(Builder::new(&paths, Arc::new(real_tools()), emit));
        let project = |java: &str| {
            BuildRequest {
            id: "test1234".into(),
            files: Files::from([
                (
                    "settings.gradle".into(),
                    "rootProject.name = 'probe'".into(),
                ),
                (
                    "build.gradle".into(),
                    "plugins { id 'java' }\nversion = '1.0'\ntasks.withType(JavaCompile) { options.encoding = 'UTF-8' }".into(),
                ),
                ("src/main/java/Probe.java".into(), java.into()),
            ]),
            dist: false,
        }
        };
        let result = builder
            .build(project("class Probe { String s = \"Grüße\"; }"))
            .await
            .unwrap();
        assert_eq!(result.name, "probe-1.0.jar");
        assert!(result.size > 0 && result.file.exists());
        assert_eq!(builder.file_of("test1234"), Some(result.file));

        let error = builder
            .build(project("class Probe { kaputt }"))
            .await
            .unwrap_err();
        assert_eq!(error, Error::new("Der Build ist fehlgeschlagen."));
        assert!(
            lock(&seen)
                .iter()
                .any(|l| l.contains("Probe.java:1: error"))
        );

        let running = tokio::spawn({
            let (builder, request) = (builder.clone(), project("class Probe {}"));
            async move { builder.build(request).await }
        });
        tokio::time::sleep(Duration::from_secs(2)).await;
        assert!(builder.busy());
        assert!(builder.build(project("")).await.is_err());
        builder.cancel_and_wait(Duration::from_secs(10)).await;
        assert!(!builder.busy());
        assert!(running.await.unwrap().unwrap_err().cancelled);
        builder.wipe().await.unwrap();
    }
}
