use super::*;
pub mod search;
#[cfg(test)]
mod tests;
use serde::Deserialize;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Clone, Serialize)]
pub struct Root {
    id: u64,
    name: String,
    path: String,
    #[serde(skip)]
    pub(super) dir: PathBuf,
    #[serde(skip)]
    index: search::Search,
}

#[derive(Default)]
pub struct Workspace(pub(super) Mutex<Option<Root>>);

#[derive(Serialize, Debug)]
pub struct Entry {
    pub(super) path: String,
    folder: bool,
    size: u64,
    pub(super) modified: u128,
}

#[derive(Serialize)]
pub struct Listing {
    root: Root,
    entries: Vec<Entry>,
    trash: Vec<Entry>,
    skipped: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Operation {
    Create,
    Folder,
    Move,
    Trash,
    Restore,
}

#[derive(Serialize)]
pub struct Change {
    listing: Listing,
    file: Option<Binding>,
    removed: Option<u64>,
    metadata_warning: bool,
}

fn plain(path: &Path) -> Result<fs::Metadata> {
    let m = fs::symlink_metadata(path).map_err(|_| Problem::Read)?;
    if m.is_symlink() {
        return Err(Problem::Read);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if m.file_attributes() & 0x400 != 0 {
            return Err(Problem::Read);
        }
    }
    Ok(m)
}

fn valid(name: &str) -> bool {
    let stem = name
        .split('.')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_uppercase();
    !name.is_empty()
        && !name.starts_with('.')
        && !name.ends_with([' ', '.'])
        && !name
            .chars()
            .any(|c| c.is_control() || r#"\/:*?"<>|"#.contains(c))
        && !matches!(
            stem.as_str(),
            "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$" | "NODE_MODULES" | "TARGET"
        )
        && !((stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.chars().count() == 4
            && stem.ends_with([
                '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '¹', '²', '³',
            ]))
}

fn guard(base: &Path) -> Result<()> {
    if !plain(base)?.is_dir() || !same_path(&base.canonicalize().map_err(|_| Problem::Read)?, base)
    {
        return Err(Problem::Read);
    }
    Ok(())
}

// Only normalized, visible relative segments are accepted. Check the existing
// parent chain before appending a new leaf, including on the restore path.
fn resolve(base: &Path, rel: &str, folder: bool) -> Result<PathBuf> {
    guard(base)?;
    if rel.len() > 4096 || rel.split('/').count() > 33 || !rel.split('/').all(valid) {
        return Err(Problem::InvalidName);
    }
    let mut path = base.to_owned();
    let mut parts = rel.split('/').peekable();
    while let Some(segment) = parts.next() {
        path.push(segment);
        if parts.peek().is_some() {
            guard(&path)?
        }
    }
    if !folder {
        check_extension(&path)?
    }
    Ok(path)
}

fn vacant(path: &Path) -> Result<()> {
    match fs::symlink_metadata(path) {
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        _ => Err(Problem::Exists),
    }
}

#[cfg(windows)]
fn transfer(from: &Path, to: &Path) -> Result<()> {
    use std::os::windows::ffi::OsStrExt;
    let wide = |p: &Path| p.as_os_str().encode_wide().chain([0]).collect::<Vec<_>>();
    let a = wide(from);
    let b = wide(to);
    // SAFETY: both strings are NUL-terminated and live across the call.
    // MoveFileW fails if the destination already exists.
    if unsafe { windows_sys::Win32::Storage::FileSystem::MoveFileW(a.as_ptr(), b.as_ptr()) } == 0 {
        return Err(Problem::Write);
    }
    Ok(())
}

#[cfg(not(windows))]
fn transfer(from: &Path, to: &Path) -> Result<()> {
    fs::hard_link(from, to).map_err(|_| Problem::Write)?;
    fs::remove_file(from).map_err(|_| Problem::Write)
}

fn scan(base: &Path, rel: &str, depth: usize, entries: &mut Vec<Entry>, skipped: &mut usize) {
    if depth > 32 || entries.len() >= 10000 {
        *skipped += 1;
        return;
    }
    let folder = base.join(rel);
    let Ok(iter) = fs::read_dir(folder) else {
        *skipped += 1;
        return;
    };
    let mut children = Vec::new();
    for item in iter.flatten() {
        if children.len() >= 10000 {
            *skipped += 1;
            break;
        }
        let Ok(name) = item.file_name().into_string() else {
            continue;
        };
        if !valid(&name) {
            continue;
        }
        let Ok(m) = plain(&item.path()) else { continue };
        if m.is_dir() || (m.is_file() && check_extension(&item.path()).is_ok()) {
            children.push((!m.is_dir(), name.to_lowercase(), name, m));
        }
    }
    children.sort_by(|a, b| (a.0, &a.1).cmp(&(b.0, &b.1)));
    for (file, _, name, m) in children {
        if entries.len() >= 10000 {
            *skipped += 1;
            break;
        }
        let path = if rel.is_empty() {
            name
        } else {
            format!("{rel}/{name}")
        };
        entries.push(Entry {
            path: path.clone(),
            folder: !file,
            size: if file { m.len() } else { 0 },
            modified: m
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map_or(0, |t| t.as_micros()),
        });
        if !file {
            scan(base, &path, depth + 1, entries, skipped)
        }
    }
}

fn subfolder(base: &Path, name: &str, create: bool) -> Result<PathBuf> {
    let dir = base.join(name);
    if create {
        match fs::create_dir(&dir) {
            Ok(()) => (),
            Err(e) if e.kind() == ErrorKind::AlreadyExists => (),
            Err(_) => return Err(Problem::Write),
        }
    }
    guard(&dir)?;
    Ok(dir)
}

impl Root {
    pub(super) fn new(dir: &Path) -> Result<Self> {
        let dir = dir.canonicalize().map_err(|_| Problem::Read)?;
        guard(&dir)?;
        fs::read_dir(&dir).map_err(|_| Problem::Read)?;
        let path = dir
            .to_string_lossy()
            .trim_start_matches(r"\\?\")
            .to_string();
        let name = dir
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or(&path)
            .to_owned();
        Ok(Self {
            id: next_id(),
            index: search::Search::default(),
            name,
            path,
            dir,
        })
    }
    fn trash(&self, create: bool) -> Result<PathBuf> {
        guard(&self.dir)?;
        subfolder(
            &subfolder(&self.dir, ".orangemark", create)?,
            "trash",
            create,
        )
    }
    pub(super) fn list(&self) -> Result<Listing> {
        guard(&self.dir)?;
        let mut listing = Listing {
            root: self.clone(),
            entries: vec![],
            trash: vec![],
            skipped: 0,
        };
        scan(&self.dir, "", 0, &mut listing.entries, &mut listing.skipped);
        if let Ok(trash) = self.trash(false) {
            scan(&trash, "", 0, &mut listing.trash, &mut listing.skipped);
            listing.trash.retain(|e| !e.folder && e.path.contains('/'));
            listing.trash.reverse();
        }
        Ok(listing)
    }
    pub(super) fn path(&self, rel: &str) -> Result<PathBuf> {
        let path = resolve(&self.dir, rel, false)?;
        if !plain(&path)?.is_file() {
            return Err(Problem::Read);
        }
        Ok(path)
    }
    fn change(&self, files: &Files, op: Operation, rel: &str, dest: &str) -> Result<Change> {
        let mut docs = files.0.lock().map_err(|_| Problem::Busy)?;
        let mut binding = None;
        let mut removed = None;
        let mut metadata_warning = false;
        match op {
            Operation::Create | Operation::Folder => {
                let folder = matches!(op, Operation::Folder);
                let path = resolve(&self.dir, rel, folder)?;
                vacant(&path)?;
                if docs.values().any(|d| same_path(&path, &d.path)) {
                    return Err(Problem::Busy);
                }
                if folder {
                    fs::create_dir(&path).map_err(|_| Problem::Write)?
                } else {
                    File::create_new(&path).map_err(|_| Problem::Write)?;
                }
            }
            Operation::Move | Operation::Trash | Operation::Restore => {
                let (from, to) = match op {
                    Operation::Restore => {
                        let src = resolve(&self.trash(false)?, rel, false)?;
                        let (_, original) = rel.split_once('/').ok_or(Problem::InvalidName)?;
                        (src, resolve(&self.dir, original, false)?)
                    }
                    Operation::Trash => {
                        let src = self.path(rel)?;
                        let trash = self.trash(true)?;
                        let stamp = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis();
                        let branch = trash.join(format!("{stamp}-{}", next_id()));
                        fs::create_dir(&branch).map_err(|_| Problem::Write)?;
                        let mut dst = branch;
                        if let Some((parent, _)) = rel.rsplit_once('/') {
                            for segment in parent.split('/') {
                                dst = subfolder(&dst, segment, true)?
                            }
                        }
                        (src.clone(), dst.join(src.file_name().ok_or(Problem::Read)?))
                    }
                    _ => (self.path(rel)?, resolve(&self.dir, dest, false)?),
                };
                if !plain(&from)?.is_file() {
                    return Err(Problem::Read);
                }
                vacant(&to)?;
                if docs.values().any(|d| same_path(&to, &d.path)) {
                    return Err(Problem::Busy);
                }
                let id = docs
                    .iter()
                    .find(|(_, doc)| same_path(&from, &doc.path))
                    .map(|(&id, _)| id);
                if let Some(id) = id {
                    verify(&from, Some(&docs[&id].bytes))?;
                }
                transfer(&from, &to)?;
                if let Some(id) = id {
                    if matches!(op, Operation::Trash) {
                        docs.remove(&id);
                        removed = Some(id);
                    } else if let Some(doc) = docs.get_mut(&id) {
                        doc.path = to.clone();
                        doc.version += 1;
                        binding = Some(doc.binding(id)?);
                    }
                }
                metadata_warning = files
                    .1
                    .relocate(&from, &to, matches!(op, Operation::Trash))
                    .is_err();
            }
        }
        drop(docs);
        Ok(Change {
            listing: self.list()?,
            file: binding,
            removed,
            metadata_warning,
        })
    }
}

impl Workspace {
    pub(super) fn current(&self, id: u64) -> Result<Root> {
        self.0
            .lock()
            .map_err(|_| Problem::Busy)?
            .as_ref()
            .filter(|r| r.id == id)
            .cloned()
            .ok_or(Problem::Stale)
    }
}

#[tauri::command]
pub async fn choose_workspace(
    window: tauri::Window,
    state: tauri::State<'_, Workspace>,
) -> Result<Option<Listing>> {
    let Some(path) = picker::folder(window).await? else {
        return Ok(None);
    };
    let (root, listing) = tauri::async_runtime::spawn_blocking(move || {
        let root = Root::new(&path)?;
        let listing = root.list()?;
        Ok::<_, Problem>((root, listing))
    })
    .await
    .map_err(|_| Problem::Read)??;
    *state.0.lock().map_err(|_| Problem::Busy)? = Some(root);
    Ok(Some(listing))
}

#[tauri::command]
pub async fn close_workspace(state: tauri::State<'_, Workspace>, id: u64) -> Result<()> {
    let mut current = state.0.lock().map_err(|_| Problem::Busy)?;
    if current.as_ref().map(|r| r.id) != Some(id) {
        return Err(Problem::Stale);
    }
    *current = None;
    Ok(())
}

#[tauri::command]
pub async fn workspace_tree(state: tauri::State<'_, Workspace>, id: u64) -> Result<Listing> {
    let root = state.current(id)?;
    tauri::async_runtime::spawn_blocking(move || root.list())
        .await
        .map_err(|_| Problem::Read)?
}

#[tauri::command]
pub async fn workspace_file(
    files: tauri::State<'_, Files>,
    state: tauri::State<'_, Workspace>,
    id: u64,
    path: String,
) -> Result<Opened> {
    files.open(&state.current(id)?.path(&path)?)
}

#[tauri::command]
pub async fn workspace_change(
    files: tauri::State<'_, Files>,
    state: tauri::State<'_, Workspace>,
    id: u64,
    op: Operation,
    path: String,
    dest: String,
) -> Result<Change> {
    state.current(id)?.change(&files, op, &path, &dest)
}

#[tauri::command]
pub async fn check_documents(files: tauri::State<'_, Files>, ids: Vec<u64>) -> Result<Vec<u64>> {
    let docs = files.0.lock().map_err(|_| Problem::Busy)?;
    Ok(ids
        .into_iter()
        .filter(|id| {
            docs.get(id)
                .is_some_and(|d| verify(&d.path, Some(&d.bytes)).is_err())
        })
        .collect())
}

#[tauri::command]
pub async fn inspect_document(files: tauri::State<'_, Files>, id: u64) -> Result<Option<String>> {
    let docs = files.0.lock().map_err(|_| Problem::Busy)?;
    let doc = docs.get(&id).ok_or(Problem::Stale)?;
    read(&doc.path)?
        .map(|b| decode(&b).map(str::to_owned))
        .transpose()
}

#[tauri::command]
pub async fn reload_document(
    files: tauri::State<'_, Files>,
    id: u64,
    version: u64,
) -> Result<Opened> {
    let mut docs = files.0.lock().map_err(|_| Problem::Busy)?;
    let d = docs
        .get_mut(&id)
        .filter(|d| d.version == version)
        .ok_or(Problem::Stale)?;
    let bytes = read(&d.path)?.ok_or(Problem::Missing)?;
    let content = decode(&bytes)?.to_string();
    d.bytes = bytes;
    d.version += 1;
    Ok(Opened {
        file: d.binding(id)?,
        content,
    })
}
