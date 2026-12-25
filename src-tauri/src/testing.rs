//! Kleiner HTTP-Server für Tests: beantwortet Verbindungen der Reihe nach mit festen Antworten.
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio_util::sync::CancellationToken;

use crate::task::lock;

pub struct Reply {
    data: Vec<u8>,
    hang: bool,
}

impl Reply {
    pub fn raw(text: &str) -> Self {
        Self {
            data: text.into(),
            hang: false,
        }
    }

    pub fn ok(body: &str) -> Self {
        let length = body.len();
        Self::raw(&format!(
            "HTTP/1.1 200 OK\r\nContent-Length: {length}\r\n\r\n{body}"
        ))
    }

    /// Lässt die Verbindung danach offen, bis die Gegenseite sie schließt.
    pub fn hang(text: &str) -> Self {
        Self {
            data: text.into(),
            hang: true,
        }
    }
}

pub struct TestServer {
    pub url: String,
    pub requests: Arc<Mutex<Vec<String>>>,
    closed: CancellationToken,
}

impl TestServer {
    /// Wartet, bis der Client eine offen gehaltene Verbindung beendet hat.
    pub async fn wait_closed(&self) {
        tokio::time::timeout(Duration::from_secs(5), self.closed.cancelled())
            .await
            .expect("Verbindung wurde nicht beendet");
    }
}

pub async fn serve(replies: Vec<Reply>) -> TestServer {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let requests = Arc::new(Mutex::new(Vec::new()));
    let closed = CancellationToken::new();
    let (log, done) = (requests.clone(), closed.clone());
    tokio::spawn(async move {
        for reply in replies {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut request = Vec::new();
            while !complete(&request) {
                let mut buffer = [0; 4096];
                match socket.read(&mut buffer).await {
                    Ok(count) if count > 0 => request.extend_from_slice(&buffer[..count]),
                    _ => break,
                }
            }
            lock(&log).push(String::from_utf8_lossy(&request).to_string());
            let _ = socket.write_all(&reply.data).await;
            if reply.hang {
                let done = done.clone();
                tokio::spawn(async move {
                    while matches!(socket.read(&mut [0; 64]).await, Ok(count) if count > 0) {}
                    done.cancel();
                });
            } else {
                let _ = socket.shutdown().await;
            }
        }
    });
    TestServer {
        url,
        requests,
        closed,
    }
}

fn complete(request: &[u8]) -> bool {
    let text = String::from_utf8_lossy(request);
    let Some((head, body)) = text.split_once("\r\n\r\n") else {
        return false;
    };
    let length = head
        .lines()
        .find_map(|line| {
            let (name, value) = line.split_once(':')?;
            name.eq_ignore_ascii_case("content-length")
                .then(|| value.trim().parse::<usize>().ok())?
        })
        .unwrap_or(0);
    body.len() >= length
}

/// Vorhandenes Java 25 und Gradle des Nutzers. Tests lesen dort nur.
pub fn real_tools() -> crate::toolchain::Toolchain {
    let local = std::env::var_os("LOCALAPPDATA").expect("LOCALAPPDATA fehlt");
    let dir = std::path::Path::new(&local).join("BlockForgeAI/tools");
    let tools = crate::toolchain::Toolchain::new(dir);
    assert!(tools.ready(), "Java 25 und Gradle sind nicht installiert");
    tools
}
