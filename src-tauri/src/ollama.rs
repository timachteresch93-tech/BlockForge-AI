//! Zugriff auf die Ollama-Schnittstelle, eingebaut oder vom Nutzer installiert.
use std::collections::{HashMap, VecDeque};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

use reqwest::{Client, Method, Response, Url};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio_util::sync::CancellationToken;

use crate::download::prepare_tls;
use crate::error::{Error, Result};
use crate::task::{cancellable, lock};

static CLIENT: LazyLock<Option<Client>> = LazyLock::new(|| {
    prepare_tls();
    // Kein Proxy und keine Weiterleitung: Anfragen dürfen diesen PC nicht verlassen.
    Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .ok()
});

const SHORT: Duration = Duration::from_secs(4);
/// Eine einzelne Zeile ist nie so groß, das wäre keine Ollama-Antwort.
const MAX_LINE: usize = 16 << 20;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct AiModel {
    pub name: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiMessage {
    pub role: Role,
    pub content: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub images: Vec<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    System,
    User,
    Assistant,
}

#[derive(Debug, Clone)]
pub struct Chat<'a> {
    pub model: &'a str,
    pub messages: &'a [AiMessage],
    pub num_ctx: u32,
    pub temperature: f64,
    pub num_predict: Option<i32>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct PullProgress {
    pub completed: u64,
    pub total: u64,
}

/// Prüft die Adresse eines eigenen Ollama. Nur dieser PC ist erlaubt.
pub fn local_url(url: &str) -> Result<String> {
    let refused = || {
        Error::new("Nur Adressen auf diesem PC sind erlaubt, zum Beispiel http://localhost:11434.")
    };
    let url = Url::parse(url.trim()).map_err(|_| refused())?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
    let plain = url.username().is_empty()
        && url.password().is_none()
        && url.path() == "/"
        && url.query().is_none();
    if url.scheme() != "http" || !local || !plain {
        return Err(refused());
    }
    Ok(url.origin().ascii_serialization())
}

/// Laufende Anfragen, einzeln abbrechbar.
#[derive(Default)]
pub struct Requests {
    active: Mutex<Active>,
}

#[derive(Default)]
struct Active {
    running: HashMap<String, CancellationToken>,
    /// Abbrüche, die vor dem Start ihrer Anfrage eingetroffen sind
    early: VecDeque<String>,
}

pub struct RequestGuard<'a> {
    requests: &'a Requests,
    id: String,
    pub cancel: CancellationToken,
}

impl Requests {
    pub fn begin(&self, id: &str) -> Result<RequestGuard<'_>> {
        let mut active = lock(&self.active);
        if active.running.contains_key(id) {
            return Err(Error::new("Diese KI-Anfrage läuft schon."));
        }
        let cancel = CancellationToken::new();
        if let Some(index) = active.early.iter().position(|early| early == id) {
            active.early.remove(index);
            cancel.cancel();
        }
        active.running.insert(id.to_string(), cancel.clone());
        Ok(RequestGuard {
            requests: self,
            id: id.to_string(),
            cancel,
        })
    }

    pub fn cancel(&self, id: &str) {
        let mut active = lock(&self.active);
        if let Some(cancel) = active.running.get(id) {
            cancel.cancel();
            return;
        }
        active.early.push_back(id.to_string());
        if active.early.len() > 64 {
            active.early.pop_front();
        }
    }

    pub fn cancel_all(&self) {
        lock(&self.active)
            .running
            .values()
            .for_each(CancellationToken::cancel);
    }
}

impl Drop for RequestGuard<'_> {
    fn drop(&mut self) {
        lock(&self.requests.active).running.remove(&self.id);
    }
}

/// Zerlegt einen Strom in JSON-Zeilen, auch wenn die Datenpakete mitten im Zeichen enden.
#[derive(Default)]
pub struct Ndjson {
    buffer: Vec<u8>,
}

impl Ndjson {
    pub fn push(&mut self, chunk: &[u8]) -> Result<Vec<Value>> {
        let searched = self.buffer.len();
        self.buffer.extend_from_slice(chunk);
        let Some(end) = self.buffer[searched..].iter().rposition(|b| *b == b'\n') else {
            if self.buffer.len() > MAX_LINE {
                return Err(unreadable());
            }
            return Ok(Vec::new());
        };
        let rest = self.buffer.split_off(searched + end + 1);
        let lines = std::mem::replace(&mut self.buffer, rest);
        parse_lines(&lines)
    }

    /// Letzte Zeile ohne abschließenden Umbruch.
    fn finish(self) -> Result<Vec<Value>> {
        parse_lines(&self.buffer)
    }
}

fn parse_lines(bytes: &[u8]) -> Result<Vec<Value>> {
    let mut values = Vec::new();
    for line in bytes.split(|b| *b == b'\n') {
        if line.iter().all(u8::is_ascii_whitespace) {
            continue;
        }
        values.push(serde_json::from_slice(line).map_err(|_| unreadable())?);
    }
    Ok(values)
}

fn unreadable() -> Error {
    Error::new("Die KI hat eine unlesbare Antwort geschickt.")
}

fn error_text(value: &Value) -> Option<String> {
    match value.get("error")? {
        Value::Null => None,
        Value::String(text) => Some(explain(text)),
        other => Some(explain(&other.to_string())),
    }
}

/// Ollama meldet Fehler nur auf Englisch.
fn explain(error: &str) -> String {
    let lower = error.to_lowercase();
    let has = |part: &str| lower.contains(part);
    if has("context length") || has("context window") {
        "Die Anfrage ist zu lang für die KI. Kürze sie oder nimm das Profil „Stark“.".into()
    } else if has("unexpectedly stopped") || has("terminated") || has("out of memory") {
        "Die KI ist abgestürzt, meist weil der Speicher nicht reicht. Schließe andere Programme oder nimm eine kleinere KI.".into()
    } else if has("requires more system memory") {
        "Für dieses Modell reicht der Arbeitsspeicher nicht. Schließe andere Programme oder nimm eine kleinere KI.".into()
    } else {
        format!("Die KI meldet einen Fehler: {error}")
    }
}

async fn send(
    base: &str,
    method: Method,
    path: &str,
    body: Option<Value>,
    timeout: Option<Duration>,
) -> Result<Response> {
    let client = CLIENT
        .as_ref()
        .ok_or_else(|| Error::new("Die Verbindung zur KI konnte nicht vorbereitet werden."))?;
    let mut request = client.request(method, format!("{base}{path}"));
    if let Some(body) = &body {
        request = request.json(body);
    }
    if let Some(timeout) = timeout {
        request = request.timeout(timeout);
    }
    let response = request.send().await.map_err(|error| {
        if error.is_connect() || error.is_timeout() {
            Error::new("Es wurde keine laufende KI gefunden.")
        } else {
            lost()
        }
    })?;
    if response.status().is_success() {
        return Ok(response);
    }
    let status = response.status().as_u16();
    let message = response
        .json::<Value>()
        .await
        .ok()
        .and_then(|body| error_text(&body));
    Err(Error::new(message.unwrap_or(format!(
        "Die KI antwortet mit Fehler {status}."
    ))))
}

fn lost() -> Error {
    Error::new("Die Verbindung zur KI wurde unterbrochen.")
}

/// Liest einen NDJSON-Strom. Bei einem Abbruch endet die Verbindung, dadurch stoppt auch Ollama.
async fn stream(
    base: &str,
    path: &str,
    body: Value,
    cancel: &CancellationToken,
    mut on: impl FnMut(&Value),
) -> Result<()> {
    cancellable(cancel, async {
        let mut response = send(base, Method::POST, path, Some(body), None).await?;
        let mut parser = Ndjson::default();
        let mut handle = |values: Vec<Value>| {
            for value in values {
                if let Some(error) = error_text(&value) {
                    return Err(Error::new(error));
                }
                on(&value);
            }
            Ok(())
        };
        while let Some(chunk) = response.chunk().await.map_err(|_| lost())? {
            handle(parser.push(&chunk)?)?;
        }
        handle(parser.finish()?)
    })
    .await
}

pub async fn is_up(base: &str) -> bool {
    let timeout = Some(Duration::from_secs(2));
    send(base, Method::GET, "/api/version", None, timeout)
        .await
        .is_ok()
}

/// Geladene Modelle ohne Cloud-Modelle, die nicht auf diesem PC laufen.
pub async fn models(base: &str) -> Result<Vec<AiModel>> {
    let response = send(base, Method::GET, "/api/tags", None, Some(SHORT)).await?;
    let body: Value = response.json().await.map_err(|_| unreadable())?;
    let models = body["models"].as_array().map(Vec::as_slice);
    Ok(models
        .unwrap_or_default()
        .iter()
        .filter(|model| {
            model["remote_host"]
                .as_str()
                .is_none_or(|host| host.is_empty())
        })
        .filter_map(|model| {
            Some(AiModel {
                name: model["name"].as_str()?.to_string(),
                size: model["size"].as_u64().unwrap_or(0),
            })
        })
        .filter(|model| !model.name.to_lowercase().contains("cloud"))
        .collect())
}

pub async fn pull(
    base: &str,
    model: &str,
    cancel: &CancellationToken,
    on_progress: impl Fn(PullProgress),
) -> Result<()> {
    let mut layers: HashMap<String, PullProgress> = HashMap::new();
    let mut success = false;
    let mut last: Option<Instant> = None;
    let mut sum = PullProgress::default();
    let body = json!({ "model": model, "stream": true });
    stream(base, "/api/pull", body, cancel, |value| {
        success |= value["status"] == "success";
        let (Some(digest), Some(total)) = (value["digest"].as_str(), value["total"].as_u64())
        else {
            return;
        };
        let completed = value["completed"].as_u64().unwrap_or(0);
        layers.insert(digest.to_string(), PullProgress { completed, total });
        sum = layers
            .values()
            .fold(PullProgress::default(), |sum, layer| PullProgress {
                completed: sum.completed + layer.completed,
                total: sum.total + layer.total,
            });
        // Ollama meldet sehr oft, die Anzeige braucht höchstens zehn Werte je Sekunde.
        if last.is_none_or(|last| last.elapsed() > Duration::from_millis(100)) {
            last = Some(Instant::now());
            on_progress(sum);
        }
    })
    .await?;
    if !success {
        return Err(lost());
    }
    on_progress(sum);
    Ok(())
}

pub async fn delete(base: &str, model: &str) -> Result<()> {
    let body = json!({ "model": model });
    let timeout = Some(Duration::from_secs(30));
    send(base, Method::DELETE, "/api/delete", Some(body), timeout).await?;
    Ok(())
}

pub async fn unload(base: &str, model: &str) -> Result<()> {
    let body = json!({ "model": model, "keep_alive": 0 });
    let timeout = Some(Duration::from_secs(30));
    send(base, Method::POST, "/api/generate", Some(body), timeout).await?;
    Ok(())
}

fn chat_body(chat: &Chat<'_>) -> Value {
    let mut options = json!({
        "num_ctx": chat.num_ctx,
        "temperature": chat.temperature,
        "presence_penalty": 0,
    });
    if let Some(limit) = chat.num_predict {
        options["num_predict"] = limit.into();
    }
    json!({
        "model": chat.model,
        "messages": chat.messages,
        "stream": true,
        "think": false,
        "keep_alive": "10m",
        "options": options,
    })
}

pub async fn chat(
    base: &str,
    chat: &Chat<'_>,
    cancel: &CancellationToken,
    on_delta: impl Fn(&str),
) -> Result<()> {
    let mut done = false;
    stream(base, "/api/chat", chat_body(chat), cancel, |value| {
        done |= value["done"] == true;
        if let Some(text) = value.pointer("/message/content").and_then(Value::as_str)
            && !text.is_empty()
        {
            on_delta(text);
        }
    })
    .await?;
    if done { Ok(()) } else { Err(lost()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{Reply, serve};

    fn simple(messages: &[AiMessage]) -> Chat<'_> {
        Chat {
            model: "m",
            messages,
            num_ctx: 8192,
            temperature: 0.2,
            num_predict: None,
        }
    }

    async fn run(reply: Reply) -> (Result<()>, String) {
        let server = serve(vec![reply]).await;
        let text = Mutex::new(String::new());
        let cancel = CancellationToken::new();
        let result = chat(&server.url, &simple(&[]), &cancel, |delta| {
            lock(&text).push_str(delta);
        })
        .await;
        (result, text.into_inner().unwrap())
    }

    #[test]
    fn allows_only_this_pc() {
        assert_eq!(
            local_url("http://localhost:11434/").unwrap(),
            "http://localhost:11434"
        );
        assert_eq!(
            local_url(" http://127.0.0.1:80 ").unwrap(),
            "http://127.0.0.1"
        );
        for url in [
            "https://localhost:11434",
            "http://192.168.0.2:11434",
            "http://localhost.evil.de",
            "http://localhost@evil.de",
            "http://user:pw@localhost",
            "http://localhost:11434/pfad",
            "http://0.0.0.0:11434",
            "file:///c:/x",
            "localhost:11434",
            "",
        ] {
            assert!(local_url(url).is_err(), "{url}");
        }
    }

    #[test]
    fn splits_ndjson_at_any_byte() {
        let text = "{\"a\":\"Grüße\"}\r\n\n{\"b\":1}\n{\"c\":2}";
        for size in 1..text.len() {
            let mut parser = Ndjson::default();
            let mut values = Vec::new();
            for chunk in text.as_bytes().chunks(size) {
                values.extend(parser.push(chunk).unwrap());
            }
            values.extend(parser.finish().unwrap());
            assert_eq!(
                values,
                [json!({"a": "Grüße"}), json!({"b": 1}), json!({"c": 2})]
            );
        }
        assert!(Ndjson::default().push(b"kein json\n").is_err());
    }

    #[tokio::test]
    async fn streams_a_chat() {
        let (result, text) = run(Reply::ok(
            "{\"message\":{\"content\":\"Hal\"}}\n{\"message\":{\"content\":\"lo\"}}\n{\"message\":{\"content\":\"\"},\"done\":true}",
        ))
        .await;
        assert_eq!((result, text.as_str()), (Ok(()), "Hallo"));
    }

    #[tokio::test]
    async fn reports_errors_in_the_stream_and_in_the_status() {
        let (result, text) = run(Reply::ok(
            "{\"message\":{\"content\":\"A\"}}\n{\"error\":\"zu wenig Speicher\"}",
        ))
        .await;
        assert_eq!(
            result.unwrap_err().message,
            "Die KI meldet einen Fehler: zu wenig Speicher"
        );
        assert_eq!(text, "A");

        let (result, _) = run(Reply::raw(
            "HTTP/1.1 404 Not Found\r\nContent-Length: 27\r\n\r\n{\"error\":\"model not found\"}",
        ))
        .await;
        assert!(result.unwrap_err().message.ends_with("model not found"));
        assert!(explain("the prompt is longer than the context length").contains("zu lang"));
        assert!(explain("model runner has unexpectedly stopped").contains("abgestürzt"));

        // abgeschnittene Antwort
        let (result, _) = run(Reply::ok("{\"message\":{\"content\":\"A\"}}\n")).await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn cancel_closes_the_connection() {
        let server = serve(vec![Reply::hang(
            "HTTP/1.1 200 OK\r\nContent-Length: 1000\r\n\r\n{\"message\":{\"content\":\"A\"}}\n",
        )])
        .await;
        let requests = Requests::default();
        let guard = requests.begin("a").unwrap();
        let result = chat(&server.url, &simple(&[]), &guard.cancel, |_| {
            requests.cancel("a");
        })
        .await;
        assert!(result.unwrap_err().cancelled);
        server.wait_closed().await;
    }

    #[tokio::test]
    async fn an_early_cancel_is_not_lost() {
        let requests = Requests::default();
        requests.cancel("a");
        let guard = requests.begin("a").unwrap();
        assert!(guard.cancel.is_cancelled());
        // Der Server ist nicht erreichbar, es darf gar keine Verbindung entstehen.
        let result = chat("http://127.0.0.1:1", &simple(&[]), &guard.cancel, |_| {}).await;
        assert!(result.unwrap_err().cancelled);
        assert!(requests.begin("a").is_err());
        drop(guard);
        assert!(!requests.begin("a").unwrap().cancel.is_cancelled());
    }

    #[tokio::test]
    async fn sums_up_pull_progress() {
        let server = serve(vec![Reply::ok(
            "{\"status\":\"pulling manifest\"}\n{\"digest\":\"a\",\"total\":10,\"completed\":10}\n{\"digest\":\"b\",\"total\":5}\n{\"digest\":\"b\",\"total\":5,\"completed\":3}\n{\"status\":\"success\"}\n",
        )])
        .await;
        let seen = Mutex::new(Vec::new());
        let cancel = CancellationToken::new();
        pull(&server.url, "m", &cancel, |p| lock(&seen).push(p))
            .await
            .unwrap();
        let last = *lock(&seen).last().unwrap();
        assert_eq!((last.completed, last.total), (13, 15));

        let server = serve(vec![Reply::ok("{\"status\":\"pulling manifest\"}\n")]).await;
        assert!(pull(&server.url, "m", &cancel, |_| {}).await.is_err());
    }

    #[tokio::test]
    async fn lists_only_local_models() {
        let server = serve(vec![Reply::ok(
            "{\"models\":[{\"name\":\"a:7b\",\"size\":5},{\"name\":\"b-cloud\",\"size\":1},{\"name\":\"c\",\"remote_host\":\"https://x\"}]}",
        )])
        .await;
        assert_eq!(
            models(&server.url).await.unwrap(),
            [AiModel {
                name: "a:7b".into(),
                size: 5
            }]
        );
    }

    #[test]
    fn builds_the_request_like_before() {
        let messages: Vec<AiMessage> =
            serde_json::from_value(json!([{ "role": "user", "content": "Hi" }])).unwrap();
        let mut chat = simple(&messages);
        chat.num_predict = Some(20);
        assert_eq!(
            chat_body(&chat),
            json!({
                "model": "m",
                "messages": [{ "role": "user", "content": "Hi" }],
                "stream": true,
                "think": false,
                "keep_alive": "10m",
                "options": {
                    "num_ctx": 8192, "temperature": 0.2, "presence_penalty": 0, "num_predict": 20
                }
            })
        );
    }

    /// Fragt nur ab, was ein laufendes eigenes Ollama schon hat.
    #[tokio::test]
    #[ignore = "braucht ein laufendes Ollama auf Port 11434"]
    async fn talks_to_a_real_ollama() {
        let base = local_url("http://localhost:11434").unwrap();
        let models = models(&base).await.unwrap();
        println!("{models:?}");
        let Some(model) = models.iter().min_by_key(|model| model.size) else {
            return;
        };
        let messages: Vec<AiMessage> = serde_json::from_value(
            json!([{ "role": "user", "content": "Antworte nur mit: Bereit" }]),
        )
        .unwrap();
        let mut request = simple(&messages);
        request.model = &model.name;
        request.num_predict = Some(20);
        chat(&base, &request, &CancellationToken::new(), |text| {
            println!("{text:?}");
        })
        .await
        .unwrap();
    }
}
