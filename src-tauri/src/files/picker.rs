use super::{Problem, Result};
use windows::Win32::{
    Foundation::HWND,
    System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    },
    UI::Shell::{
        FileOpenDialog, IFileOpenDialog, FOS_DONTADDTORECENT, FOS_FORCEFILESYSTEM,
        FOS_PATHMUSTEXIST, FOS_PICKFOLDERS, SIGDN_FILESYSPATH,
    },
};

pub async fn folder(window: tauri::Window) -> Result<Option<PathBuf>> {
    let parent = window.hwnd().map_err(|_| Problem::Read)?.0 as usize;
    tauri::async_runtime::spawn_blocking(move || {
        // SAFETY: use a dedicated STA thread for the lifetime of the modal dialog.
        let result = std::thread::spawn(move || unsafe {
            CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
            let chosen = (|| -> windows::core::Result<PathBuf> {
                let dialog: IFileOpenDialog =
                    CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
                dialog.SetOptions(
                    FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST | FOS_DONTADDTORECENT,
                )?;
                dialog.Show(Some(HWND(parent as _)))?;
                let name = dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
                let path = PathBuf::from(OsString::from_wide(name.as_wide()));
                CoTaskMemFree(Some(name.0.cast()));
                Ok(path)
            })();
            CoUninitialize();
            chosen
        })
        .join()
        .map_err(|_| Problem::Read)?;
        match result {
            Ok(folder) => Ok(Some(folder)),
            Err(error) if error.code().0 as u32 == 0x800704c7 => Ok(None),
            Err(_) => Err(Problem::Read),
        }
    })
    .await
    .map_err(|_| Problem::Read)?
}
use std::{ffi::OsString, os::windows::ffi::OsStringExt, path::PathBuf};
use windows_sys::Win32::UI::Controls::Dialogs::{
    CommDlgExtendedError, GetOpenFileNameW, GetSaveFileNameW, OFN_ALLOWMULTISELECT,
    OFN_DONTADDTORECENT, OFN_EXPLORER, OFN_FILEMUSTEXIST, OFN_HIDEREADONLY, OFN_NOCHANGEDIR,
    OFN_OVERWRITEPROMPT, OFN_PATHMUSTEXIST, OPENFILENAMEW,
};

pub async fn choose(window: tauri::Window, name: Option<String>) -> Result<Vec<PathBuf>> {
    let parent = window.hwnd().map_err(|_| Problem::Read)?.0 as usize;
    tauri::async_runtime::spawn_blocking(move || dialog(parent, name))
        .await
        .map_err(|_| Problem::Read)?
}

fn dialog(parent: usize, name: Option<String>) -> Result<Vec<PathBuf>> {
    let save = name.is_some();
    let html = name.as_deref().is_some_and(|n| n.ends_with(".html"));
    let mut buf = vec![0u16; 65536];
    if let Some(filename) = name {
        for (unit, dest) in filename.encode_utf16().zip(buf.iter_mut().take(255)) {
            *dest = unit;
        }
    }
    let filter: Vec<u16> = if html {
        "HTML 网页\0*.html\0\0"
    } else {
        "Markdown 与文本\0*.md;*.markdown;*.txt\0\0"
    }
    .encode_utf16()
    .collect();
    let ext: Vec<u16> = if html { "html\0" } else { "md\0" }
        .encode_utf16()
        .collect();
    let mut picker = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: parent as _,
        lpstrFilter: filter.as_ptr(),
        nFilterIndex: 1,
        lpstrFile: buf.as_mut_ptr(),
        nMaxFile: buf.len() as u32,
        lpstrDefExt: ext.as_ptr(),
        Flags: OFN_EXPLORER
            | OFN_NOCHANGEDIR
            | OFN_HIDEREADONLY
            | OFN_PATHMUSTEXIST
            | OFN_DONTADDTORECENT
            | if save {
                OFN_OVERWRITEPROMPT
            } else {
                OFN_ALLOWMULTISELECT | OFN_FILEMUSTEXIST
            },
        ..Default::default()
    };
    // SAFETY: the buffer has nMaxFile writable UTF-16 units. Both filters and
    // the extension remain NUL-terminated and alive until the modal call returns.
    let ok = unsafe {
        if save {
            GetSaveFileNameW(&mut picker)
        } else {
            GetOpenFileNameW(&mut picker)
        }
    };
    if ok == 0 {
        // SAFETY: querying the last common-dialog result on the calling thread.
        return if unsafe { CommDlgExtendedError() } == 0 {
            Ok(Vec::new())
        } else {
            Err(Problem::Read)
        };
    }
    let mut paths = buf
        .split(|&s| s == 0)
        .take_while(|s| !s.is_empty())
        .map(OsString::from_wide);
    let first = PathBuf::from(paths.next().ok_or(Problem::Read)?);
    if save {
        return Ok(vec![first]);
    }
    let names: Vec<_> = paths.map(|s| first.join(s)).collect();
    Ok(if names.is_empty() { vec![first] } else { names })
}
