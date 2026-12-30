use super::Result;
use windows_sys::Win32::Foundation::ERROR_NOT_FOUND;
use windows_sys::Win32::Security::Credentials::*;
const ERR: &str = "无法访问 Windows 凭据管理器";
fn target(endpoint: &str) -> Vec<u16> {
    format!("OrangeMark:chat:{endpoint}")
        .encode_utf16()
        .chain([0])
        .collect()
}
pub fn read(endpoint: &str) -> Result<Option<String>> {
    let name = target(endpoint);
    let mut p = std::ptr::null_mut();
    // The system owns the returned buffer until CredFree. Copy only the requested record.
    unsafe {
        if CredReadW(name.as_ptr(), CRED_TYPE_GENERIC, 0, &mut p) == 0 {
            return if missing() { Ok(None) } else { Err(ERR) };
        }
        let result = if (*p).CredentialBlobSize == 0 || (*p).CredentialBlob.is_null() {
            Err(ERR)
        } else {
            let bytes =
                std::slice::from_raw_parts((*p).CredentialBlob, (*p).CredentialBlobSize as usize);
            std::str::from_utf8(bytes)
                .map(|key| Some(key.to_owned()))
                .map_err(|_| ERR)
        };
        CredFree(p.cast());
        result
    }
}
fn missing() -> bool {
    std::io::Error::last_os_error().raw_os_error() == Some(ERROR_NOT_FOUND as i32)
}
pub fn update(endpoint: &str, key: Option<String>) -> Result<()> {
    let mut name = target(endpoint);
    if let Some(key) = key {
        let mut bytes = key.trim().as_bytes().to_vec();
        if bytes.is_empty() || bytes.len() > 2400 || !bytes.iter().all(u8::is_ascii_graphic) {
            return Err("密钥格式无效");
        }
        let record = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: name.as_mut_ptr(),
            CredentialBlobSize: bytes.len() as u32,
            CredentialBlob: bytes.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            ..Default::default()
        };
        if unsafe { CredWriteW(&record, 0) } == 0 {
            return Err(ERR);
        }
    } else if unsafe { CredDeleteW(name.as_ptr(), CRED_TYPE_GENERIC, 0) } == 0 && !missing() {
        return Err(ERR);
    }
    Ok(())
}
