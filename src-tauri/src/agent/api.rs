//! Claude API für das AI SDK. Der Schlüssel kommt erst hier dazu und bleibt der Oberfläche verborgen.
use std::sync::LazyLock;
use std::time::Duration;

use reqwest::{Client, RequestBuilder, Response};
use serde::Serialize;
use tokio_util::sync::CancellationToken;

use crate::download::prepare_tls;
use crate::error::{Error, Result};
use crate::secrets;
use crate::task::cancellable;

static CLIENT: LazyLock<Option<Client>> = LazyLock::new(|| {
    prepare_tls();
    Client::builder()
        // Eine Weiterleitung könnte den Schlüssel an eine andere Adresse tragen.
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(20))
        .read_timeout(Duration::from_secs(300))
        .build()
        .ok()
});

/// Teile der Antwort in Reihenfolge.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Part {
    Head {
        status: u16,
        content_type: String,
        retry_after: Option<String>,
    },
    Data {
        text: String,
    },
    End,
}

fn base_url() -> String {
    // Nur Entwickler-Builds dürfen gegen einen Testserver laufen.
    let test = cfg!(debug_assertions)
        .then(|| std::env::var("BLOCKFORGE_CLAUDE_URL").ok())
        .flatten();
    test.unwrap_or_else(|| "https://api.anthropic.com".into())
}

async fn send(request: RequestBuilder, key: &str) -> Result<Response> {
    let mut key = reqwest::header::HeaderValue::from_str(key)
        .map_err(|_| Error::new("Der API-Schlüssel enthält ungültige Zeichen."))?;
    key.set_sensitive(true);
    request.header("x-api-key", key).send().await.map_err(|_| {
        Error::new("Keine Verbindung zu Claude. Prüfe dein Internet und versuche es erneut.")
    })
}

fn client() -> Result<&'static Client> {
    CLIENT
        .as_ref()
        .ok_or_else(|| Error::new("Die Verbindung zu Claude konnte nicht vorbereitet werden."))
}

pub fn has_key() -> bool {
    secrets::load(secrets::ANTHROPIC).is_some()
}

/// Prüft den Schlüssel ohne Kosten über die Modell-Liste und speichert ihn danach.
pub async fn save_key(key: &str) -> Result<()> {
    let key = key.trim();
    if key.is_empty() || key.len() > 500 {
        return Err(Error::new("Das ist kein gültiger API-Schlüssel."));
    }
    check_key(&base_url(), key).await?;
    secrets::save(secrets::ANTHROPIC, key)
}

async fn check_key(base: &str, key: &str) -> Result<()> {
    let request = client()?
        .get(format!("{base}/v1/models?limit=1"))
        .header("anthropic-version", "2023-06-01")
        .timeout(Duration::from_secs(30));
    match send(request, key).await?.status().as_u16() {
        200 => Ok(()),
        401 => Err(Error::new(
            "Anthropic nimmt diesen Schlüssel nicht an. Kopiere ihn noch einmal vollständig.",
        )),
        403 => Err(Error::new(
            "Dieser Schlüssel darf die Claude API nicht benutzen.",
        )),
        status => Err(Error::new(format!(
            "Der Schlüssel konnte nicht geprüft werden (Fehler {status}). Versuche es später noch einmal."
        ))),
    }
}

/// Schickt eine Anfrage an die Messages-Schnittstelle und reicht die Antwort weiter.
pub async fn messages(
    body: String,
    beta: Option<String>,
    cancel: &CancellationToken,
    on_part: impl Fn(Part),
) -> Result<()> {
    let key = secrets::load(secrets::ANTHROPIC)
        .ok_or_else(|| Error::new("Es ist kein API-Schlüssel gespeichert."))?;
    stream(&base_url(), &key, body, beta, cancel, on_part).await
}

async fn stream(
    base: &str,
    key: &str,
    body: String,
    beta: Option<String>,
    cancel: &CancellationToken,
    on_part: impl Fn(Part),
) -> Result<()> {
    cancellable(cancel, async {
        let mut request = client()?
            .post(format!("{base}/v1/messages"))
            .header("anthropic-version", "2023-06-01")
            .header("content-type", "application/json")
            .body(body);
        if let Some(beta) = beta {
            request = request.header("anthropic-beta", beta);
        }
        let mut response = send(request, key).await?;
        let header = |name: &str| {
            let value = response.headers().get(name)?;
            Some(value.to_str().ok()?.to_string())
        };
        on_part(Part::Head {
            status: response.status().as_u16(),
            content_type: header("content-type").unwrap_or_default(),
            retry_after: header("retry-after"),
        });
        let mut buffer = Vec::new();
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|_| Error::new("Die Verbindung zu Claude wurde unterbrochen."))?
        {
            buffer.extend_from_slice(&chunk);
            // Nur ganze Zeilen, sonst könnte ein Umlaut mitten im Paket zerreißen.
            if let Some(end) = buffer.iter().rposition(|b| *b == b'\n') {
                let rest = buffer.split_off(end + 1);
                let lines = std::mem::replace(&mut buffer, rest);
                on_part(Part::Data {
                    text: String::from_utf8_lossy(&lines).into_owned(),
                });
            }
        }
        if !buffer.is_empty() {
            on_part(Part::Data {
                text: String::from_utf8_lossy(&buffer).into_owned(),
            });
        }
        on_part(Part::End);
        Ok(())
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::task::lock;
    use crate::testing::{Reply, serve};
    use std::sync::Mutex;

    #[tokio::test]
    async fn adds_the_key_and_streams_the_answer() {
        let server = serve(vec![Reply::raw(
            "HTTP/1.1 429 Too Many Requests\r\nContent-Type: application/json\r\nRetry-After: 7\r\nContent-Length: 9\r\n\r\n{\"ü\":1}\n",
        )])
        .await;
        let parts = Mutex::new(Vec::new());
        stream(
            &server.url,
            "geheim",
            "{}".into(),
            Some("x-1".into()),
            &CancellationToken::new(),
            |part| lock(&parts).push(part),
        )
        .await
        .unwrap();
        let sent = lock(&server.requests)[0].to_lowercase();
        assert!(sent.contains("x-api-key: geheim") && sent.contains("anthropic-beta: x-1"));
        assert_eq!(
            *lock(&parts),
            [
                Part::Head {
                    status: 429,
                    content_type: "application/json".into(),
                    retry_after: Some("7".into())
                },
                Part::Data {
                    text: "{\"ü\":1}\n".into()
                },
                Part::End
            ]
        );
    }

    #[tokio::test]
    async fn explains_a_wrong_key() {
        let server = serve(vec![Reply::raw(
            "HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n",
        )])
        .await;
        let error = check_key(&server.url, "falsch").await.unwrap_err();
        assert!(error.message.contains("nimmt diesen Schlüssel nicht an"));
        assert!(!error.message.contains("falsch"));
    }
}
