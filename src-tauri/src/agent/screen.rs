//! Bildschirmfotos vom Spielfenster oder vom ganzen Bildschirm.
use std::ffi::c_void;

use windows_sys::Win32::Foundation::{HWND, LPARAM, POINT, RECT};
use windows_sys::Win32::Graphics::Gdi::{
    BI_RGB, BITMAPINFO, BITMAPINFOHEADER, BitBlt, CAPTUREBLT, ClientToScreen,
    CreateCompatibleBitmap, CreateCompatibleDC, DIB_RGB_COLORS, DeleteDC, DeleteObject, GetDC,
    GetDIBits, HDC, ReleaseDC, SRCCOPY, SelectObject,
};
use windows_sys::Win32::Storage::Xps::PrintWindow;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetClientRect, GetSystemMetrics, GetWindowTextLengthW, GetWindowThreadProcessId,
    IsIconic, IsWindowVisible, SM_CXSCREEN, SM_CYSCREEN, SW_RESTORE, ShowWindow,
};

use crate::error::{Error, Result};

/// Größere Bilder verkleinert die Schnittstelle ohnehin.
const MAX_SIDE: u32 = 1280;
const PW_CLIENTONLY: u32 = 1;
const PW_RENDERFULLCONTENT: u32 = 2;

/// Fensternummer statt Zeiger, damit sie zwischen Threads wandern darf.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Window(isize);

impl Window {
    pub fn handle(self) -> HWND {
        self.0 as HWND
    }
}

/// Aufgenommener Bereich, um Bildpunkte wieder in Bildschirmpunkte umzurechnen.
#[derive(Debug, Clone, Copy)]
pub struct Shot {
    pub window: Option<Window>,
    origin: (i32, i32),
    /// Bildschirmpunkte je Bildpunkt
    scale: f64,
}

impl Shot {
    pub fn to_screen(self, x: f64, y: f64) -> (i32, i32) {
        (
            self.origin.0 + (x * self.scale).round() as i32,
            self.origin.1 + (y * self.scale).round() as i32,
        )
    }
}

/// Erstes sichtbares Fenster mit Titel, dessen Prozess `belongs` annimmt.
pub fn find_window(belongs: &dyn Fn(u32) -> bool) -> Option<Window> {
    struct Search<'a> {
        belongs: &'a dyn Fn(u32) -> bool,
        found: Option<Window>,
    }
    unsafe extern "system" fn visit(window: HWND, data: LPARAM) -> i32 {
        // SAFETY: `data` zeigt auf `search` unten, das während EnumWindows lebt.
        let search = unsafe { &mut *(data as *mut Search<'_>) };
        let mut pid = 0;
        // SAFETY: Windows übergibt ein gültiges Fenster.
        let usable = unsafe {
            GetWindowThreadProcessId(window, &raw mut pid);
            IsWindowVisible(window) != 0 && GetWindowTextLengthW(window) > 0
        };
        if usable && (search.belongs)(pid) {
            search.found = Some(Window(window as isize));
            return 0;
        }
        1
    }
    let mut search = Search {
        belongs,
        found: None,
    };
    // SAFETY: `search` lebt länger als der Aufruf.
    unsafe { EnumWindows(Some(visit), (&raw mut search) as LPARAM) };
    search.found
}

/// Nimmt ein Fenster oder den Hauptbildschirm auf und liefert ein PNG.
pub fn capture(window: Option<Window>) -> Result<(Vec<u8>, Shot)> {
    let (origin, width, height) = match window {
        Some(window) => client_area(window)?,
        // SAFETY: Reine Abfragen ohne Zeiger.
        None => unsafe {
            (
                (0, 0),
                GetSystemMetrics(SM_CXSCREEN),
                GetSystemMetrics(SM_CYSCREEN),
            )
        },
    };
    if width <= 0 || height <= 0 {
        return Err(Error::new("Das Fenster ist gerade nicht sichtbar."));
    }
    let pixels = pixels(window, width, height)
        .ok_or_else(|| Error::new("Das Bildschirmfoto hat nicht geklappt."))?;
    let (width, height) = (width as u32, height as u32);
    let step = f64::from(width.max(height)) / f64::from(MAX_SIDE);
    let scale = step.max(1.0);
    let (rgb, small_width, small_height) = shrink(&pixels, width, height, scale);
    let shot = Shot {
        window,
        origin,
        scale,
    };
    Ok((encode(&rgb, small_width, small_height)?, shot))
}

fn client_area(window: Window) -> Result<((i32, i32), i32, i32)> {
    let mut rect = RECT::default();
    let mut origin = POINT::default();
    // SAFETY: Ein ungültiges Fenster führt nur zu einem Fehlerwert.
    let ok = unsafe {
        if IsIconic(window.handle()) != 0 {
            ShowWindow(window.handle(), SW_RESTORE);
            std::thread::sleep(std::time::Duration::from_millis(400));
        }
        GetClientRect(window.handle(), &raw mut rect) != 0
            && ClientToScreen(window.handle(), &raw mut origin) != 0
    };
    if !ok {
        return Err(Error::new("Das Minecraft-Fenster gibt es nicht mehr."));
    }
    Ok(((origin.x, origin.y), rect.right, rect.bottom))
}

/// Bildpunkte als BGRA, Zeile für Zeile von oben.
fn pixels(window: Option<Window>, width: i32, height: i32) -> Option<Vec<u8>> {
    let mut data = vec![0u8; width as usize * height as usize * 4];
    // SAFETY: Alle GDI-Objekte werden hier erzeugt und am Ende freigegeben, `data` passt zur Größe.
    let ok = unsafe {
        let screen = GetDC(std::ptr::null_mut());
        let memory = CreateCompatibleDC(screen);
        let bitmap = CreateCompatibleBitmap(screen, width, height);
        let old = SelectObject(memory, bitmap);
        let drawn = draw(window, memory, screen, width, height);
        SelectObject(memory, old);
        let mut info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                biHeight: -height,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                ..Default::default()
            },
            ..Default::default()
        };
        let lines = GetDIBits(
            memory,
            bitmap,
            0,
            height as u32,
            data.as_mut_ptr().cast::<c_void>(),
            &raw mut info,
            DIB_RGB_COLORS,
        );
        DeleteObject(bitmap);
        DeleteDC(memory);
        ReleaseDC(std::ptr::null_mut(), screen);
        drawn && lines == height
    };
    ok.then_some(data)
}

/// SAFETY: Die Gerätekontexte müssen gültig sein.
unsafe fn draw(window: Option<Window>, memory: HDC, screen: HDC, width: i32, height: i32) -> bool {
    // SAFETY: Vom Aufrufer zugesichert.
    unsafe {
        match window {
            // Funktioniert auch, wenn andere Fenster davor liegen.
            Some(window) => {
                PrintWindow(
                    window.handle(),
                    memory,
                    PW_CLIENTONLY | PW_RENDERFULLCONTENT,
                ) != 0
            }
            None => {
                BitBlt(
                    memory,
                    0,
                    0,
                    width,
                    height,
                    screen,
                    0,
                    0,
                    SRCCOPY | CAPTUREBLT,
                ) != 0
            }
        }
    }
}

/// Verkleinert durch Mitteln und wandelt BGRA in RGB um.
fn shrink(bgra: &[u8], width: u32, height: u32, scale: f64) -> (Vec<u8>, u32, u32) {
    let small = |side: u32| ((f64::from(side) / scale) as u32).max(1);
    let (new_width, new_height) = (small(width), small(height));
    let mut rgb = Vec::with_capacity((new_width * new_height * 3) as usize);
    let range = |index: u32, limit: u32| {
        let from = (f64::from(index) * scale) as u32;
        let to = (f64::from(index + 1) * scale) as u32;
        from..to.clamp(from + 1, limit.max(from + 1))
    };
    for y in 0..new_height {
        for x in 0..new_width {
            let mut sum = [0u32; 3];
            let mut count = 0;
            for row in range(y, height) {
                for column in range(x, width) {
                    let at = ((row * width + column) * 4) as usize;
                    for (total, value) in sum.iter_mut().zip(bgra[at..at + 3].iter().rev()) {
                        *total += u32::from(*value);
                    }
                    count += 1;
                }
            }
            rgb.extend(sum.map(|total| (total / count) as u8));
        }
    }
    (rgb, new_width, new_height)
}

fn encode(rgb: &[u8], width: u32, height: u32) -> Result<Vec<u8>> {
    let failed = |_| Error::new("Das Bildschirmfoto konnte nicht gespeichert werden.");
    let mut file = Vec::new();
    let mut encoder = png::Encoder::new(&mut file, width, height);
    encoder.set_color(png::ColorType::Rgb);
    let mut writer = encoder.write_header().map_err(failed)?;
    writer.write_image_data(rgb).map_err(failed)?;
    writer.finish().map_err(failed)?;
    Ok(file)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shrinks_and_maps_back() {
        // Zwei schwarze und zwei weiße Spalten werden zu je einem Punkt.
        let row: Vec<u8> = [[0u8; 4], [0; 4], [255; 4], [255; 4]].concat();
        let (rgb, width, height) = shrink(&row.repeat(2), 4, 2, 2.0);
        assert_eq!((width, height), (2, 1));
        assert_eq!(rgb, [0, 0, 0, 255, 255, 255]);
        assert!(encode(&rgb, 2, 1).unwrap().starts_with(b"\x89PNG"));
        let shot = Shot {
            window: None,
            origin: (100, 50),
            scale: 2.0,
        };
        assert_eq!(shot.to_screen(10.0, 5.0), (120, 60));
    }
}
