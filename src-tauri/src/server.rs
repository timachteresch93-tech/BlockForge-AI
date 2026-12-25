//! Lokaler Minecraft-Testserver: vorbereiten, starten, bedienen, stoppen.
use std::ffi::OsString;
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Deserialize;
use tokio::io::AsyncWriteExt;
use tokio::process::ChildStdin;
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;
use windows_sys::Win32::Foundation::SYSTEMTIME;
use windows_sys::Win32::System::SystemInformation::GetLocalTime;

use crate::error::{Error, Result};
use crate::events::{
    Emit, Event, LogKind, LogLine, LogPump, ServerPhase, ServerState, SharedReport,
};
use crate::paths::{Files, check_id, relative, remove_dir, remove_file, write_files};
use crate::pc;
use crate::process::{self, Process, forward};
use crate::server_config::{
    bstats, classify, clean_line, is_ready, server_properties, velocity_toml,
};
use crate::server_software::{ServerKind, Software};
use crate::task::{blocking, check, lock};
use crate::toolchain::Toolchain;

/// So lange darf der Server nach „stop“ seine Welt speichern.
const STOP_LIMIT: Duration = Duration::from_secs(25);
/// Vor dem fertigen Start gibt es noch nichts zu speichern.
const STOP_LIMIT_STARTING: Duration = Duration::from_secs(10);
const JAR_NOTE: &str = "blockforge-jar.txt";
const PACK_NOTE: &str = "blockforge-datapack.txt";

#[derive(Debug, Clone, Deserialize)]
pub struct ServerRequest {
    pub id: String,
    pub name: String,
    pub kind: ServerKind,
    pub ver: String,
    pub loader: String,
    pub java: u32,
    pub port: u32,
    pub ram: u32,
    pub online: bool,
    pub flat: bool,
    pub eula: bool,
    /// Nur für Datapacks gefüllt
    pub files: Files,
}

struct Session {
    id: String,
    /// Sauber stoppen, auch schon während der Vorbereitung
    stop: CancellationToken,
    /// Sofort beenden
    kill: CancellationToken,
    done: CancellationToken,
    input: Mutex<Option<mpsc::Sender<String>>>,
}

pub struct Server {
    dir: PathBuf,
    tools: Arc<Toolchain>,
    emit: Emit,
    session: Mutex<Option<Arc<Session>>>,
}

impl Server {
    pub fn new(root: &Path, tools: Arc<Toolchain>, emit: Emit) -> Self {
        Self {
            dir: root.join("servers"),
            tools,
            emit,
            session: Mutex::default(),
        }
    }

    pub fn running(&self) -> bool {
        lock(&self.session).is_some()
    }

    fn current(&self) -> Option<Arc<Session>> {
        lock(&self.session).clone()
    }

    pub fn folder(&self, id: &str) -> Result<PathBuf> {
        check_id(id)?;
        Ok(self.dir.join(id))
    }

    fn state(&self, state: ServerPhase, text: &str, pct: i32, crashed: bool) {
        (self.emit)(Event::ServerState(ServerState {
            state,
            text: text.to_string(),
            pct,
            crashed,
        }));
    }

    fn log(&self, line: impl Into<String>, kind: LogKind) {
        (self.emit)(Event::ServerLog(LogLine::new(line, kind)));
    }

    /// Kehrt zurück, sobald der Prozess läuft.
    pub async fn start(
        self: &Arc<Self>,
        request: ServerRequest,
        jar: Option<PathBuf>,
    ) -> Result<()> {
        let session = Arc::new(Session {
            id: request.id.clone(),
            stop: CancellationToken::new(),
            kill: CancellationToken::new(),
            done: CancellationToken::new(),
            input: Mutex::default(),
        });
        {
            let mut current = lock(&self.session);
            if current.is_some() {
                return Err(Error::new("Der Testserver läuft schon."));
            }
            *current = Some(session.clone());
        }
        self.state(ServerPhase::Work, "Testserver wird vorbereitet", -1, false);
        let velocity = request.kind == ServerKind::Velocity;
        let port = request.port as u16;
        let launched = self.prepare(request, jar, &session.stop).await;
        match launched {
            Ok(process) => {
                let text = if velocity {
                    "Server startet"
                } else {
                    "Server startet, die Welt wird vorbereitet"
                };
                self.state(ServerPhase::Work, text, -1, false);
                let server = self.clone();
                tokio::spawn(
                    async move { server.supervise(process, &session, velocity, port).await },
                );
                Ok(())
            }
            Err(error) => {
                let error = if session.stop.is_cancelled() {
                    Error::cancelled()
                } else {
                    error
                };
                let text = if error.cancelled { "" } else { &error.message };
                if !text.is_empty() {
                    self.log(text, LogKind::Err);
                }
                self.finish(&session, text, !text.is_empty());
                Err(error)
            }
        }
    }

    /// Gibt den Platz frei, bevor „off“ gemeldet wird, damit ein Neustart sofort klappt.
    fn finish(&self, session: &Session, text: &str, crashed: bool) {
        *lock(&self.session) = None;
        self.state(ServerPhase::Off, text, 0, crashed);
        session.done.cancel();
    }

    async fn prepare(
        &self,
        request: ServerRequest,
        jar: Option<PathBuf>,
        cancel: &CancellationToken,
    ) -> Result<Process> {
        let dir = self.folder(&request.id)?;
        if !is_version(&request.ver, 1, 30) || !is_version(&request.loader, 0, 40) {
            return Err(Error::new("Ungültige Version"));
        }
        let port = u16::try_from(request.port)
            .ok()
            .filter(|port| *port > 0)
            .ok_or_else(|| Error::new("Der Port muss zwischen 1 und 65535 liegen."))?;
        let kind = request.kind;
        if kind != ServerKind::Velocity && !request.eula {
            return Err(Error::new(
                "Ohne Zustimmung zur Minecraft-EULA darf der Server nicht starten.",
            ));
        }
        let jar = jar.filter(|jar| jar.is_file());
        if kind != ServerKind::Vanilla && jar.is_none() {
            return Err(Error::new(
                "Es gibt noch keine fertige JAR. Baue das Projekt zuerst.",
            ));
        }
        if pc::free_space(&self.dir) < 3 * pc::GB {
            return Err(Error::new(
                "Auf deinem Laufwerk sind weniger als 3 GB frei.",
            ));
        }
        blocking(move || check_port(port)).await?;

        let cache = self.dir.join("downloads");
        let bundler = cache.join("bundler");
        tokio::fs::create_dir_all(&dir).await?;
        tokio::fs::create_dir_all(&bundler).await?;
        let report = self.report();
        let java = self.tools.java(request.java, &report, cancel).await?;
        let launch = Software {
            kind,
            version: &request.ver,
            loader: &request.loader,
            dir: &dir,
            cache: &cache,
            java: &java,
            report: &report,
            emit: &self.emit,
            cancel,
        }
        .launch_args()
        .await?;
        check(cancel)?;

        let ram = request.ram.clamp(1, 32);
        let target = dir.clone();
        let note = blocking(move || install_files(&target, &request, port, jar.as_deref())).await?;
        if let Some(note) = note {
            self.log(note, LogKind::Ok);
        }
        check(cancel)?;
        spawn(&java, ram, &bundler, launch, kind, &dir)
    }

    fn report(&self) -> SharedReport {
        let emit = self.emit.clone();
        Arc::new(move |text, pct| {
            emit(Event::ServerState(ServerState {
                state: ServerPhase::Work,
                text: text.to_string(),
                pct,
                crashed: false,
            }));
        })
    }

    /// Begleitet den laufenden Prozess bis zu seinem Ende.
    async fn supervise(&self, mut process: Process, session: &Session, velocity: bool, port: u16) {
        let ready = Arc::new(AtomicBool::new(false));
        let emit = self.emit.clone();
        let pump = LogPump::new(move |line| emit(Event::ServerLog(line)));
        let mark_ready = {
            let (ready, emit, stop) = (ready.clone(), self.emit.clone(), session.stop.clone());
            move || {
                if !ready.swap(true, Ordering::Relaxed) && !stop.is_cancelled() {
                    emit(Event::ServerState(ServerState {
                        state: ServerPhase::On,
                        text: String::new(),
                        pct: 100,
                        crashed: false,
                    }));
                }
            }
        };
        let classify_line = {
            let mark_ready = mark_ready.clone();
            move |line: String| {
                let line = clean_line(&line);
                if is_ready(&line) {
                    mark_ready();
                }
                let kind = classify(&line);
                LogLine::new(line, kind)
            }
        };
        if velocity {
            // Bei sehr vielen Meldungen verwirft Velocity auch die Zeile „Done“.
            let (ready, done) = (ready.clone(), session.done.clone());
            tokio::spawn(async move {
                while !ready.load(Ordering::Relaxed) && !done.is_cancelled() {
                    tokio::time::sleep(Duration::from_secs(3)).await;
                    if tokio::net::TcpStream::connect((Ipv4Addr::LOCALHOST, port))
                        .await
                        .is_ok()
                    {
                        tokio::time::sleep(Duration::from_secs(3)).await;
                        if !done.is_cancelled() {
                            mark_ready();
                        }
                        return;
                    }
                }
            });
        }
        if let Some(stdin) = process.child.stdin.take() {
            let (sender, receiver) = mpsc::channel(32);
            *lock(&session.input) = Some(sender);
            tokio::spawn(write_commands(stdin, receiver));
        }
        let (stdout, stderr) = (process.child.stdout.take(), process.child.stderr.take());
        let (out_sender, err_sender) = (pump.sender(), pump.sender());
        let read_out = async {
            if let Some(stdout) = stdout {
                forward(stdout, out_sender, &classify_line).await;
            }
        };
        let read_err = async {
            if let Some(stderr) = stderr {
                forward(stderr, err_sender, &classify_line).await;
            }
        };
        let wait = async {
            tokio::select! {
                code = process.wait() => return code,
                () = session.stop.cancelled() => {}
            }
            self.state(ServerPhase::Stop, "Server wird gestoppt", -1, false);
            let command = if velocity { "shutdown" } else { "stop" };
            if let Some(input) = lock(&session.input).as_ref() {
                let _ = input.try_send(command.to_string());
            }
            let limit = if ready.load(Ordering::Relaxed) {
                STOP_LIMIT
            } else {
                STOP_LIMIT_STARTING
            };
            tokio::select! {
                code = process.wait() => return code,
                () = tokio::time::sleep(limit) => {}
                () = session.kill.cancelled() => {}
            }
            process.kill();
            process.wait().await
        };
        let (code, (), ()) = tokio::join!(wait, read_out, read_err);
        *lock(&session.input) = None;
        pump.finish().await;
        let code = code.unwrap_or(-1);
        let clean = session.stop.is_cancelled() || (ready.load(Ordering::Relaxed) && code == 0);
        let text = if clean {
            String::new()
        } else {
            format!("Der Server hat sich unerwartet beendet (Code {code}).")
        };
        self.finish(session, &text, !clean);
    }

    /// Schickt einen Befehl an die Server-Konsole.
    pub fn command(&self, text: &str) -> Result<()> {
        let text = text.replace(['\r', '\n'], " ").trim().to_string();
        if text.is_empty() {
            return Ok(());
        }
        if text.chars().count() > 500 {
            return Err(Error::new("Der Befehl ist zu lang."));
        }
        let input = self
            .current()
            .and_then(|session| lock(&session.input).clone())
            .ok_or_else(|| Error::new("Der Testserver läuft nicht."))?;
        input
            .try_send(text)
            .map_err(|_| Error::new("Der Testserver nimmt gerade keine Befehle an."))
    }

    /// Kehrt zurück, sobald der Server beendet ist.
    pub async fn stop(&self) {
        if let Some(session) = self.current() {
            session.stop.cancel();
            session.done.cancelled().await;
        }
    }

    /// Wie `stop`, beendet den Server nach `limit` aber hart.
    pub async fn stop_within(&self, limit: Duration) {
        let Some(session) = self.current() else {
            return;
        };
        session.stop.cancel();
        if tokio::time::timeout(limit, session.done.cancelled())
            .await
            .is_err()
        {
            session.kill.cancel();
            let _ = tokio::time::timeout(Duration::from_secs(3), session.done.cancelled()).await;
        }
    }

    /// Löscht nur die Spielwelt.
    pub async fn reset_world(&self, id: &str) -> Result<()> {
        let dir = self.folder(id)?;
        if self.running() {
            return Err(Error::new("Stoppe zuerst den Server."));
        }
        blocking(move || {
            for world in ["world", "world_nether", "world_the_end"] {
                remove_dir(&dir.join(world))?;
            }
            Ok(())
        })
        .await?;
        self.log(
            "Die Testwelt wurde gelöscht. Beim nächsten Start entsteht eine neue.",
            LogKind::Ok,
        );
        Ok(())
    }

    /// Löscht den Testserver eines Projekts und stoppt ihn vorher, falls er läuft.
    pub async fn delete(&self, id: &str) -> Result<()> {
        let dir = self.folder(id)?;
        if self.current().is_some_and(|session| session.id == id) {
            self.stop().await;
        }
        blocking(move || remove_dir(&dir)).await
    }

    pub async fn wipe(&self) -> Result<()> {
        self.stop().await;
        let dir = self.dir.clone();
        blocking(move || remove_dir(&dir)).await
    }
}

async fn write_commands(mut stdin: ChildStdin, mut receiver: mpsc::Receiver<String>) {
    while let Some(text) = receiver.recv().await {
        let sent = stdin.write_all(format!("{text}\n").as_bytes()).await;
        if sent.is_err() || stdin.flush().await.is_err() {
            return;
        }
    }
}

fn spawn(
    java: &Path,
    ram: u32,
    bundler: &Path,
    launch: Vec<OsString>,
    kind: ServerKind,
    dir: &Path,
) -> Result<Process> {
    let mut repo = OsString::from("-DbundlerRepoDir=");
    repo.push(bundler);
    let mut command = process::command(java, dir);
    command
        .arg("-Xms512M")
        .arg(format!("-Xmx{ram}G"))
        .args([
            "-Dfile.encoding=UTF-8",
            "-Dstdout.encoding=UTF-8",
            "-Dstderr.encoding=UTF-8",
            "-Dsun.stdout.encoding=UTF-8",
            "-Dsun.stderr.encoding=UTF-8",
            "-Dstdin.encoding=UTF-8",
            "-Duser.language=en",
            "-Dterminal.jline=false",
            "-Dterminal.ansi=false",
        ])
        .arg(repo)
        .args(launch)
        .stdin(std::process::Stdio::piped());
    if kind != ServerKind::Velocity {
        command.arg("nogui");
    }
    process::spawn(&mut command)
}

fn is_version(text: &str, min: usize, max: usize) -> bool {
    (min..=max).contains(&text.len())
        && text
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
}

fn check_port(port: u16) -> Result<()> {
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    // Windows erlaubt das Binden an 127.0.0.1 auch dann, wenn ein anderer Server auf 0.0.0.0 lauscht.
    let answered = TcpStream::connect_timeout(&address, Duration::from_millis(300)).is_ok();
    if answered || TcpListener::bind(address).is_err() {
        return Err(Error::new(format!(
            "Port {port} wird schon benutzt, meist von einem anderen Minecraft-Server. Beende ihn oder ändere den Port unter Einstellungen > Testserver."
        )));
    }
    Ok(())
}

/// Legt Projekt und Einstellungen in den Serverordner. Liefert eine Meldung fürs Protokoll.
fn install_files(
    dir: &Path,
    request: &ServerRequest,
    port: u16,
    jar: Option<&Path>,
) -> Result<Option<String>> {
    let velocity = request.kind == ServerKind::Velocity;
    let message = match jar {
        Some(jar) if request.kind != ServerKind::Vanilla => {
            Some(install_jar(dir, request.kind, jar)?)
        }
        _ => {
            install_datapack(dir, &request.name, &request.files)?;
            None
        }
    };
    if velocity {
        let file = dir.join("velocity.toml");
        let text = velocity_toml(read_old(&file)?.as_deref(), port, request.online);
        std::fs::write(file, text)?;
    } else {
        std::fs::write(
            dir.join("eula.txt"),
            format!("# In BlockForge AI bestätigt am {}\neula=true\n", now()),
        )?;
        let file = dir.join("server.properties");
        let old = read_old(&file)?;
        let text = server_properties(old.as_deref(), port, request.online, request.flat);
        std::fs::write(file, text)?;
    }
    Ok(message)
}

fn read_old(file: &Path) -> Result<Option<String>> {
    match std::fs::read(file) {
        Ok(bytes) => Ok(Some(String::from_utf8_lossy(&bytes).into_owned())),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.into()),
    }
}

/// Name des zuletzt abgelegten Projekts. Die Datei könnte verändert sein, deshalb die Prüfung.
fn last_name(note: &Path) -> Option<PathBuf> {
    let name = std::fs::read_to_string(note).ok()?;
    relative(name.trim()).filter(|path| path.components().count() == 1)
}

fn install_jar(dir: &Path, kind: ServerKind, jar: &Path) -> Result<String> {
    let folder = kind.jar_folder();
    let (into, note) = (dir.join(folder), dir.join(JAR_NOTE));
    std::fs::create_dir_all(&into)?;
    if let Some(old) = last_name(&note) {
        remove_file(&into.join(old))?;
    }
    let name = jar
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_default();
    std::fs::copy(jar, into.join(&name))?;
    std::fs::write(note, &name)?;
    if folder == "plugins" {
        let id = uuid::Uuid::new_v4().to_string();
        let (file, text) = bstats(kind == ServerKind::Velocity, &id);
        let file = into.join("bStats").join(file);
        if !file.exists() {
            std::fs::create_dir_all(into.join("bStats"))?;
            std::fs::write(file, text)?;
        }
    }
    Ok(format!("{name} liegt im Ordner „{folder}“"))
}

fn install_datapack(dir: &Path, name: &str, files: &Files) -> Result<()> {
    let mut name: String = name
        .to_lowercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .take(60)
        .collect();
    if name.is_empty() || relative(&name).is_none() {
        name = "projekt".into();
    }
    let (packs, note) = (dir.join("world").join("datapacks"), dir.join(PACK_NOTE));
    if let Some(old) = last_name(&note) {
        remove_dir(&packs.join(old))?;
    }
    let target = packs.join(&name);
    remove_dir(&target)?;
    std::fs::create_dir_all(&target)?;
    write_files(&target, files)?;
    std::fs::write(note, name)?;
    Ok(())
}

fn now() -> String {
    let mut time = SYSTEMTIME::default();
    // SAFETY: Die Struktur ist gültig und wird nur beschrieben.
    unsafe { GetLocalTime(&mut time) };
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}",
        time.wYear, time.wMonth, time.wDay, time.wHour, time.wMinute
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::archive::tests::make_zip;
    use crate::testing::real_tools;

    fn request(kind: &str) -> ServerRequest {
        serde_json::from_value(serde_json::json!({
            "id": "test1234", "name": "Mein Pack!", "kind": kind, "ver": "1.21.4", "loader": "",
            "java": 25, "port": free_port(), "ram": 1, "online": false, "flat": true, "eula": false,
            "files": { "pack.mcmeta": "{}" }
        }))
        .unwrap()
    }

    fn free_port() -> u16 {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        listener.local_addr().unwrap().port()
    }

    fn server(root: &Path, tools: Toolchain) -> (Arc<Server>, Arc<Mutex<Vec<Event>>>) {
        let events = Arc::new(Mutex::new(Vec::new()));
        let sink = events.clone();
        let emit: Emit = Arc::new(move |event| {
            println!("{event:?}");
            lock(&sink).push(event);
        });
        (Arc::new(Server::new(root, Arc::new(tools), emit)), events)
    }

    fn phases(events: &Mutex<Vec<Event>>) -> Vec<ServerPhase> {
        let mut phases: Vec<_> = lock(events)
            .iter()
            .filter_map(|event| match event {
                Event::ServerState(state) => Some(state.state),
                _ => None,
            })
            .collect();
        phases.dedup();
        phases
    }

    #[test]
    fn detects_used_ports() {
        let local = TcpListener::bind("127.0.0.1:0").unwrap();
        assert!(check_port(local.local_addr().unwrap().port()).is_err());
        let all = TcpListener::bind("0.0.0.0:0").unwrap();
        assert!(check_port(all.local_addr().unwrap().port()).is_err());
        assert!(check_port(free_port()).is_ok());
    }

    #[test]
    fn replaces_the_old_jar_and_ignores_a_manipulated_note() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("server");
        std::fs::create_dir_all(&root).unwrap();
        for name in ["a-1.jar", "a-2.jar", "wichtig.txt"] {
            std::fs::write(dir.path().join(name), "x").unwrap();
        }
        install_jar(&root, ServerKind::Paper, &dir.path().join("a-1.jar")).unwrap();
        install_jar(&root, ServerKind::Paper, &dir.path().join("a-2.jar")).unwrap();
        assert!(!root.join("plugins/a-1.jar").exists());
        assert!(root.join("plugins/a-2.jar").exists());
        assert!(root.join("plugins/bStats/config.yml").exists());
        std::fs::write(root.join(JAR_NOTE), "../../wichtig.txt").unwrap();
        install_jar(&root, ServerKind::Paper, &dir.path().join("a-1.jar")).unwrap();
        assert!(dir.path().join("wichtig.txt").exists());
    }

    #[test]
    fn installs_a_datapack_with_settings() {
        let dir = tempfile::tempdir().unwrap();
        let mut request = request("vanilla");
        install_files(dir.path(), &request, 25565, None).unwrap();
        let packs = dir.path().join("world/datapacks");
        assert!(packs.join("meinpack/pack.mcmeta").exists());
        assert!(dir.path().join("eula.txt").exists());
        assert!(dir.path().join("server.properties").exists());
        request.name = "Neu".into();
        install_files(dir.path(), &request, 25565, None).unwrap();
        assert!(!packs.join("meinpack").exists() && packs.join("neu").exists());
    }

    #[tokio::test]
    async fn refuses_to_start_without_eula_or_jar() {
        let dir = tempfile::tempdir().unwrap();
        let (server, events) = server(dir.path(), Toolchain::new(dir.path().join("tools")));
        let error = server.start(request("vanilla"), None).await.unwrap_err();
        assert!(error.message.contains("EULA"));
        assert_eq!(phases(&events), [ServerPhase::Work, ServerPhase::Off]);
        assert!(!server.running());
        let mut request = request("paper");
        request.eula = true;
        let error = server.start(request.clone(), None).await.unwrap_err();
        assert!(error.message.contains("JAR"));
        request.ver = "../1".into();
        let error = server.start(request, None).await.unwrap_err();
        assert_eq!(error.message, "Ungültige Version");
        server.stop().await;
    }

    /// Lädt Velocity (etwa 20 MB) und braucht Java 25 des Nutzers (wird nur gelesen).
    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "startet einen echten Server"]
    async fn runs_a_real_proxy() {
        let dir = tempfile::tempdir().unwrap();
        let jar = dir.path().join("probe.jar");
        make_zip(&jar, &[("a.txt", "x")]);
        let (server, events) = server(dir.path(), real_tools());
        let mut request = request("velocity");
        request.ver = std::env::var("VELOCITY_VERSION").unwrap_or("3.4.0-SNAPSHOT".into());

        // Abbruch mitten in der Vorbereitung
        let starting = tokio::spawn({
            let (server, request, jar) = (server.clone(), request.clone(), jar.clone());
            async move { server.start(request, Some(jar)).await }
        });
        tokio::time::sleep(Duration::from_millis(500)).await;
        server.stop().await;
        assert!(!server.running());
        assert!(starting.await.unwrap().unwrap_err().cancelled);
        lock(&events).clear();

        server.start(request.clone(), Some(jar)).await.unwrap();
        assert!(server.start(request.clone(), None).await.is_err());
        for _ in 0..120 {
            if phases(&events).contains(&ServerPhase::On) {
                break;
            }
            tokio::time::sleep(Duration::from_millis(500)).await;
        }
        assert!(phases(&events).contains(&ServerPhase::On));
        let port = request.port as u16;
        assert!(check_port(port).is_err());
        server.command("velocity info").unwrap();
        tokio::time::sleep(Duration::from_secs(1)).await;
        server.stop().await;
        assert!(!server.running());
        assert!(check_port(port).is_ok());
        assert_eq!(
            phases(&events),
            [
                ServerPhase::Work,
                ServerPhase::On,
                ServerPhase::Stop,
                ServerPhase::Off
            ]
        );
        server.delete("test1234").await.unwrap();
    }
}
