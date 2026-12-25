//! Meldungen an die Oberfläche.
use std::collections::VecDeque;
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tokio::sync::mpsc;
use tokio::task::JoinHandle;

/// Fortschritt: Text und 0-100 oder -1, wenn unbekannt.
pub type Report<'a> = &'a (dyn Fn(&str, i32) + Send + Sync);
/// Wie `Report`, aber auch über Thread-Grenzen hinweg.
pub type SharedReport = Arc<dyn Fn(&str, i32) + Send + Sync>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum LogKind {
    #[serde(rename = "")]
    Plain,
    #[serde(rename = "info")]
    Info,
    #[serde(rename = "ok")]
    Ok,
    #[serde(rename = "warn")]
    Warn,
    #[serde(rename = "err")]
    Err,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LogLine {
    pub line: String,
    pub kind: LogKind,
}

impl LogLine {
    pub fn new(line: impl Into<String>, kind: LogKind) -> Self {
        Self {
            line: line.into(),
            kind,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ServerPhase {
    Off,
    Work,
    On,
    Stop,
}

#[derive(Debug, Clone, Serialize)]
pub struct ServerState {
    pub state: ServerPhase,
    pub text: String,
    pub pct: i32,
    pub crashed: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AiPhase {
    Off,
    Work,
    On,
    Error,
}

#[derive(Debug, Clone, Serialize)]
pub struct AiEngineState {
    pub state: AiPhase,
    pub text: String,
    pub pct: i32,
    pub installed: bool,
}

/// Rückfrage, ob Claude ein Werkzeug benutzen darf.
#[derive(Debug, Clone, Serialize)]
pub struct AgentAsk {
    pub id: String,
    pub tool: String,
    pub detail: String,
}

#[derive(Debug, Clone)]
pub enum Event {
    BuildLog(LogLine),
    ServerLog(LogLine),
    ServerState(ServerState),
    AiState(AiEngineState),
    MinecraftLog(LogLine),
    AgentAsk(AgentAsk),
}

pub type Emit = Arc<dyn Fn(Event) + Send + Sync>;

const WINDOW: Duration = Duration::from_secs(1);
const HEAD: usize = 800;
const TAIL: usize = 200;

/// Reicht Zeilen in Reihenfolge weiter. Bei einer Flut bleiben je Sekunde Anfang und Ende erhalten.
pub struct LogPump {
    sender: mpsc::Sender<LogLine>,
    task: JoinHandle<()>,
}

impl LogPump {
    pub fn new(out: impl Fn(LogLine) + Send + Sync + 'static) -> Self {
        let (sender, receiver) = mpsc::channel(256);
        Self {
            sender,
            task: tokio::spawn(pump(receiver, out)),
        }
    }

    pub fn sender(&self) -> mpsc::Sender<LogLine> {
        self.sender.clone()
    }

    /// Wartet, bis alle Zeilen gemeldet sind. Alle Sender müssen vorher weg sein.
    pub async fn finish(self) {
        drop(self.sender);
        let _ = self.task.await;
    }
}

async fn pump(mut receiver: mpsc::Receiver<LogLine>, out: impl Fn(LogLine)) {
    let mut tail = VecDeque::new();
    let mut skipped = 0usize;
    let mut sent = 0usize;
    let flush = |tail: &mut VecDeque<LogLine>, skipped: &mut usize| {
        if *skipped > 0 {
            let text = format!("… {skipped} Zeilen übersprungen");
            out(LogLine::new(text, LogKind::Warn));
            *skipped = 0;
        }
        tail.drain(..).for_each(&out);
    };
    let mut tick = tokio::time::interval(WINDOW);
    loop {
        tokio::select! {
            _ = tick.tick() => {
                flush(&mut tail, &mut skipped);
                sent = 0;
            }
            line = receiver.recv() => {
                let Some(line) = line else { break };
                if sent < HEAD {
                    sent += 1;
                    out(line);
                } else {
                    tail.push_back(line);
                    if tail.len() > TAIL {
                        tail.pop_front();
                        skipped += 1;
                    }
                }
            }
        }
    }
    flush(&mut tail, &mut skipped);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::task::lock;
    use std::sync::Mutex;

    #[tokio::test]
    async fn keeps_order_and_limits_floods() {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let sink = seen.clone();
        let pump = LogPump::new(move |line| lock(&sink).push(line.line));
        let sender = pump.sender();
        for n in 0..50_000 {
            let line = LogLine::new(n.to_string(), LogKind::Plain);
            sender.send(line).await.unwrap();
        }
        drop(sender);
        pump.finish().await;
        let seen = lock(&seen);
        assert!(seen.len() < 20_000, "{}", seen.len());
        assert!(seen.iter().any(|l| l.contains("übersprungen")));
        let numbers: Vec<u32> = seen.iter().filter_map(|l| l.parse().ok()).collect();
        assert!(numbers.is_sorted());
        assert_eq!(numbers.first(), Some(&0));
        assert_eq!(numbers.last(), Some(&49_999));
    }

    #[test]
    fn log_kinds_match_the_frontend() {
        let json = serde_json::to_string(&LogLine::new("a", LogKind::Plain)).unwrap();
        assert_eq!(json, r#"{"line":"a","kind":""}"#);
    }
}
