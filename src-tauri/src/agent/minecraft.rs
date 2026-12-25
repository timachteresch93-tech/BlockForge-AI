//! Startet Minecraft als Entwicklungs-Client über Gradle, ohne Launcher und ohne Konto.
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tokio_util::sync::CancellationToken;

use super::screen::{Window, find_window};
use crate::builder::{gradle_command, prepare};
use crate::error::{Error, Result};
use crate::events::{Emit, Event, LogKind, LogLine, LogPump, SharedReport};
use crate::paths::{Files, Paths, check_id, remove_dir};
use crate::process::{self, Group, forward};
use crate::server_config::{classify, clean_line};
use crate::task::{blocking, check, lock};
use crate::toolchain::Toolchain;

/// Beim ersten Mal lädt Gradle das ganze Spiel.
const START_LIMIT: Duration = Duration::from_secs(20 * 60);

/// NeoForge und Forge legen `runClient` nur an, wenn das Projekt es verlangt.
const INIT_SCRIPT: &str = r"allprojects {
    plugins.withId('net.neoforged.moddev') { neoForge.runs.maybeCreate('client').client() }
    plugins.withId('net.minecraftforge.gradle') { minecraft.runs.maybeCreate('client') }
    tasks.withType(JavaExec).matching { it.name.startsWith('runClient') }.configureEach {
        doFirst { args System.getenv('BLOCKFORGE_CLIENT_ARGS').split(' ') }
    }
}
";

/// Ohne Willkommensfragen und ohne Pause, wenn ein anderes Fenster vorne ist.
const OPTIONS: &str = "onboardAccessibility:false\nskipMultiplayerWarning:true\npauseOnLostFocus:false\ntutorialStep:none\njoinedFirstServer:true\nnarrator:0\nguiScale:2\nlang:de_de\n";

pub struct Launch {
    /// Ordnername, Projekt-ID oder Client-Version
    pub key: String,
    pub files: Files,
    pub ver: String,
    /// Port des Testservers, dem das Spiel gleich beitreten soll
    pub join: Option<u16>,
}

struct Session {
    kill: CancellationToken,
    done: CancellationToken,
    group: Mutex<Option<Group>>,
}

pub struct Minecraft {
    dir: PathBuf,
    gradle_home: PathBuf,
    tools: Arc<Toolchain>,
    emit: Emit,
    session: Mutex<Option<Arc<Session>>>,
}

impl Minecraft {
    pub fn new(paths: &Paths, tools: Arc<Toolchain>, emit: Emit) -> Self {
        Self {
            dir: paths.root.join("minecraft"),
            gradle_home: paths.root.join("gradle-home"),
            tools,
            emit,
            session: Mutex::default(),
        }
    }

    pub fn running(&self) -> bool {
        lock(&self.session).is_some()
    }

    fn log(&self, line: impl Into<String>, kind: LogKind) {
        (self.emit)(Event::MinecraftLog(LogLine::new(line, kind)));
    }

    /// Kehrt zurück, sobald das Spielfenster da ist.
    pub async fn start(self: &Arc<Self>, launch: Launch, cancel: &CancellationToken) -> Result<()> {
        let session = Arc::new(Session {
            kill: CancellationToken::new(),
            done: CancellationToken::new(),
            group: Mutex::default(),
        });
        {
            let mut current = lock(&self.session);
            if current.is_some() {
                return Err(Error::new(
                    "Minecraft läuft schon. Beende es zuerst mit minecraft_stop.",
                ));
            }
            *current = Some(session.clone());
        }
        if let Err(error) = self.launch(launch, &session, cancel).await {
            *lock(&self.session) = None;
            session.done.cancel();
            return Err(error);
        }
        let started = tokio::time::Instant::now();
        while self.window().is_none() {
            let stopped = tokio::select! {
                () = session.done.cancelled() => Some(Error::new(
                    "Minecraft hat sich beim Start beendet. Der Grund steht in read_log mit source „minecraft“.",
                )),
                () = cancel.cancelled() => Some(Error::cancelled()),
                () = tokio::time::sleep(Duration::from_millis(500)) => None,
            };
            let late = started.elapsed() > START_LIMIT;
            if let Some(error) =
                stopped.or_else(|| late.then(|| Error::new("Minecraft startet nicht.")))
            {
                self.stop(Duration::from_secs(10)).await;
                return Err(error);
            }
        }
        Ok(())
    }

    async fn launch(
        self: &Arc<Self>,
        launch: Launch,
        session: &Arc<Session>,
        cancel: &CancellationToken,
    ) -> Result<()> {
        let report: SharedReport = {
            let emit = self.emit.clone();
            Arc::new(move |text, _| emit(Event::MinecraftLog(LogLine::new(text, LogKind::Info))))
        };
        self.tools.install_build_tools(&report, cancel).await?;
        let dir = self.dir.join(&launch.key);
        let (target, files) = (dir.clone(), launch.files);
        blocking(move || {
            prepare(&target, &files)?;
            write_run_files(&target)
        })
        .await?;
        check(cancel)?;

        self.log("Minecraft wird gestartet. Beim ersten Mal lädt Gradle das Spiel, das kann einige Minuten dauern.", LogKind::Info);
        let mut command = gradle_command(&self.tools, &self.gradle_home, &dir);
        command
            .args(["runClient", "--console=plain", "--no-daemon"])
            .arg("--init-script")
            .arg(dir.join(".gradle").join("blockforge-client.gradle"))
            .env(
                "BLOCKFORGE_CLIENT_ARGS",
                client_args(&launch.ver, launch.join).join(" "),
            );
        let process = process::spawn(&mut command)?;
        *lock(&session.group) = Some(process.group());
        tokio::spawn(self.clone().supervise(process, session.clone()));
        Ok(())
    }

    async fn supervise(self: Arc<Self>, mut process: process::Process, session: Arc<Session>) {
        let emit = self.emit.clone();
        let pump = LogPump::new(move |line| emit(Event::MinecraftLog(line)));
        let line = |line: String| {
            let line = clean_line(&line);
            let kind = classify(&line);
            LogLine::new(line, kind)
        };
        let (stdout, stderr) = (process.child.stdout.take(), process.child.stderr.take());
        let (out_sender, err_sender) = (pump.sender(), pump.sender());
        let read_out = async {
            if let Some(stdout) = stdout {
                forward(stdout, out_sender, line).await;
            }
        };
        let read_err = async {
            if let Some(stderr) = stderr {
                forward(stderr, err_sender, line).await;
            }
        };
        let wait = async {
            let ended = tokio::select! {
                code = process.wait() => Some(code),
                () = session.kill.cancelled() => None,
            };
            if ended.is_none() {
                process.kill();
                let _ = process.wait().await;
            }
        };
        tokio::join!(wait, read_out, read_err);
        pump.finish().await;
        *lock(&session.group) = None;
        *lock(&self.session) = None;
        self.log("Minecraft wurde beendet.", LogKind::Info);
        session.done.cancel();
    }

    /// Fenster des Spiels, sobald es sichtbar ist.
    pub fn window(&self) -> Option<Window> {
        let session = lock(&self.session).clone()?;
        let group = lock(&session.group).clone()?;
        find_window(&|pid| group.contains(pid))
    }

    pub async fn stop(&self, limit: Duration) {
        let session = lock(&self.session).clone();
        if let Some(session) = session {
            session.kill.cancel();
            let _ = tokio::time::timeout(limit, session.done.cancelled()).await;
        }
    }

    pub async fn delete(&self, id: &str) -> Result<()> {
        check_id(id)?;
        let dir = self.dir.join(id);
        if dir.is_dir() {
            self.stop(Duration::from_secs(10)).await;
        }
        blocking(move || remove_dir(&dir)).await
    }

    pub async fn wipe(&self) -> Result<()> {
        self.stop(Duration::from_secs(10)).await;
        let dir = self.dir.clone();
        blocking(move || remove_dir(&dir)).await
    }
}

fn write_run_files(dir: &Path) -> Result<()> {
    let cache = dir.join(".gradle");
    std::fs::create_dir_all(&cache)?;
    std::fs::write(cache.join("blockforge-client.gradle"), INIT_SCRIPT)?;
    let run = dir.join("run");
    std::fs::create_dir_all(&run)?;
    let options = run.join("options.txt");
    if !options.exists() {
        std::fs::write(options, OPTIONS)?;
    }
    Ok(())
}

/// `--quickPlayMultiplayer` gibt es seit 1.20, davor hieß es `--server`.
fn client_args(ver: &str, join: Option<u16>) -> Vec<String> {
    let mut args: Vec<String> = [
        "--username",
        "BlockForge",
        "--width",
        "1280",
        "--height",
        "720",
    ]
    .map(String::from)
    .into();
    if let Some(port) = join {
        let mut parts = ver.split('.').map(|part| part.parse::<u32>().unwrap_or(0));
        let old = parts.next() == Some(1) && parts.next().is_some_and(|minor| minor < 20);
        if old {
            args.extend(["--server".into(), "127.0.0.1".into()]);
            args.extend(["--port".into(), port.to_string()]);
        } else {
            args.extend(["--quickPlayMultiplayer".into(), format!("127.0.0.1:{port}")]);
        }
    }
    args
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn joins_the_server_in_old_and_new_versions() {
        let old = client_args("1.19.4", Some(25565)).join(" ");
        assert!(old.ends_with("--server 127.0.0.1 --port 25565"), "{old}");
        for ver in ["1.20", "26.3"] {
            let new = client_args(ver, Some(25570)).join(" ");
            assert!(new.ends_with("--quickPlayMultiplayer 127.0.0.1:25570"));
        }
        assert!(!client_args("26.3", None).join(" ").contains("127.0.0.1"));
    }
}
