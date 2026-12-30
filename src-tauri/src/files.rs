use serde::Serialize;
pub mod images;
pub mod storage;
#[cfg(test)]
mod tests;
pub mod workspace;
use std::{
    collections::HashMap,
    fs::{self, File, OpenOptions},
    io::{ErrorKind, Read, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
};

const LIMIT: u64 = 2_000_000;
const BOM: &[u8] = b"\xef\xbb\xbf";
static SEQUENCE: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", tag = "code")]
pub enum Problem {
    InvalidName,
    Exists,
    Database,
    Missing,
    Image,
    Format,
    TooLarge,
    Extension,
    Read,
    Write,
    Busy,
    Stale,
    Conflict { disk: Option<String> },
}

type Result<T> = std::result::Result<T, Problem>;

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Binding {
    id: u64,
    version: u64,
    name: String,
    path: String,
    bom: bool,
    eol: &'static str,
}

#[derive(Serialize, Debug)]
pub struct Opened {
    file: Binding,
    content: String,
}

struct Document {
    path: PathBuf,
    version: u64,
    bytes: Vec<u8>,
}

#[derive(Default)]
pub struct Files(Mutex<HashMap<u64, Document>>, storage::Database);

fn next_id() -> u64 {
    SEQUENCE.fetch_add(1, Ordering::Relaxed)
}

fn decode(bytes: &[u8]) -> Result<&str> {
    let text = std::str::from_utf8(bytes.strip_prefix(BOM).unwrap_or(bytes))
        .map_err(|_| Problem::Format)?;
    if text.contains('\0') {
        return Err(Problem::Format);
    }
    Ok(text)
}

fn check_extension(path: &Path) -> Result<()> {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or_default();
    if ["md", "markdown", "txt"]
        .iter()
        .any(|s| ext.eq_ignore_ascii_case(s))
    {
        Ok(())
    } else {
        Err(Problem::Extension)
    }
}

// Resolve the directory, but don't replace a symlink with a regular file.
fn target(path: &Path) -> Result<PathBuf> {
    check_extension(path)?;
    canonical_target(path)
}

fn canonical_target(path: &Path) -> Result<PathBuf> {
    let parent = path
        .parent()
        .ok_or(Problem::Read)?
        .canonicalize()
        .map_err(|_| Problem::Read)?;
    let name = path.file_name().ok_or(Problem::Read)?;
    if name.to_string_lossy().contains(':') {
        return Err(Problem::Extension);
    }
    Ok(parent.join(name))
}

fn read(path: &Path) -> Result<Option<Vec<u8>>> {
    check_extension(path)?;
    read_bounded(path, LIMIT)
}

fn read_bounded(path: &Path, limit: u64) -> Result<Option<Vec<u8>>> {
    if !same_path(&canonical_target(path)?, path) {
        return Err(Problem::Read);
    }
    let metadata = match fs::symlink_metadata(path) {
        Ok(m) if m.is_file() => m,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        _ => return Err(Problem::Read),
    };
    if metadata.len() > limit {
        return Err(Problem::TooLarge);
    }
    let mut buf = Vec::new();
    File::open(path)
        .and_then(|f| f.take(limit + 1).read_to_end(&mut buf))
        .map_err(|_| Problem::Read)?;
    if buf.len() as u64 > limit {
        return Err(Problem::TooLarge);
    }
    Ok(Some(buf))
}

// Keep the line terminators out of the editor's normalized LF text.
fn lines(text: &str) -> Vec<(&str, &str)> {
    let mut result = Vec::new();
    let mut rest = text;
    while let Some(i) = rest.find(['\n', '\r']) {
        let len = if rest[i..].starts_with("\r\n") { 2 } else { 1 };
        result.push((&rest[..i], &rest[i..i + len]));
        rest = &rest[i + len..];
    }
    result.push((rest, ""));
    result
}

fn encode(old: &[u8], text: &str) -> Result<Vec<u8>> {
    if text.len() as u64 > LIMIT {
        return Err(Problem::TooLarge);
    }
    if text.contains(['\0', '\r']) {
        return Err(Problem::Format);
    }
    let source = decode(old)?;
    let prior = lines(source);
    let next: Vec<_> = text.split('\n').collect();
    let default = if prior.len() > 1 { prior[0].1 } else { "\n" };
    let mut bytes = if old.starts_with(BOM) {
        BOM.to_vec()
    } else {
        Vec::new()
    };
    // Anchor unchanged suffix on edits that add/remove lines in mixed-EOL files.
    let suffix = prior
        .iter()
        .rev()
        .zip(next.iter().rev())
        .take_while(|(a, b)| a.0 == **b)
        .count();
    for (i, line) in next.iter().enumerate() {
        bytes.extend_from_slice(line.as_bytes());
        if i + 1 == next.len() {
            break;
        }
        let j = if i >= next.len() - suffix {
            prior.len() - (next.len() - i)
        } else {
            i
        };
        let eol = prior
            .get(j)
            .map(|(_, e)| *e)
            .filter(|e| !e.is_empty())
            .unwrap_or(default);
        bytes.extend_from_slice(eol.as_bytes());
    }
    if bytes.len() as u64 > LIMIT {
        return Err(Problem::TooLarge);
    }
    Ok(bytes)
}

fn verify(path: &Path, expected: Option<&[u8]>) -> Result<()> {
    let disk = if path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("html"))
    {
        read_bounded(path, HTML_LIMIT)?
    } else {
        read(path)?
    };
    if disk.as_deref() == expected {
        return Ok(());
    }
    Err(Problem::Conflict {
        disk: disk
            .as_deref()
            .and_then(|b| decode(b).ok())
            .map(str::to_owned),
    })
}

fn replace(path: &Path, data: &[u8], expected: Option<&[u8]>) -> Result<()> {
    verify(path, expected)?;
    if expected == Some(data) {
        return Ok(());
    }
    let permissions = if expected.is_some() {
        let p = fs::metadata(path).map_err(|_| Problem::Read)?.permissions();
        if p.readonly() {
            return Err(Problem::Write);
        }
        Some(p)
    } else {
        None
    };
    let tmp = path.with_file_name(format!(
        ".orangemark-{}-{}.tmp",
        std::process::id(),
        next_id()
    ));
    let mut f = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&tmp)
        .map_err(|_| Problem::Write)?;
    let result = (|| {
        if let Some(p) = permissions {
            f.set_permissions(p).map_err(|_| Problem::Write)?;
        }
        f.write_all(data)
            .and_then(|_| f.sync_all())
            .map_err(|_| Problem::Write)?;
        drop(f);
        verify(path, expected)?;
        fs::rename(&tmp, path).map_err(|_| Problem::Write)
    })();
    if result.is_err() {
        let _ = fs::remove_file(tmp);
    }
    result
}

impl Document {
    fn binding(&self, id: u64) -> Result<Binding> {
        let text = decode(&self.bytes)?;
        let mut separators = lines(text)
            .into_iter()
            .map(|(_, e)| e)
            .filter(|e| !e.is_empty());
        let first = separators.next().unwrap_or("\n");
        let eol = if separators.any(|e| e != first) {
            "混合"
        } else {
            match first {
                "\r\n" => "CRLF",
                "\r" => "CR",
                _ => "LF",
            }
        };
        Ok(Binding {
            id,
            version: self.version,
            bom: self.bytes.starts_with(BOM),
            eol,
            name: self
                .path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            path: self
                .path
                .to_string_lossy()
                .trim_start_matches(r"\\?\")
                .to_owned(),
        })
    }
}

fn same_path(a: &Path, b: &Path) -> bool {
    a == b
        || (cfg!(windows)
            && a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase())
}

impl Files {
    pub fn new(dir: PathBuf) -> Self {
        Self(Mutex::default(), storage::Database::at(dir))
    }
    fn open(&self, path: &Path) -> Result<Opened> {
        let path = target(path)?;
        let mut docs = self.0.lock().map_err(|_| Problem::Busy)?;
        let id = if let Some((&id, _)) = docs.iter().find(|(_, d)| same_path(&d.path, &path)) {
            id
        } else {
            let bytes = read(&path)?.ok_or(Problem::Read)?;
            decode(&bytes)?;
            let id = next_id();
            docs.insert(
                id,
                Document {
                    path,
                    version: 1,
                    bytes,
                },
            );
            id
        };
        let doc = &docs[&id];
        Ok(Opened {
            file: doc.binding(id)?,
            content: decode(&doc.bytes)?.to_owned(),
        })
    }

    #[cfg(test)]
    fn save(
        &self,
        id: Option<u64>,
        version: Option<u64>,
        to: Option<&Path>,
        text: &str,
    ) -> Result<Binding> {
        self.write(id, version, to, text, true)
    }
    fn write(
        &self,
        id: Option<u64>,
        version: Option<u64>,
        to: Option<&Path>,
        text: &str,
        history: bool,
    ) -> Result<Binding> {
        let mut docs = self.0.lock().map_err(|_| Problem::Busy)?;
        let doc = match id {
            Some(key) => Some(
                docs.get(&key)
                    .filter(|d| Some(d.version) == version)
                    .ok_or(Problem::Stale)?,
            ),
            None => None,
        };
        let path = match to {
            Some(p) => target(p)?,
            None => doc.ok_or(Problem::Stale)?.path.clone(),
        };
        if docs
            .iter()
            .any(|(&key, d)| Some(key) != id && same_path(&d.path, &path))
        {
            return Err(Problem::Busy);
        }
        let bytes = encode(doc.map_or(&[], |d| d.bytes.as_slice()), text)?;
        if let Some(current) = doc.filter(|d| same_path(&d.path, &path)) {
            if history && current.bytes != bytes {
                verify(&path, Some(&current.bytes))?;
                self.1.snapshot(&path, &current.bytes)?;
            }
            replace(&path, &bytes, Some(&current.bytes))?;
        } else {
            // Only reached after the native Save As dialog, including its overwrite prompt.
            let previous = read(&path)?;
            if let Some(old) = previous
                .as_deref()
                .filter(|s| history && *s != bytes && decode(s).is_ok())
            {
                self.1.snapshot(&path, old)?;
            }
            replace(&path, &bytes, previous.as_deref())?;
        }
        let id = id.unwrap_or_else(next_id);
        let next = Document {
            path,
            bytes,
            version: version.unwrap_or(0) + 1,
        };
        let binding = next.binding(id)?;
        docs.insert(id, next);
        Ok(binding)
    }
}

#[cfg(windows)]
mod picker;

#[cfg(not(windows))]
mod picker {
    use super::*;
    pub async fn folder(_: tauri::Window) -> Result<Option<PathBuf>> {
        Err(Problem::Read)
    }
    pub async fn choose(_: tauri::Window, _: Option<String>) -> Result<Vec<PathBuf>> {
        Err(Problem::Read)
    }
}

#[tauri::command]
pub async fn export_html(window: tauri::Window, name: String, content: String) -> Result<bool> {
    if content.len() as u64 > HTML_LIMIT {
        return Err(Problem::TooLarge);
    }
    let mut name = Path::new(&name)
        .file_stem()
        .and_then(|v| v.to_str())
        .unwrap_or("OrangeMark")
        .replace([':', '\0'], "_");
    name.push_str(".html");
    let Some(chosen) = picker::choose(window, Some(name)).await?.pop() else {
        return Ok(false);
    };
    if !chosen
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("html"))
    {
        return Err(Problem::Extension);
    }
    let path = canonical_target(&chosen)?;
    let old = read_bounded(&path, HTML_LIMIT)?;
    replace(&path, content.as_bytes(), old.as_deref())?;
    Ok(true)
}
const HTML_LIMIT: u64 = 80_000_000;

#[tauri::command]
pub fn launch_documents(files: tauri::State<'_, Files>) -> Vec<Result<Opened>> {
    std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .filter(|p| {
            p.is_absolute()
                && p.extension().and_then(|v| v.to_str()).is_some_and(|s| {
                    s.eq_ignore_ascii_case("md") || s.eq_ignore_ascii_case("markdown")
                })
        })
        .take(32)
        .map(|p| files.open(&p))
        .collect()
}

#[tauri::command]
pub async fn open_documents(
    window: tauri::Window,
    files: tauri::State<'_, Files>,
) -> Result<Vec<Result<Opened>>> {
    let paths = picker::choose(window, None).await?;
    Ok(paths.iter().map(|path| files.open(path)).collect())
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveRequest {
    id: Option<u64>,
    version: Option<u64>,
    content: String,
    save_as: bool,
    name: String,
    history: Option<bool>,
}
#[tauri::command]
pub async fn save_document(
    window: tauri::Window,
    files: tauri::State<'_, Files>,
    request: SaveRequest,
) -> Result<Option<Binding>> {
    let SaveRequest {
        id,
        version,
        content,
        save_as,
        name,
        history,
    } = request;
    let target = if save_as || id.is_none() {
        let filename = Path::new(&name)
            .file_name()
            .and_then(|s| s.to_str())
            .filter(|s| !s.contains([':', '\0', '/', '\\']))
            .unwrap_or("文档.md")
            .to_owned();
        let path = picker::choose(window, Some(filename)).await?.pop();
        let Some(path) = path else {
            return Ok(None);
        };
        Some(path)
    } else {
        None
    };
    files
        .write(
            id,
            version,
            target.as_deref(),
            &content,
            history.unwrap_or(true),
        )
        .map(Some)
}
