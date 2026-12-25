//! Tastatur und Maus, wie von einem Menschen bedient.
use std::time::Duration;

use serde::Deserialize;
use tokio_util::sync::CancellationToken;
use windows_sys::Win32::Foundation::POINT;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY,
    KEYEVENTF_KEYUP, KEYEVENTF_SCANCODE, KEYEVENTF_UNICODE, MAPVK_VK_TO_VSC, MOUSE_EVENT_FLAGS,
    MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP,
    MOUSEEVENTF_MOVE, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_WHEEL, MOUSEINPUT,
    MapVirtualKeyW, SendInput,
};
use windows_sys::Win32::UI::Shell::{
    QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN, SHQueryUserNotificationState,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GA_ROOT, GetAncestor, GetCursorPos, GetForegroundWindow, SetCursorPos, SetForegroundWindow,
    WindowFromPoint,
};

use super::screen::{Shot, Window};
use crate::error::{Error, Result};
use crate::task::cancellable;

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Button {
    #[default]
    Left,
    Right,
    Middle,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "do", rename_all = "lowercase")]
pub enum Action {
    /// Klick auf einen Punkt des letzten Bildes. Ohne Punkt an der jetzigen Stelle.
    Click {
        x: Option<f64>,
        y: Option<f64>,
        #[serde(default)]
        button: Button,
        /// So lange gedrückt halten
        ms: Option<u64>,
    },
    Move {
        x: f64,
        y: f64,
    },
    /// Relative Bewegung zum Umsehen im Spiel
    Look {
        dx: i32,
        dy: i32,
    },
    Scroll {
        amount: i32,
    },
    /// Taste oder Kombination, zum Beispiel `e` oder `ctrl+s`
    Key {
        key: String,
        ms: Option<u64>,
    },
    Type {
        text: String,
    },
    Wait {
        ms: u64,
    },
}

/// Eine Aktion darf nicht ewig halten.
const MAX_MS: u64 = 15_000;
const PAUSE: Duration = Duration::from_millis(60);

pub async fn perform(
    actions: &[Action],
    window: Option<Window>,
    shot: Option<Shot>,
    cancel: &CancellationToken,
) -> Result<()> {
    if let Some(window) = window {
        focus(window).await?;
    }
    for action in actions {
        // Hat der Nutzer inzwischen ein anderes Fenster geöffnet, darf dort nichts landen.
        if let Some(window) = window
            && !has_focus(window)
        {
            return Err(Error::new(
                "Minecraft ist nicht mehr im Vordergrund, die restlichen Eingaben wurden nicht ausgeführt.",
            ));
        }
        run(action, window, shot, cancel).await?;
        sleep(PAUSE, cancel).await?;
    }
    Ok(())
}

async fn sleep(time: Duration, cancel: &CancellationToken) -> Result<()> {
    cancellable(cancel, async {
        tokio::time::sleep(time).await;
        Ok(())
    })
    .await
}

fn has_focus(window: Window) -> bool {
    // SAFETY: Reine Abfrage.
    unsafe { GetForegroundWindow() == window.handle() }
}

/// Läuft im Vordergrund ein anderes Vollbildprogramm, zum Beispiel ein Spiel?
fn is_user_in_fullscreen() -> bool {
    let mut state = 0;
    // SAFETY: Schreibt nur in `state`.
    let known = unsafe { SHQueryUserNotificationState(&raw mut state) } == 0;
    known
        && matches!(
            state,
            QUNS_BUSY | QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE
        )
}

/// Ein Klick trifft das Fenster unter dem Mauszeiger, auch wenn ein anderes den Fokus hat.
fn is_under_cursor(window: Window) -> bool {
    let mut point = POINT { x: 0, y: 0 };
    // SAFETY: Schreibt nur in `point`, der Rest sind Abfragen.
    unsafe {
        GetCursorPos(&raw mut point) != 0
            && GetAncestor(WindowFromPoint(point), GA_ROOT) == window.handle()
    }
}

async fn focus(window: Window) -> Result<()> {
    if !has_focus(window) && is_user_in_fullscreen() {
        return Err(Error::new(
            "Der Nutzer benutzt gerade ein anderes Programm im Vollbild. Bediene Minecraft jetzt nicht, sondern bitte ihn, das Programm zu schließen oder zu minimieren.",
        ));
    }
    for _ in 0..5 {
        if has_focus(window) {
            return Ok(());
        }
        // Windows erlaubt den Wechsel nur nach einer Eingabe. F24 hat keine Wirkung.
        let _ = press(0x87, true).and_then(|()| press(0x87, false));
        // SAFETY: Ein ungültiges Fenster führt nur zu einem Fehlerwert.
        unsafe { SetForegroundWindow(window.handle()) };
        tokio::time::sleep(Duration::from_millis(200)).await;
    }
    Err(Error::new(
        "Minecraft ließ sich nicht in den Vordergrund holen. Bitte den Nutzer, das Fenster anzuklicken.",
    ))
}

async fn run(
    action: &Action,
    window: Option<Window>,
    shot: Option<Shot>,
    cancel: &CancellationToken,
) -> Result<()> {
    let hold = |ms: Option<u64>| Duration::from_millis(ms.unwrap_or(50).min(MAX_MS));
    match action {
        Action::Click { x, y, button, ms } => {
            if let (Some(x), Some(y)) = (x, y) {
                point_at(*x, *y, shot)?;
                sleep(PAUSE, cancel).await?;
            }
            if window.is_some_and(|window| !is_under_cursor(window)) {
                return Err(Error::new(
                    "An dieser Stelle liegt ein anderes Fenster über Minecraft, es wurde nicht geklickt.",
                ));
            }
            let (down, up) = match button {
                Button::Left => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
                Button::Right => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
                Button::Middle => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
            };
            mouse(down, 0, 0, 0)?;
            let held = sleep(hold(*ms), cancel).await;
            mouse(up, 0, 0, 0)?;
            held
        }
        Action::Move { x, y } => point_at(*x, *y, shot),
        Action::Look { dx, dy } => {
            // In kleinen Schritten, große Sprünge verwirft das Spiel.
            let steps = (dx.abs().max(dy.abs()) / 40).clamp(1, 200);
            let part = |total: i32, step: i32| total * (step + 1) / steps - total * step / steps;
            for step in 0..steps {
                mouse(MOUSEEVENTF_MOVE, part(*dx, step), part(*dy, step), 0)?;
                sleep(Duration::from_millis(8), cancel).await?;
            }
            Ok(())
        }
        Action::Scroll { amount } => mouse(
            MOUSEEVENTF_WHEEL,
            0,
            0,
            (amount.clamp(&-50, &50) * 120).cast_unsigned(),
        ),
        Action::Key { key, ms } => {
            let keys = parse_keys(key)?;
            for code in &keys {
                press(*code, true)?;
            }
            let held = sleep(hold(*ms), cancel).await;
            for code in keys.iter().rev() {
                press(*code, false)?;
            }
            held
        }
        Action::Type { text } => {
            for unit in text.encode_utf16() {
                unicode(unit)?;
                sleep(Duration::from_millis(12), cancel).await?;
            }
            Ok(())
        }
        Action::Wait { ms } => sleep(Duration::from_millis((*ms).min(MAX_MS)), cancel).await,
    }
}

fn point_at(x: f64, y: f64, shot: Option<Shot>) -> Result<()> {
    let shot = shot.ok_or_else(|| Error::new("Mach zuerst ein Bildschirmfoto."))?;
    let (x, y) = shot.to_screen(x, y);
    // SAFETY: Reiner Aufruf ohne Zeiger.
    if unsafe { SetCursorPos(x, y) } == 0 {
        return Err(blocked());
    }
    Ok(())
}

fn blocked() -> Error {
    Error::new("Windows hat die Eingabe blockiert.")
}

fn send(input: INPUT) -> Result<()> {
    // SAFETY: Genau eine gültige Struktur mit passender Größe.
    if unsafe { SendInput(1, &raw const input, size_of::<INPUT>() as i32) } == 1 {
        Ok(())
    } else {
        Err(blocked())
    }
}

fn mouse(flags: MOUSE_EVENT_FLAGS, dx: i32, dy: i32, data: u32) -> Result<()> {
    send(INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dx,
                dy,
                mouseData: data,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    })
}

fn keyboard(scan: u16, flags: u32) -> Result<()> {
    send(INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: 0,
                wScan: scan,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    })
}

fn unicode(unit: u16) -> Result<()> {
    keyboard(unit, KEYEVENTF_UNICODE)?;
    keyboard(unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP)
}

/// Als Scancode, weil Spiele nur darauf achten.
fn press(code: u16, down: bool) -> Result<()> {
    // SAFETY: Reine Umrechnung.
    let scan = unsafe { MapVirtualKeyW(u32::from(code), MAPVK_VK_TO_VSC) } as u16;
    let mut flags = KEYEVENTF_SCANCODE;
    // Pfeile, Bild auf/ab, Pos1, Ende, Einfg, Entf und Windows-Taste
    if matches!(code, 0x21..=0x28 | 0x2D | 0x2E | 0x5B) {
        flags |= KEYEVENTF_EXTENDEDKEY;
    }
    if !down {
        flags |= KEYEVENTF_KEYUP;
    }
    keyboard(scan, flags)
}

fn parse_keys(text: &str) -> Result<Vec<u16>> {
    text.split('+')
        .map(|part| {
            key_code(part.trim()).ok_or_else(|| Error::new(format!("Unbekannte Taste: {part}")))
        })
        .collect()
}

fn key_code(name: &str) -> Option<u16> {
    let name = name.to_lowercase();
    if let [letter @ (b'a'..=b'z' | b'0'..=b'9')] = name.as_bytes() {
        return Some(u16::from(letter.to_ascii_uppercase()));
    }
    if let Some(number) = name.strip_prefix('f').and_then(|n| n.parse::<u16>().ok()) {
        return (1..=12).contains(&number).then(|| 0x6F + number);
    }
    Some(match name.as_str() {
        "enter" | "return" => 0x0D,
        "escape" | "esc" => 0x1B,
        "space" => 0x20,
        "tab" => 0x09,
        "backspace" => 0x08,
        "shift" => 0x10,
        "ctrl" | "control" => 0x11,
        "alt" => 0x12,
        "win" => 0x5B,
        "pageup" => 0x21,
        "pagedown" => 0x22,
        "end" => 0x23,
        "home" => 0x24,
        "left" => 0x25,
        "up" => 0x26,
        "right" => 0x27,
        "down" => 0x28,
        "insert" => 0x2D,
        "delete" => 0x2E,
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_keys_and_combinations() {
        assert_eq!(parse_keys("e"), Ok(vec![0x45]));
        assert_eq!(parse_keys("Ctrl+Shift+F3"), Ok(vec![0x11, 0x10, 0x72]));
        assert!(parse_keys("quatsch").is_err());
        assert!(parse_keys("f13").is_err());
    }

    #[test]
    fn reads_actions() {
        let actions: Vec<Action> = serde_json::from_str(
            r#"[{"do":"click","x":1,"y":2,"button":"right"},{"do":"key","key":"w","ms":500},{"do":"look","dx":-90,"dy":0}]"#,
        )
        .unwrap();
        assert_eq!(actions.len(), 3);
        assert!(serde_json::from_str::<Action>(r#"{"do":"explode"}"#).is_err());
    }
}
