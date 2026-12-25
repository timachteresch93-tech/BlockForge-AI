//! Eingebaute lokale KI: lädt Ollama einmalig, startet es unsichtbar und beendet es mit der App.
use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

use crate::archive::unzip;
use crate::download::Download;
use crate::error::{Error, Result};
use crate::events::{AiEngineState, AiPhase, Emit, Event, SharedReport};
use crate::ollama;
use crate::paths::{remove_dir, remove_file, retry};
use crate::pc;
use crate::process::{self, Process, forward};
use crate::task::{blocking, cancellable, check, lock};

const VERSION: &str = "0.40.26";
const MAX_LOG: usize = 4 << 20;

struct Part {
    name: &'static str,
    file: &'static str,
    sha256: &'static str,
}

const PROGRAM: Part = Part {
    name: "KI-Programm",
    file: "ollama-windows-amd64.zip",
    sha256: "29af00634c3e9122d0c48bc4973b96b5a1fd62ce359b0a25043c36c522bfc891",
};
const AMD: Part = Part {
    name: "Zusatz für AMD-Grafikkarten",
    file: "ollama-windows-amd64-rocm.zip",
    sha256: "8a02edbdb748f02c37d19e489bc9d2f014ef67a8461f40952a4076be0599ade6",
};

struct Running {
    url: String,
    kill: CancellationToken,
    done: CancellationToken,
}

pub struct Engine {
    dir: PathBuf,
    emit: Emit,
    /// Einrichten, Starten und Entfernen laufen nie gleichzeitig.
    gate: tokio::sync::Mutex<()>,
    /// Gilt für alle gerade laufenden oder wartenden Starts.
    cancel: Mutex<CancellationToken>,
    running: Arc<Mutex<Option<Running>>>,
}

impl Engine {
    pub fn new(root: &Path, emit: Emit) -> Self {
        Self {
            dir: root.join("ai"),
            emit,
            gate: tokio::sync::Mutex::default(),
            cancel: Mutex::default(),
            running: Arc::default(),
        }
    }

    fn program(&self) -> PathBuf {
        self.dir.join(format!("ollama-{VERSION}"))
    }

    fn exe(&self) -> PathBuf {
        self.program().join("ollama.exe")
    }

    pub fn installed(&self) -> bool {
        self.exe().is_file()
    }

    pub fn busy(&self) -> bool {
        self.gate.try_lock().is_err()
    }

    pub fn url(&self) -> Result<String> {
        lock(&self.running)
            .as_ref()
            .map(|running| running.url.clone())
            .ok_or_else(|| Error::new("Die KI läuft noch nicht."))
    }

    /// Bricht Download und Start ab.
    pub fn cancel_start(&self) {
        std::mem::take(&mut *lock(&self.cancel)).cancel();
    }

    fn state(&self, state: AiPhase, text: &str, pct: i32) -> AiEngineState {
        AiEngineState {
            state,
            text: text.to_string(),
            pct,
            installed: self.installed(),
        }
    }

    fn report(&self) -> SharedReport {
        let emit = self.emit.clone();
        Arc::new(move |text, pct| {
            emit(Event::AiState(AiEngineState {
                state: AiPhase::Work,
                text: text.to_string(),
                pct,
                installed: false,
            }));
        })
    }

    /// Liefert den Endzustand. Fehler stehen als `error` darin, ein Abbruch als `off`.
    pub async fn start(&self, install: bool) -> AiEngineState {
        let cancel = lock(&self.cancel).clone();
        let result = async {
            let _gate = cancellable(&cancel, async { Ok(self.gate.lock().await) }).await?;
            if self.url().is_ok() {
                return Ok(true);
            }
            if !self.installed() {
                if !install {
                    return Ok(false);
                }
                self.install(&cancel).await?;
            }
            self.launch(&cancel).await?;
            Ok(true)
        }
        .await;
        let state = match result {
            Ok(true) => self.state(AiPhase::On, "", 100),
            Ok(false) => self.state(AiPhase::Off, "", 0),
            Err(_) if cancel.is_cancelled() => self.state(AiPhase::Off, "", 0),
            Err(Error { message, .. }) => self.state(AiPhase::Error, &message, 0),
        };
        (self.emit)(Event::AiState(state.clone()));
        state
    }

    async fn install(&self, cancel: &CancellationToken) -> Result<()> {
        if pc::free_space(&self.dir) < 9 * pc::GB {
            return Err(Error::new(
                "Auf deinem Laufwerk sind weniger als 9 GB frei. Bitte schaffe zuerst Platz.",
            ));
        }
        let report = self.report();
        let mut parts = vec![PROGRAM];
        if blocking(|| Ok(pc::is_amd())).await? {
            parts.push(AMD);
        }
        for part in &parts {
            let target = self.dir.join(part.file);
            if target.is_file() {
                continue;
            }
            let url = format!(
                "https://github.com/ollama/ollama/releases/download/v{VERSION}/{}",
                part.file
            );
            let download = Download {
                name: part.name,
                url: &url,
                hash: Some(part.sha256),
                target: &target,
            };
            download.run(report.as_ref(), cancel).await?;
        }
        let (dir, program, cancel) = (self.dir.clone(), self.program(), cancel.clone());
        blocking(move || {
            let temp = dir.join("tmp");
            remove_dir(&temp)?;
            for part in &parts {
                let zip = dir.join(part.file);
                unzip(part.name, &zip, &temp, report.as_ref(), &cancel)?;
            }
            for entry in std::fs::read_dir(&dir)?.flatten() {
                let old = entry.file_name().to_string_lossy().starts_with("ollama-");
                if old && entry.path().is_dir() {
                    remove_dir(&entry.path())?;
                }
            }
            retry(|| std::fs::rename(&temp, &program))?;
            for part in &parts {
                remove_file(&dir.join(part.file))?;
            }
            Ok(())
        })
        .await?;
        if !self.installed() {
            return Err(Error::new(
                "Das KI-Programm wurde unvollständig entpackt. Ein Virenschutz könnte Dateien blockiert haben.",
            ));
        }
        Ok(())
    }

    async fn launch(&self, cancel: &CancellationToken) -> Result<()> {
        (self.emit)(Event::AiState(self.state(
            AiPhase::Work,
            "KI wird gestartet",
            -1,
        )));
        let port = std::net::TcpListener::bind("127.0.0.1:0")?
            .local_addr()?
            .port();
        let log_path = self.dir.join("ki.log");
        let log = File::create(&log_path)?;
        let process = self.spawn(port)?;
        let running = Running {
            url: format!("http://127.0.0.1:{port}"),
            kill: CancellationToken::new(),
            done: CancellationToken::new(),
        };
        let (url, kill, done) = (
            running.url.clone(),
            running.kill.clone(),
            running.done.clone(),
        );
        tokio::spawn(supervise(
            process,
            log,
            kill.clone(),
            done.clone(),
            self.running.clone(),
            self.emit.clone(),
        ));
        let result = cancellable(cancel, async {
            for _ in 0..120 {
                if done.is_cancelled() {
                    break;
                }
                if ollama::is_up(&url).await {
                    return Ok(());
                }
                tokio::time::sleep(Duration::from_millis(500)).await;
            }
            Err(Error::new(if done.is_cancelled() {
                format!(
                    "Die KI konnte nicht starten. Details stehen in {}",
                    log_path.display()
                )
            } else {
                "Die KI antwortet nicht. Starte BlockForge AI neu.".into()
            }))
        })
        .await;
        if let Err(error) = result {
            kill.cancel();
            done.cancelled().await;
            return Err(error);
        }
        *lock(&self.running) = Some(running);
        // Zwischen letzter Antwort und Eintragen beendet: `supervise` hat dann nichts aufgeräumt.
        if done.is_cancelled() {
            *lock(&self.running) = None;
            return Err(Error::new("Die KI wurde unerwartet beendet."));
        }
        check(cancel)
    }

    fn spawn(&self, port: u16) -> Result<Process> {
        let mut command = process::command(self.exe(), &self.program());
        command.arg("serve");
        for (name, _) in std::env::vars_os() {
            if name.to_string_lossy().to_uppercase().starts_with("OLLAMA_") {
                command.env_remove(name);
            }
        }
        command
            .env("OLLAMA_HOST", format!("127.0.0.1:{port}"))
            .env("OLLAMA_MODELS", self.dir.join("models"))
            .env("OLLAMA_NO_CLOUD", "1")
            .env("OLLAMA_NUM_PARALLEL", "1")
            .env("OLLAMA_FLASH_ATTENTION", "1");
        process::spawn(&mut command)
    }

    /// Beendet die KI und wartet, bis sie weg ist.
    pub async fn stop(&self) {
        self.cancel_start();
        let running = lock(&self.running).take();
        if let Some(running) = running {
            running.kill.cancel();
            running.done.cancelled().await;
        }
    }

    /// Entfernt Programm und Modelle. Projekte bleiben unberührt.
    pub async fn remove(&self) -> Result<()> {
        let _gate = self.gate.try_lock().map_err(|_| {
            Error::new("Die KI wird gerade eingerichtet. Warte kurz oder brich den Vorgang ab.")
        })?;
        self.stop().await;
        let dir = self.dir.clone();
        blocking(move || remove_dir(&dir)).await.map_err(|_| {
            Error::new(
                "Einige KI-Dateien sind noch in Benutzung. Starte die App neu und versuche es erneut.",
            )
        })?;
        (self.emit)(Event::AiState(self.state(AiPhase::Off, "", 0)));
        Ok(())
    }
}

/// Schreibt das Protokoll mit und meldet, wenn die KI ohne Zutun endet.
async fn supervise(
    mut process: Process,
    log: File,
    kill: CancellationToken,
    done: CancellationToken,
    running: Arc<Mutex<Option<Running>>>,
    emit: Emit,
) {
    let (sender, receiver) = mpsc::channel::<String>(256);
    let (stdout, stderr) = (process.child.stdout.take(), process.child.stderr.take());
    let (out_sender, err_sender) = (sender.clone(), sender);
    let read_out = async {
        if let Some(stdout) = stdout {
            forward(stdout, out_sender, |line| line).await;
        }
    };
    let read_err = async {
        if let Some(stderr) = stderr {
            forward(stderr, err_sender, |line| line).await;
        }
    };
    let wait = async {
        tokio::select! {
            _ = process.wait() => {}
            () = kill.cancelled() => {
                process.kill();
                let _ = process.wait().await;
            }
        }
    };
    tokio::join!(wait, read_out, read_err, write_log(log, receiver));
    done.cancel();
    let was_running = !kill.is_cancelled() && lock(&running).take().is_some();
    if was_running {
        emit(Event::AiState(AiEngineState {
            state: AiPhase::Error,
            text: "Die KI wurde unerwartet beendet.".into(),
            pct: 0,
            installed: true,
        }));
    }
}

async fn write_log(mut log: File, mut receiver: mpsc::Receiver<String>) {
    let mut written = 0;
    while let Some(line) = receiver.recv().await {
        // Weiter lesen, auch wenn das Protokoll voll ist, sonst bleibt die KI stehen.
        if written < MAX_LOG {
            written += line.len() + 2;
            let _ = log.write_all(format!("{line}\r\n").as_bytes());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn engine(root: &Path) -> (Arc<Engine>, Arc<Mutex<Vec<AiPhase>>>) {
        let phases = Arc::new(Mutex::new(Vec::new()));
        let sink = phases.clone();
        let emit: Emit = Arc::new(move |event| {
            if let Event::AiState(state) = event {
                println!("{state:?}");
                lock(&sink).push(state.state);
            }
        });
        (Arc::new(Engine::new(root, emit)), phases)
    }

    #[tokio::test]
    async fn stays_off_when_not_installed() {
        let dir = tempfile::tempdir().unwrap();
        let (engine, _) = engine(dir.path());
        let state = engine.start(false).await;
        assert_eq!((state.state, state.installed), (AiPhase::Off, false));
        assert!(engine.url().is_err() && !engine.busy());
        engine.stop().await;
    }

    #[tokio::test]
    async fn reports_a_program_that_ends_at_once() {
        let dir = tempfile::tempdir().unwrap();
        let (engine, _) = engine(dir.path());
        std::fs::create_dir_all(engine.program()).unwrap();
        // whoami lehnt „serve“ ab und beendet sich sofort.
        std::fs::copy(r"C:\Windows\System32\whoami.exe", engine.exe()).unwrap();
        let state = engine.start(false).await;
        assert_eq!(state.state, AiPhase::Error);
        assert!(state.text.contains("ki.log"), "{}", state.text);
    }

    /// Kopiert ein vorhandenes ollama.exe, es wird nichts geladen und kein Modell benutzt.
    #[tokio::test]
    #[ignore = "braucht OLLAMA_EXE mit dem Pfad zu ollama.exe"]
    async fn runs_a_real_engine() {
        let dir = tempfile::tempdir().unwrap();
        let (engine, phases) = engine(dir.path());
        std::fs::create_dir_all(engine.program()).unwrap();
        std::fs::copy(std::env::var("OLLAMA_EXE").unwrap(), engine.exe()).unwrap();

        // Abbruch während des Starts
        let starting = tokio::spawn({
            let engine = engine.clone();
            async move { engine.start(false).await }
        });
        tokio::time::sleep(Duration::from_millis(30)).await;
        assert!(engine.busy() && engine.remove().await.is_err());
        engine.cancel_start();
        assert_eq!(starting.await.unwrap().state, AiPhase::Off);

        assert_eq!(engine.start(false).await.state, AiPhase::On);
        let url = engine.url().unwrap();
        assert_eq!(ollama::models(&url).await.unwrap(), []);
        assert_eq!(engine.start(false).await.state, AiPhase::On);
        assert_eq!(engine.url().unwrap(), url);

        // Absturz von außen
        lock(&phases).clear();
        let port = url.rsplit(':').next().unwrap();
        let script = format!(
            "Stop-Process -Force -Id (Get-NetTCPConnection -State Listen -LocalPort {port}).OwningProcess"
        );
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-Command", &script])
            .status()
            .unwrap();
        tokio::time::sleep(Duration::from_secs(1)).await;
        assert_eq!(*lock(&phases), [AiPhase::Error]);
        assert!(engine.url().is_err());

        assert_eq!(engine.start(false).await.state, AiPhase::On);
        engine.remove().await.unwrap();
        assert!(!engine.installed() && !dir.path().join("ai").exists());
    }
}
