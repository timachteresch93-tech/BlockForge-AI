use serde::Serialize;

/// Fehler, wie ihn die Oberfläche als `HostError` bekommt.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Error {
    pub cancelled: bool,
    pub message: String,
}

pub type Result<T> = std::result::Result<T, Error>;

impl Error {
    pub fn new(message: impl Into<String>) -> Self {
        Self {
            cancelled: false,
            message: message.into(),
        }
    }

    pub fn cancelled() -> Self {
        Self {
            cancelled: true,
            message: "Abgebrochen".into(),
        }
    }
}

impl From<std::io::Error> for Error {
    fn from(error: std::io::Error) -> Self {
        use std::io::ErrorKind;
        if is_locked(&error) {
            return Self::new(
                "Eine Datei ist gerade in Benutzung oder gesperrt. Schließe andere Programme, die sie benutzen, und versuche es erneut.",
            );
        }
        match error.kind() {
            ErrorKind::StorageFull => Self::new("Auf deinem Laufwerk ist kein Platz mehr frei."),
            _ => Self::new(format!("Dateifehler: {error}")),
        }
    }
}

/// Zugriff verweigert oder Datei von einem anderen Programm (oft Virenschutz) geöffnet.
pub fn is_locked(error: &std::io::Error) -> bool {
    error.kind() == std::io::ErrorKind::PermissionDenied
        || matches!(error.raw_os_error(), Some(32 | 33))
}
