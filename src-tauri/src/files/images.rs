use super::{Files, Problem, Result};
use std::{
    fs::{self, File, OpenOptions},
    io::{ErrorKind, Read, Write},
    path::{Component, Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::ipc::{InvokeBody, Request, Response};

const MAX_SIZE: u64 = 10_000_000;

fn format(data: &[u8]) -> Result<&'static str> {
    if data.len() as u64 > MAX_SIZE {
        return Err(Problem::Image);
    }
    match data {
        [0x89, b'P', b'N', b'G', 13, 10, 26, 10, ..] => Ok("png"),
        [0xff, 0xd8, 0xff, ..] => Ok("jpg"),
        [b'G', b'I', b'F', b'8', b'7' | b'9', b'a', ..] => Ok("gif"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Ok("webp"),
        _ => Err(Problem::Image),
    }
}

fn document(files: &Files, id: u64, version: u64) -> Result<PathBuf> {
    let docs = files.0.lock().map_err(|_| Problem::Busy)?;
    let doc = docs
        .get(&id)
        .filter(|d| d.version == version)
        .ok_or(Problem::Stale)?;
    Ok(doc.path.clone())
}

fn valid_component(value: &str) -> bool {
    !value.is_empty() && !value.contains([':', '\0', '\\', '/']) && !value.ends_with(['.', ' '])
}

fn check_path(root: &Path, path: &Path) -> Result<()> {
    let metadata = fs::symlink_metadata(path).map_err(|_| Problem::Read)?;
    if metadata.is_symlink() {
        return Err(Problem::Read);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes() & 0x400 != 0 {
            return Err(Problem::Read);
        }
    }
    if !path
        .canonicalize()
        .map_err(|_| Problem::Read)?
        .starts_with(root)
    {
        return Err(Problem::Read);
    }
    Ok(())
}

fn load(doc: &Path, relative: &str) -> Result<Vec<u8>> {
    let root = doc.parent().ok_or(Problem::Read)?;
    if relative.len() > 4096
        || relative.starts_with(['/', '\\'])
        || relative.contains([':', '\0', '\\'])
    {
        return Err(Problem::Read);
    }
    let ext = Path::new(relative)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    if !["jpg", "jpeg", "png", "gif", "webp"].contains(&ext.as_str()) {
        return Err(Problem::Image);
    }
    let mut path = root.to_owned();
    for part in Path::new(relative).components() {
        match part {
            Component::CurDir => continue,
            Component::Normal(name) if valid_component(&name.to_string_lossy()) => path.push(name),
            _ => return Err(Problem::Read),
        }
        check_path(root, &path)?;
    }
    if !path.is_file() {
        return Err(Problem::Read);
    }
    let mut data = Vec::new();
    File::open(path)
        .and_then(|f| f.take(MAX_SIZE + 1).read_to_end(&mut data))
        .map_err(|_| Problem::Read)?;
    let kind = format(&data)?;
    if kind != ext && !(kind == "jpg" && ext == "jpeg") {
        return Err(Problem::Image);
    }
    Ok(data)
}

fn store(doc: &Path, per_note: bool, data: &[u8]) -> Result<String> {
    let ext = format(data)?;
    let root = doc.parent().ok_or(Problem::Write)?;
    let mut folder = root.to_owned();
    let mut names = vec!["assets"];
    if per_note {
        names.push(
            doc.file_stem()
                .and_then(|s| s.to_str())
                .ok_or(Problem::Write)?,
        );
    }
    for name in &names {
        if !valid_component(name) {
            return Err(Problem::Write);
        }
        folder.push(name);
        match fs::create_dir(&folder) {
            Ok(()) => (),
            Err(e) if e.kind() == ErrorKind::AlreadyExists => (),
            _ => return Err(Problem::Write),
        }
        check_path(root, &folder)?;
        if !folder.is_dir() {
            return Err(Problem::Write);
        }
    }
    let time = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| Problem::Write)?
        .as_millis();
    for i in 0..100 {
        let name = if i == 0 {
            format!("{time}.{ext}")
        } else {
            format!("{time}-{i}.{ext}")
        };
        let path = folder.join(&name);
        let mut file = match OpenOptions::new().create_new(true).write(true).open(&path) {
            Ok(f) => f,
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            _ => return Err(Problem::Write),
        };
        if file.write_all(data).and_then(|_| file.sync_all()).is_err() {
            drop(file);
            let _ = fs::remove_file(path);
            return Err(Problem::Write);
        }
        return Ok(format!("./{}/{name}", names.join("/")));
    }
    Err(Problem::Write)
}

#[tauri::command]
pub async fn local_image(
    files: tauri::State<'_, Files>,
    id: u64,
    version: u64,
    relative: String,
) -> Result<Response> {
    let path = document(&files, id, version)?;
    tauri::async_runtime::spawn_blocking(move || load(&path, &relative).map(Response::new))
        .await
        .map_err(|_| Problem::Read)?
}

#[tauri::command]
pub async fn attach_image(files: tauri::State<'_, Files>, request: Request<'_>) -> Result<String> {
    let header = |key: &str| {
        request
            .headers()
            .get(key)
            .and_then(|s| s.to_str().ok())
            .ok_or(Problem::Stale)
    };
    let id = header("x-document")?.parse().map_err(|_| Problem::Stale)?;
    let version = header("x-version")?.parse().map_err(|_| Problem::Stale)?;
    let path = document(&files, id, version)?;
    let per_note = header("x-folder")? == "note";
    let InvokeBody::Raw(data) = request.body() else {
        return Err(Problem::Image);
    };
    store(&path, per_note, data)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::tests::Fixture;
    #[test]
    fn relative_images_stay_local() {
        let dir = Fixture::new();
        let doc = dir.0.canonicalize().unwrap().join("图 文.md");
        let data = include_bytes!("../../icons/icon.png");
        for per_note in [true, false] {
            let link = store(&doc, per_note, data).unwrap();
            assert!(link.starts_with(if per_note {
                "./assets/图 文/"
            } else {
                "./assets/"
            }));
            assert_eq!(load(&doc, &link).unwrap(), data);
            assert_ne!(link, store(&doc, per_note, data).unwrap());
        }
        for denied in [
            "../bad.png",
            "C:/bad.png",
            "\\\\host\\file.jpg",
            "https://host/external.png",
            "../icon.svg",
            "a.png:secret.png",
        ] {
            assert!(load(&doc, denied).is_err())
        }
        assert_eq!(store(&doc, true, b"<svg/>").unwrap_err(), Problem::Image);
    }
}
