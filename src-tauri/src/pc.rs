//! Angaben zum PC: Grafikkarte, Arbeitsspeicher, freier Speicherplatz.
use std::os::windows::ffi::OsStrExt;
use std::path::Path;

use serde::Serialize;
use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
use winreg::RegKey;
use winreg::enums::HKEY_LOCAL_MACHINE;

pub const GB: u64 = 1 << 30;

#[derive(Debug, Clone, Serialize)]
pub struct PcInfo {
    pub gpu: String,
    pub vram: u64,
    pub ram: u64,
    pub free: u64,
}

pub fn info(root: &Path) -> PcInfo {
    let (gpu, vram) = gpu();
    PcInfo {
        gpu,
        vram,
        ram: ram(),
        free: free_space(root),
    }
}

pub fn is_amd() -> bool {
    let name = gpu().0.to_uppercase();
    name.contains("RADEON") || name.contains("AMD")
}

/// Grafikkarte mit dem größten eigenen Speicher.
fn gpu() -> (String, u64) {
    const CLASS: &str =
        r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";
    let (mut name, mut vram) = (String::new(), 0);
    let Ok(class) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(CLASS) else {
        return (name, vram);
    };
    for key in class.enum_keys().flatten().filter(|key| key.len() == 4) {
        let Ok(card) = class.open_subkey(key) else {
            continue;
        };
        // Je nach Treiber als QWORD oder als Binärwert gespeichert.
        let size = card
            .get_raw_value("HardwareInformation.qwMemorySize")
            .ok()
            .and_then(|value| {
                value
                    .bytes
                    .get(..8)?
                    .try_into()
                    .ok()
                    .map(u64::from_le_bytes)
            })
            .unwrap_or(0);
        if size > vram || name.is_empty() {
            vram = vram.max(size);
            name = card.get_value("DriverDesc").unwrap_or_default();
        }
    }
    (name, vram)
}

fn ram() -> u64 {
    let mut status = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    // SAFETY: Die Struktur ist gültig und dwLength gesetzt.
    unsafe { GlobalMemoryStatusEx(&mut status) };
    status.ullTotalPhys
}

/// Freier Platz auf dem Laufwerk. Der Ordner selbst muss noch nicht existieren.
pub fn free_space(path: &Path) -> u64 {
    let Some(dir) = path.ancestors().find(|dir| dir.is_dir()) else {
        return 0;
    };
    let wide: Vec<u16> = dir.as_os_str().encode_wide().chain([0]).collect();
    let mut free = 0;
    // SAFETY: Der Pfad endet mit 0, nicht benötigte Ausgaben dürfen Null sein.
    unsafe {
        GetDiskFreeSpaceExW(
            wide.as_ptr(),
            &mut free,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    free
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_plausible_values() {
        let info = info(&std::env::temp_dir().join("gibt/es/nicht"));
        assert!(info.ram > GB);
        assert!(info.free > 0);
    }
}
