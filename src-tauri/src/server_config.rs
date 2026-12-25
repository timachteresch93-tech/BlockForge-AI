//! Einstellungsdateien und Protokollzeilen des Testservers.
use std::sync::LazyLock;

use regex::Regex;

use crate::events::LogKind;

/// Übernimmt vorhandene Einstellungen, erzwingt aber Port, Bindung an 127.0.0.1 und Anmeldung.
pub fn server_properties(old: Option<&str>, port: u16, online: bool, flat: bool) -> String {
    let port = port.to_string();
    let mut set = vec![
        ("server-port", port.as_str()),
        ("server-ip", "127.0.0.1"),
        ("online-mode", if online { "true" } else { "false" }),
        ("enable-rcon", "false"),
        ("enable-query", "false"),
    ];
    if old.is_none() {
        set.extend([
            ("motd", "BlockForge Testserver"),
            ("max-players", "5"),
            ("gamemode", "creative"),
            ("difficulty", "peaceful"),
            ("spawn-protection", "0"),
            ("view-distance", "8"),
            ("simulation-distance", "6"),
            ("allow-flight", "true"),
        ]);
        if flat {
            set.push(("level-type", "minecraft\\:flat"));
        }
    }
    let kept = old.unwrap_or_default().lines().filter(|line| {
        let key = line.split('=').next().unwrap_or_default().trim();
        !set.iter().any(|(name, _)| *name == key)
    });
    let mut lines: Vec<String> = kept.map(str::to_string).collect();
    lines.extend(set.iter().map(|(key, value)| format!("{key}={value}")));
    lines.join("\n") + "\n"
}

const NEW_VELOCITY: &str = "config-version = \"2.7\"\n\n[servers]\ntry = []\n\n[forced-hosts]\n";

/// Setzt Bindung und Anmeldung im obersten Abschnitt der velocity.toml.
pub fn velocity_toml(old: Option<&str>, port: u16, online: bool) -> String {
    let mut lines: Vec<String> = old
        .unwrap_or(NEW_VELOCITY)
        .lines()
        .map(str::to_string)
        .collect();
    for (key, value) in [
        ("online-mode", online.to_string()),
        ("bind", format!("\"127.0.0.1:{port}\"")),
    ] {
        let top = lines
            .iter()
            .position(|line| line.trim_start().starts_with('['))
            .unwrap_or(lines.len());
        let entry = format!("{key} = {value}");
        let found = lines[..top]
            .iter()
            .position(|line| line.split('=').next().unwrap_or_default().trim() == key);
        match found {
            Some(index) => lines[index] = entry,
            None => lines.insert(0, entry),
        }
    }
    lines.join("\n") + "\n"
}

/// Schaltet den Statistik-Dienst bStats der Server-Software aus. Liefert Dateiname und Inhalt.
pub fn bstats(velocity: bool, id: &str) -> (&'static str, String) {
    if velocity {
        (
            "config.txt",
            format!(
                "enabled=false\nserver-uuid={id}\nlog-errors=false\nlog-sent-data=false\nlog-response-status-text=false\n"
            ),
        )
    } else {
        (
            "config.yml",
            format!(
                "enabled: false\nserverUuid: {id}\nlogFailedRequests: false\nlogSentData: false\nlogResponseStatusText: false\n"
            ),
        )
    }
}

// Die Muster sind fest und durch Tests abgedeckt; ein Fehler darin schaltet nur die Erkennung ab.
static ANSI: LazyLock<Option<Regex>> =
    LazyLock::new(|| Regex::new("\x1B\\[[0-9;?]*[A-Za-z]|[\x00-\x08\x0B-\x1F\x7F]").ok());
static ERROR: LazyLock<Option<Regex>> =
    LazyLock::new(|| Regex::new(r"\b(ERROR|FATAL|SEVERE)\b|^\s+at |^Caused by|Exception").ok());
static WARN: LazyLock<Option<Regex>> = LazyLock::new(|| Regex::new(r"\bWARN(ING)?\b").ok());
static READY: LazyLock<Option<Regex>> = LazyLock::new(|| Regex::new(r"\bDone \(").ok());

fn matches(pattern: &LazyLock<Option<Regex>>, line: &str) -> bool {
    pattern.as_ref().is_some_and(|regex| regex.is_match(line))
}

pub fn clean_line(line: &str) -> String {
    match ANSI.as_ref() {
        Some(regex) => regex.replace_all(line, "").trim_end().to_string(),
        None => line.trim_end().to_string(),
    }
}

pub fn classify(line: &str) -> LogKind {
    if matches(&ERROR, line) {
        LogKind::Err
    } else if matches(&WARN, line) {
        LogKind::Warn
    } else {
        LogKind::Plain
    }
}

pub fn is_ready(line: &str) -> bool {
    matches(&READY, line)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_new_server_properties() {
        let text = server_properties(None, 25570, false, true);
        for line in [
            "server-port=25570",
            "server-ip=127.0.0.1",
            "online-mode=false",
            "level-type=minecraft\\:flat",
            "gamemode=creative",
        ] {
            assert!(text.lines().any(|l| l == line), "{line}");
        }
        assert!(!server_properties(None, 1, true, false).contains("level-type"));
    }

    #[test]
    fn keeps_own_settings_but_forces_the_binding() {
        let old = "#Kommentar\r\nserver-ip=0.0.0.0\r\ngamemode=survival\r\n server-port = 1\r\nenable-rcon=true\r\n";
        let text = server_properties(Some(old), 25565, true, true);
        assert_eq!(
            text,
            "#Kommentar\ngamemode=survival\nserver-port=25565\nserver-ip=127.0.0.1\nonline-mode=true\nenable-rcon=false\nenable-query=false\n"
        );
    }

    #[test]
    fn writes_velocity_toml() {
        let text = velocity_toml(None, 25577, true);
        assert!(text.starts_with("bind = \"127.0.0.1:25577\"\nonline-mode = true\nconfig-version"));

        let old = "bind = \"0.0.0.0:25565\"\r\nonline-mode=true\r\n[servers]\r\nbind = \"x\"\r\n";
        assert_eq!(
            velocity_toml(Some(old), 7, false),
            "bind = \"127.0.0.1:7\"\nonline-mode = false\n[servers]\nbind = \"x\"\n"
        );
        // Fehlt der Eintrag, darf Velocity nicht auf 0.0.0.0 zurückfallen.
        let text = velocity_toml(Some("[servers]\n"), 7, false);
        assert!(text.starts_with("bind = \"127.0.0.1:7\"\n"));
    }

    #[test]
    fn classifies_lines() {
        for (line, kind) in [
            ("[12:00:00 ERROR]: Could not load", LogKind::Err),
            ("java.lang.NullPointerException: x", LogKind::Err),
            ("\tat de.test.Main.run(Main.java:3)", LogKind::Err),
            ("Caused by: x", LogKind::Err),
            ("[12:00:00 WARN]: x", LogKind::Warn),
            ("WARNING: x", LogKind::Warn),
            ("[12:00:00 INFO]: look at this", LogKind::Plain),
            ("TERRORBLADE WARNUNG", LogKind::Plain),
        ] {
            assert_eq!(classify(line), kind, "{line}");
        }
        assert!(is_ready(
            "[12:00:00 INFO]: Done (3.2s)! For help, type \"help\""
        ));
        assert!(!is_ready("Donezo ("));
        assert_eq!(clean_line("\x1b[32mgrün\x1b[0m\u{7}\r"), "grün");
        assert_eq!(clean_line("\tat Main"), "\tat Main");
    }
}
