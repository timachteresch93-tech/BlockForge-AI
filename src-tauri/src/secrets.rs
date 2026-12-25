//! API-Schlüssel in der Windows-Anmeldeinformationsverwaltung. Er verlässt den Rust-Teil nie.
use windows_sys::Win32::Foundation::{ERROR_NOT_FOUND, GetLastError};
use windows_sys::Win32::Security::Credentials::{
    CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC, CREDENTIALW, CredDeleteW, CredFree, CredReadW,
    CredWriteW,
};

use crate::error::{Error, Result};

/// Name des Eintrags für den Schlüssel von Anthropic.
pub const ANTHROPIC: &str = "BlockForge AI/Anthropic";

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}

pub fn save(name: &str, secret: &str) -> Result<()> {
    let mut target = wide(name);
    let mut user = wide("BlockForge AI");
    let mut blob = secret.as_bytes().to_vec();
    let credential = CREDENTIALW {
        Type: CRED_TYPE_GENERIC,
        TargetName: target.as_mut_ptr(),
        UserName: user.as_mut_ptr(),
        CredentialBlob: blob.as_mut_ptr(),
        CredentialBlobSize: blob.len() as u32,
        Persist: CRED_PERSIST_LOCAL_MACHINE,
        ..Default::default()
    };
    // SAFETY: Alle Zeiger gehören zu Puffern, die bis nach dem Aufruf leben.
    if unsafe { CredWriteW(&raw const credential, 0) } == 0 {
        return Err(Error::new(
            "Windows konnte den Schlüssel nicht sicher speichern.",
        ));
    }
    Ok(())
}

pub fn load(name: &str) -> Option<String> {
    let target = wide(name);
    let mut found: *mut CREDENTIALW = std::ptr::null_mut();
    // SAFETY: Windows füllt `found` nur bei Erfolg, danach wird der Speicher wieder freigegeben.
    unsafe {
        if CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &raw mut found) == 0 {
            return None;
        }
        let credential = &*found;
        let secret = if credential.CredentialBlobSize == 0 {
            None
        } else {
            let bytes = std::slice::from_raw_parts(
                credential.CredentialBlob,
                credential.CredentialBlobSize as usize,
            );
            String::from_utf8(bytes.to_vec()).ok()
        };
        CredFree(found.cast());
        secret
    }
}

pub fn delete(name: &str) -> Result<()> {
    let target = wide(name);
    // SAFETY: `target` ist ein gültiger, nullterminierter Text.
    let failed = unsafe {
        CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) == 0 && GetLastError() != ERROR_NOT_FOUND
    };
    if failed {
        return Err(Error::new("Der Schlüssel konnte nicht gelöscht werden."));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_and_removes_a_secret() {
        let name = format!("BlockForge AI/Test {}", uuid::Uuid::new_v4());
        assert_eq!(load(&name), None);
        save(&name, "erfunden-ü").unwrap();
        assert_eq!(load(&name).as_deref(), Some("erfunden-ü"));
        delete(&name).unwrap();
        assert_eq!(load(&name), None);
        delete(&name).unwrap();
    }
}
