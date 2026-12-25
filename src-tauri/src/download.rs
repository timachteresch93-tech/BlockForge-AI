//! HTTP-Zugriffe: kleine Texte und große Downloads mit Fortsetzen und Prüfsumme.
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use std::time::Duration;

use md5::Md5;
use reqwest::{Client, StatusCode, Url, header};
use sha1::Sha1;
use sha2::digest::DynDigest;
use sha2::{Sha256, Sha512};
use tokio::io::{AsyncWriteExt, BufWriter};
use tokio_util::sync::CancellationToken;

use crate::error::{Error, Result};
use crate::events::Report;
use crate::paths::{remove_file, retry};
use crate::pc;
use crate::task::{blocking, cancellable, check};

/// Muss vor dem ersten `reqwest::Client` laufen.
// ring ist auch die Wahl des Updaters, die Alternative aws-lc-rs braucht einen C-Compiler.
#[allow(deprecated)]
pub fn prepare_tls() {
    // Schlägt nur fehl, wenn der Updater den Anbieter schon gesetzt hat.
    let _ = rustls::crypto::ring::default_provider().install_default();
}

static CLIENT: LazyLock<Option<Client>> = LazyLock::new(|| {
    prepare_tls();
    Client::builder()
        .user_agent("minecraft-dev-tool/1.0")
        .connect_timeout(Duration::from_secs(30))
        .build()
        .ok()
});

fn client() -> Result<&'static Client> {
    CLIENT
        .as_ref()
        .ok_or_else(|| Error::new("Die Internetverbindung konnte nicht vorbereitet werden."))
}

fn host(url: &str) -> String {
    Url::parse(url)
        .ok()
        .and_then(|url| url.host_str().map(str::to_string))
        .unwrap_or_else(|| url.to_string())
}

fn offline(url: &str) -> Error {
    Error::new(format!(
        "Keine Verbindung zu {}. Prüfe deine Internetverbindung und versuche es erneut.",
        host(url)
    ))
}

fn bad_status(url: &str, status: StatusCode) -> Error {
    Error::new(format!(
        "Der Download-Server antwortet mit Fehler {}: {}",
        status.as_u16(),
        host(url)
    ))
}

pub async fn text(url: &str, cancel: &CancellationToken) -> Result<String> {
    cancellable(cancel, async {
        let response = client()?
            .get(url)
            .timeout(Duration::from_secs(30))
            .send()
            .await
            .map_err(|_| offline(url))?;
        if !response.status().is_success() {
            return Err(bad_status(url, response.status()));
        }
        response.text().await.map_err(|_| offline(url))
    })
    .await
}

pub struct Download<'a> {
    pub name: &'a str,
    pub url: &'a str,
    /// MD5, SHA-1, SHA-256 oder SHA-512, erkannt an der Länge
    pub hash: Option<&'a str>,
    pub target: &'a Path,
}

struct Limits {
    stall: Duration,
    pause: Duration,
}

const LIMITS: Limits = Limits {
    stall: Duration::from_secs(60),
    pause: Duration::from_secs(2),
};
const ATTEMPTS: u32 = 5;

enum Failure {
    Fatal(Error),
    Retry(Error),
}

impl From<std::io::Error> for Failure {
    fn from(error: std::io::Error) -> Self {
        Self::Retry(error.into())
    }
}

impl Download<'_> {
    /// Lädt nach `target.part` und setzt einen abgebrochenen Download fort.
    pub async fn run(&self, report: Report<'_>, cancel: &CancellationToken) -> Result<()> {
        self.run_with(report, cancel, &LIMITS).await
    }

    async fn run_with(
        &self,
        report: Report<'_>,
        cancel: &CancellationToken,
        limits: &Limits,
    ) -> Result<()> {
        if let Some(parent) = self.target.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        let mut part = self.target.as_os_str().to_owned();
        part.push(".part");
        let part = PathBuf::from(part);
        self.fetch_with_retries(&part, report, cancel, limits)
            .await?;
        if let Some(expected) = self.hash {
            report(&format!("{} wird geprüft", self.name), -1);
            let (file, length, stop) = (part.clone(), expected.len(), cancel.clone());
            let actual = blocking(move || hash_file(&file, length, &stop)).await?;
            if !actual.eq_ignore_ascii_case(expected) {
                let file = part.clone();
                blocking(move || remove_file(&file)).await?;
                return Err(Error::new(format!(
                    "{}: Die Prüfsumme stimmt nicht. Der Download wurde verworfen. Bitte versuche es erneut.",
                    self.name
                )));
            }
        }
        let target = self.target.to_path_buf();
        blocking(move || Ok(retry(|| std::fs::rename(&part, &target))?)).await
    }

    async fn fetch_with_retries(
        &self,
        part: &Path,
        report: Report<'_>,
        cancel: &CancellationToken,
        limits: &Limits,
    ) -> Result<()> {
        for attempt in 1.. {
            let error = tokio::select! {
                biased;
                () = cancel.cancelled() => return Err(Error::cancelled()),
                result = self.fetch(part, report, limits) => match result {
                    Ok(()) => return Ok(()),
                    Err(Failure::Fatal(error)) => return Err(error),
                    Err(Failure::Retry(error)) => error,
                },
            };
            if attempt == ATTEMPTS || pc::free_space(part) < 100 << 20 {
                return Err(error);
            }
            let text = format!("{}: Verbindung unterbrochen, neuer Versuch", self.name);
            report(&text, -1);
            cancellable(cancel, async {
                tokio::time::sleep(limits.pause * attempt).await;
                Ok(())
            })
            .await?;
        }
        Ok(())
    }

    async fn fetch(
        &self,
        part: &Path,
        report: Report<'_>,
        limits: &Limits,
    ) -> std::result::Result<(), Failure> {
        // Ohne Prüfsumme wäre ein falsch fortgesetzter Download nicht erkennbar.
        let mut have = match (self.hash, tokio::fs::metadata(part).await) {
            (Some(_), Ok(meta)) => meta.len(),
            _ => 0,
        };
        let lost = || Failure::Retry(offline(self.url));
        let mut request = client().map_err(Failure::Fatal)?.get(self.url);
        if have > 0 {
            request = request.header(header::RANGE, format!("bytes={have}-"));
        }
        let mut response = tokio::time::timeout(limits.stall, request.send())
            .await
            .map_err(|_| lost())?
            .map_err(|_| lost())?;
        let status = response.status();
        match status {
            // Schon vollständig, die Prüfsumme entscheidet.
            StatusCode::RANGE_NOT_SATISFIABLE if have > 0 => return Ok(()),
            StatusCode::NOT_FOUND => {
                return Err(Failure::Fatal(Error::new(format!(
                    "{} gibt es beim Anbieter nicht (mehr).",
                    self.name
                ))));
            }
            StatusCode::REQUEST_TIMEOUT | StatusCode::TOO_MANY_REQUESTS => {
                return Err(Failure::Retry(bad_status(self.url, status)));
            }
            _ if status.is_server_error() => {
                return Err(Failure::Retry(bad_status(self.url, status)));
            }
            _ if !status.is_success() => {
                return Err(Failure::Fatal(bad_status(self.url, status)));
            }
            _ => {}
        }
        let resumed = status == StatusCode::PARTIAL_CONTENT
            && response
                .headers()
                .get(header::CONTENT_RANGE)
                .and_then(|value| value.to_str().ok())
                .is_some_and(|value| value.starts_with(&format!("bytes {have}-")));
        if !resumed {
            if status == StatusCode::PARTIAL_CONTENT {
                tokio::fs::remove_file(part).await?;
                return Err(lost());
            }
            have = 0;
        }
        let total = response.content_length().map(|length| have + length);
        let file = tokio::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .append(resumed)
            .truncate(!resumed)
            .open(part)
            .await?;
        let mut output = BufWriter::with_capacity(1 << 20, file);
        let result = self
            .copy(&mut response, &mut output, have, total, report, limits)
            .await;
        // Auch bei einer Unterbrechung sichern, damit der nächste Versuch weitermachen kann.
        output.flush().await?;
        result
    }

    async fn copy(
        &self,
        response: &mut reqwest::Response,
        output: &mut BufWriter<tokio::fs::File>,
        mut got: u64,
        total: Option<u64>,
        report: Report<'_>,
        limits: &Limits,
    ) -> std::result::Result<(), Failure> {
        let mut last = (-2, 0);
        loop {
            let chunk = match tokio::time::timeout(limits.stall, response.chunk()).await {
                Ok(Ok(chunk)) => chunk,
                _ => return Err(Failure::Retry(offline(self.url))),
            };
            let Some(chunk) = chunk else { break };
            output.write_all(&chunk).await?;
            got += chunk.len() as u64;
            // Ohne bekannte Größe jedes neue MB melden, sonst jedes neue Prozent.
            let step = match total.filter(|total| *total > 0) {
                Some(total) => ((got * 100 / total).min(100) as i32, 0),
                None => (-1, got >> 20),
            };
            if step != last {
                last = step;
                let of = total.map_or(String::new(), |total| format!(" von {}", size(total)));
                report(&format!("{}: {}{of}", self.name, size(got)), step.0);
            }
        }
        if total.is_some_and(|total| got < total) {
            return Err(Failure::Retry(offline(self.url)));
        }
        Ok(())
    }
}

fn size(bytes: u64) -> String {
    if bytes >= pc::GB {
        format!("{:.1} GB", bytes as f64 / pc::GB as f64).replace('.', ",")
    } else {
        format!("{} MB", bytes >> 20)
    }
}

fn hash_file(file: &Path, length: usize, cancel: &CancellationToken) -> Result<String> {
    let mut hasher: Box<dyn DynDigest> = match length {
        32 => Box::new(Md5::default()),
        40 => Box::new(Sha1::default()),
        64 => Box::new(Sha256::default()),
        128 => Box::new(Sha512::default()),
        _ => return Err(Error::new("Unbekannte Art von Prüfsumme")),
    };
    let mut input = std::fs::File::open(file)?;
    let mut buffer = vec![0; 1 << 20];
    loop {
        check(cancel)?;
        let count = input.read(&mut buffer)?;
        if count == 0 {
            break;
        }
        hasher.update(&buffer[..count]);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::task::lock;
    use crate::testing::{Reply, serve};
    use std::sync::Mutex;

    const FAST: Limits = Limits {
        stall: Duration::from_millis(300),
        pause: Duration::from_millis(5),
    };
    const BODY: &str = "Hallo Welt";
    const SHA256: &str = "2d2da19605a34e037dbe82173f98a992a530a5fdd53dad882f570d4ba204ef30";

    async fn load(url: &str, hash: Option<&str>, target: &Path) -> Result<()> {
        let download = Download {
            name: "Test",
            url,
            hash,
            target,
        };
        download
            .run_with(&|_, _| {}, &CancellationToken::new(), &FAST)
            .await
    }

    fn part(dir: &Path) -> PathBuf {
        dir.join("a.bin.part")
    }

    #[tokio::test]
    async fn checks_every_kind_of_hash() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("a");
        std::fs::write(&file, "abc").unwrap();
        let cancel = CancellationToken::new();
        for (length, start) in [
            (32, "900150983cd2"),
            (40, "a9993e364706"),
            (64, "ba7816bf8f01"),
            (128, "ddaf35a19361"),
        ] {
            let hash = hash_file(&file, length, &cancel).unwrap();
            assert_eq!(hash.len(), length);
            assert!(hash.starts_with(start));
        }
        assert!(hash_file(&file, 10, &cancel).is_err());
    }

    #[tokio::test]
    async fn resumes_after_a_broken_connection() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("a.bin");
        let server = serve(vec![
            // verspricht 10 Bytes, liefert nur 5
            Reply::raw("HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\nHallo"),
            Reply::raw("HTTP/1.1 206 Partial Content\r\nContent-Range: bytes 5-9/10\r\nContent-Length: 5\r\n\r\n Welt"),
        ])
        .await;
        load(&server.url, Some(SHA256), &target).await.unwrap();
        assert_eq!(std::fs::read_to_string(&target).unwrap(), BODY);
        assert!(!part(dir.path()).exists());
        let requests = lock(&server.requests);
        assert!(!requests[0].to_lowercase().contains("range:"));
        assert!(requests[1].to_lowercase().contains("range: bytes=5-"));
    }

    #[tokio::test]
    async fn restarts_when_the_server_ignores_the_range() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("a.bin");
        std::fs::write(part(dir.path()), "falscher Anfang").unwrap();
        let server = serve(vec![Reply::ok(BODY)]).await;
        load(&server.url, Some(SHA256), &target).await.unwrap();
        assert_eq!(std::fs::read_to_string(&target).unwrap(), BODY);
    }

    #[tokio::test]
    async fn accepts_an_already_complete_part() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("a.bin");
        std::fs::write(part(dir.path()), BODY).unwrap();
        let server = serve(vec![Reply::raw(
            "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Length: 0\r\n\r\n",
        )])
        .await;
        load(&server.url, Some(SHA256), &target).await.unwrap();
        assert!(target.exists());
    }

    #[tokio::test]
    async fn discards_a_wrong_checksum() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("a.bin");
        let server = serve(vec![Reply::ok("Hallo Wolf")]).await;
        let error = load(&server.url, Some(SHA256), &target).await.unwrap_err();
        assert!(error.message.contains("Prüfsumme"));
        assert!(!target.exists() && !part(dir.path()).exists());
    }

    #[tokio::test]
    async fn retries_stalls_and_server_errors_but_not_missing_files() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("a.bin");
        let server = serve(vec![
            Reply::raw("HTTP/1.1 503 Busy\r\nContent-Length: 0\r\n\r\n"),
            Reply::hang("HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\nHal"),
            Reply::ok(BODY),
        ])
        .await;
        load(&server.url, None, &target).await.unwrap();
        assert_eq!(std::fs::read_to_string(&target).unwrap(), BODY);
        assert_eq!(lock(&server.requests).len(), 3);

        let server = serve(vec![Reply::raw(
            "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n",
        )])
        .await;
        let error = load(&server.url, None, &target).await.unwrap_err();
        assert!(error.message.contains("gibt es beim Anbieter nicht"));
        assert_eq!(lock(&server.requests).len(), 1);
    }

    #[tokio::test]
    async fn cancel_ends_the_connection_and_keeps_the_part() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("a.bin");
        let server = serve(vec![Reply::hang(
            "HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\nHallo",
        )])
        .await;
        let cancel = CancellationToken::new();
        let texts = Mutex::new(Vec::new());
        let report = |text: &str, _: i32| {
            lock(&texts).push(text.to_string());
            cancel.cancel();
        };
        let download = Download {
            name: "Test",
            url: &server.url,
            hash: Some(SHA256),
            target: &target,
        };
        let error = download.run(&report, &cancel).await.unwrap_err();
        assert!(error.cancelled);
        assert!(part(dir.path()).exists() && !target.exists());
        assert_eq!(lock(&texts).len(), 1);
        server.wait_closed().await;
    }

    #[test]
    fn formats_sizes_in_german() {
        assert_eq!(size(5 << 20), "5 MB");
        assert_eq!(size(3 * pc::GB / 2), "1,5 GB");
    }
}
