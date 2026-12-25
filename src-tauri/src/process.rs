//! Unsichtbare Kindprozesse, die spätestens mit der App enden.
use std::ffi::OsStr;
use std::path::Path;
use std::process::Stdio;
use std::sync::Arc;

use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;
use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, IsProcessInJob, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation,
    SetInformationJobObject, TerminateJobObject,
};
use windows_sys::Win32::System::Threading::{
    CREATE_NO_WINDOW, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
};

use crate::error::{Error, Result};
use crate::events::{LogLine, LogPump};
use crate::task::check;

/// Längere Zeilen werden geteilt, damit Ausgaben ohne Umbruch den Speicher nicht füllen.
const MAX_LINE: usize = 64 * 1024;

/// Prozessgruppe: Windows beendet alle Mitglieder, sobald das Handle zu ist, auch nach einem Absturz.
struct Job(HANDLE);

// SAFETY: Ein Job-Handle darf aus jedem Thread benutzt werden.
unsafe impl Send for Job {}
unsafe impl Sync for Job {}

impl Job {
    fn new() -> std::io::Result<Self> {
        // SAFETY: Null-Zeiger sind hier erlaubt (Standardrechte, kein Name).
        let handle = unsafe { CreateJobObjectW(std::ptr::null(), std::ptr::null()) };
        if handle.is_null() {
            return Err(std::io::Error::last_os_error());
        }
        let job = Self(handle);
        let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        // SAFETY: Zeiger und Größe gehören zur selben, gültigen Struktur.
        let ok = unsafe {
            SetInformationJobObject(
                job.0,
                JobObjectExtendedLimitInformation,
                (&raw const limits).cast(),
                size_of_val(&limits) as u32,
            )
        };
        if ok == 0 {
            return Err(std::io::Error::last_os_error());
        }
        Ok(job)
    }

    fn add(&self, child: &Child) -> std::io::Result<()> {
        let Some(process) = child.raw_handle() else {
            return Ok(());
        };
        // SAFETY: Beide Handles sind gültig, solange `self` und `child` leben.
        if unsafe { AssignProcessToJobObject(self.0, process.cast()) } == 0 {
            return Err(std::io::Error::last_os_error());
        }
        Ok(())
    }

    fn contains(&self, pid: u32) -> bool {
        let mut inside = 0;
        // SAFETY: Das Prozess-Handle wird nur bei Erfolg benutzt und wieder geschlossen.
        unsafe {
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if process.is_null() {
                return false;
            }
            IsProcessInJob(process, self.0, &raw mut inside);
            CloseHandle(process);
        }
        inside != 0
    }

    fn kill(&self) {
        // SAFETY: Das Handle ist gültig, solange `self` lebt.
        unsafe { TerminateJobObject(self.0, 1) };
    }
}

impl Drop for Job {
    fn drop(&mut self) {
        // SAFETY: Das Handle gehört nur diesem Wert.
        unsafe { CloseHandle(self.0) };
    }
}

pub struct Process {
    pub child: Child,
    job: Arc<Job>,
}

/// Zeigt, welche Prozesse zusammengehören.
#[derive(Clone)]
pub struct Group(Arc<Job>);

impl Group {
    pub fn contains(&self, pid: u32) -> bool {
        self.0.contains(pid)
    }
}

impl Process {
    pub fn group(&self) -> Group {
        Group(self.job.clone())
    }

    /// Wartet auf das Ende und räumt danach übrig gebliebene Unterprozesse ab.
    pub async fn wait(&mut self) -> Result<i32> {
        let status = self.child.wait().await;
        self.job.kill();
        Ok(status?.code().unwrap_or(-1))
    }

    /// Beendet den Prozess samt allen Unterprozessen.
    pub fn kill(&mut self) {
        self.job.kill();
        let _ = self.child.start_kill();
    }
}

pub fn command(exe: impl AsRef<OsStr>, dir: &Path) -> Command {
    let mut command = Command::new(exe);
    command
        .current_dir(dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW)
        .kill_on_drop(true);
    for name in ["JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS"] {
        command.env_remove(name);
    }
    command
}

pub fn spawn(command: &mut Command) -> Result<Process> {
    let job = Arc::new(Job::new()?);
    let mut child = command.spawn().map_err(|error| {
        let name = command.as_std().get_program().to_string_lossy().to_string();
        Error::new(format!("{name} konnte nicht gestartet werden: {error}"))
    })?;
    if let Err(error) = job.add(&child) {
        // Schon wieder beendet ist kein Fehler, den meldet `wait`.
        if matches!(child.try_wait(), Ok(None)) {
            let _ = child.start_kill();
            return Err(error.into());
        }
    }
    Ok(Process { child, job })
}

/// Liest Zeilen als UTF-8 (ungültige Zeichen werden ersetzt) und schickt sie der Reihe nach weiter.
pub async fn forward<T>(
    reader: impl AsyncRead + Unpin,
    sender: mpsc::Sender<T>,
    map: impl Fn(String) -> T,
) {
    let mut reader = BufReader::new(reader);
    let mut line = Vec::new();
    loop {
        let (used, complete) = match reader.fill_buf().await {
            Ok([]) | Err(_) => break,
            Ok(chunk) => {
                let end = chunk.iter().position(|b| *b == b'\n');
                let part = &chunk[..end.unwrap_or(chunk.len())];
                let part = &part[..part.len().min(MAX_LINE - line.len())];
                line.extend_from_slice(part);
                if Some(part.len()) == end {
                    (part.len() + 1, true)
                } else {
                    (part.len(), line.len() == MAX_LINE)
                }
            }
        };
        reader.consume(used);
        if complete && !send(&mut line, &sender, &map).await {
            return;
        }
    }
    send(&mut line, &sender, &map).await;
}

async fn send<T>(line: &mut Vec<u8>, sender: &mpsc::Sender<T>, map: &impl Fn(String) -> T) -> bool {
    let text = String::from_utf8_lossy(line).trim_end().to_string();
    line.clear();
    text.is_empty() || sender.send(map(text)).await.is_ok()
}

/// Führt ein Programm bis zum Ende aus und meldet seine Ausgabe. `is_error` kennzeichnet stderr.
pub async fn run_logged(
    command: &mut Command,
    cancel: &CancellationToken,
    out: impl Fn(LogLine) + Send + Sync + 'static,
    classify: impl Fn(String, bool) -> LogLine,
) -> Result<i32> {
    check(cancel)?;
    let mut process = spawn(command)?;
    let (stdout, stderr) = (process.child.stdout.take(), process.child.stderr.take());
    let pump = LogPump::new(out);
    let (out_sender, err_sender) = (pump.sender(), pump.sender());
    let read_out = async {
        if let Some(stdout) = stdout {
            forward(stdout, out_sender, |line| classify(line, false)).await;
        }
    };
    let read_err = async {
        if let Some(stderr) = stderr {
            forward(stderr, err_sender, |line| classify(line, true)).await;
        }
    };
    let wait = async {
        let done = tokio::select! {
            code = process.wait() => Some(code),
            () = cancel.cancelled() => None,
        };
        match done {
            Some(code) => code,
            None => {
                process.kill();
                process.wait().await
            }
        }
    };
    let (code, (), ()) = tokio::join!(wait, read_out, read_err);
    pump.finish().await;
    check(cancel)?;
    code
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::LogKind;
    use crate::task::lock;
    use std::sync::Mutex;
    use std::time::{Duration, Instant};

    async fn lines(input: &[u8]) -> Vec<String> {
        let (sender, mut receiver) = mpsc::channel(100);
        forward(input, sender, |line| line).await;
        let mut lines = Vec::new();
        while let Some(line) = receiver.recv().await {
            lines.push(line);
        }
        lines
    }

    #[tokio::test]
    async fn reads_lines_without_losing_any() {
        assert_eq!(
            lines("a\r\n\nGrün\nbÿ".as_bytes()).await,
            ["a", "Grün", "bÿ"]
        );
        assert_eq!(lines(b"x\xff\nend").await, ["x\u{fffd}", "end"]);
        let long = vec![b'x'; MAX_LINE * 2 + 5];
        let parts: Vec<usize> = lines(&long).await.iter().map(String::len).collect();
        assert_eq!(parts, [MAX_LINE, MAX_LINE, 5]);
    }

    #[tokio::test]
    async fn returns_output_and_exit_code() {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let sink = seen.clone();
        let mut cmd = command("cmd.exe", &std::env::temp_dir());
        cmd.args(["/d", "/c", "echo eins& echo zwei& exit 7"]);
        let code = run_logged(
            &mut cmd,
            &CancellationToken::new(),
            move |line| lock(&sink).push(line.line),
            |line, _| LogLine::new(line, LogKind::Plain),
        )
        .await;
        assert_eq!(code, Ok(7));
        assert_eq!(*lock(&seen), ["eins", "zwei"]);
    }

    #[tokio::test]
    async fn cancel_kills_the_whole_tree() {
        let cancel = CancellationToken::new();
        let stop = cancel.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(500)).await;
            stop.cancel();
        });
        let started = Instant::now();
        // Der Enkelprozess hält die Ausgabe offen, ohne Kill-Tree würde das 30 s dauern.
        let mut cmd = command("cmd.exe", &std::env::temp_dir());
        cmd.args(["/d", "/c", "cmd /d /c ping -n 30 127.0.0.1"]);
        let result = run_logged(
            &mut cmd,
            &cancel,
            |_| {},
            |line, _| LogLine::new(line, LogKind::Plain),
        )
        .await;
        assert!(result.unwrap_err().cancelled);
        assert!(started.elapsed() < Duration::from_secs(10));
    }
}
