use super::{
    workspace::{Listing, Root, Workspace},
    *,
};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use std::time::{SystemTime, UNIX_EPOCH};

impl From<rusqlite::Error> for Problem {
    fn from(_: rusqlite::Error) -> Self {
        Problem::Database
    }
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}

#[derive(Default)]
pub struct Database {
    location: Option<PathBuf>,
    inner: Mutex<Option<Connection>>,
}

#[derive(Serialize)]
pub struct Revision {
    id: i64,
    time: i64,
    size: i64,
}

impl Database {
    pub fn at(dir: PathBuf) -> Self {
        Self {
            location: Some(dir),
            inner: Mutex::default(),
        }
    }
    fn with<T>(&self, action: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T> {
        let mut inner = self.inner.lock().map_err(|_| Problem::Busy)?;
        if inner.is_none() {
            let db = if let Some(path) = &self.location {
                fs::create_dir_all(path).map_err(|_| Problem::Database)?;
                Connection::open(path.join("workspace.sqlite3"))?
            } else {
                Connection::open_in_memory()?
            };
            db.execute_batch("PRAGMA secure_delete=ON; PRAGMA busy_timeout=2000;")?;
            let version: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
            if version == 0 {
                db.execute_batch("BEGIN IMMEDIATE;
                CREATE TABLE IF NOT EXISTS revisions(id INTEGER PRIMARY KEY, path TEXT NOT NULL, time INTEGER NOT NULL, data BLOB NOT NULL);
                CREATE INDEX IF NOT EXISTS revision_path ON revisions(path,id DESC);
                CREATE TABLE IF NOT EXISTS session(id INTEGER PRIMARY KEY, data TEXT NOT NULL);
                PRAGMA user_version=1; COMMIT;")?;
            } else if version > 2 {
                return Err(Problem::Database);
            }
            if version < 2 {
                db.execute_batch("BEGIN IMMEDIATE;
                 CREATE TABLE IF NOT EXISTS recent(id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT UNIQUE NOT NULL);
                 PRAGMA user_version=2; COMMIT;")?;
            }
            db.execute(
                "DELETE FROM revisions WHERE time < ?1",
                [now() - 30 * 86400000],
            )?;
            *inner = Some(db);
        }
        action(inner.as_mut().ok_or(Problem::Database)?)
    }
    pub(super) fn snapshot(&self, path: &Path, bytes: &[u8]) -> Result<()> {
        self.with(|db|{
            let tx=db.transaction()?;
            let key=path.to_string_lossy();
            tx.execute("INSERT INTO revisions(path,time,data) VALUES(?1,?2,?3)",params![key,now(),bytes])?;
            tx.execute("DELETE FROM revisions WHERE path=?1 AND id NOT IN (SELECT id FROM revisions WHERE path=?1 ORDER BY id DESC LIMIT 50)",[key.as_ref()])?;
            tx.execute("DELETE FROM revisions WHERE time < ?1",[now()-30*86400000])?;
            tx.commit()?;
            Ok(())
        })
    }
    fn track(&self, path: &Path) -> Result<()> {
        self.with(|db|{
            let tx=db.transaction()?;
            tx.execute("INSERT OR REPLACE INTO recent(path) VALUES(?1)",[path.to_string_lossy().as_ref()])?;
            tx.execute("DELETE FROM recent WHERE id NOT IN (SELECT id FROM recent ORDER BY id DESC LIMIT 20)",[])?;
            tx.commit()?;
            Ok(())
        })
    }
    fn recent(&self) -> Result<Vec<(i64, String)>> {
        self.with(|db| {
            let mut q = db.prepare("SELECT id,path FROM recent ORDER BY id DESC")?;
            let rows = q.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
            Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
        })
    }
    pub(super) fn relocate(&self, old: &Path, new: &Path, trash: bool) -> Result<()> {
        self.with(|db| {
            let tx = db.transaction()?;
            tx.execute(
                "UPDATE revisions SET path=?1 WHERE path=?2",
                params![new.to_string_lossy(), old.to_string_lossy()],
            )?;
            if trash {
                tx.execute(
                    "DELETE FROM recent WHERE path=?1",
                    [old.to_string_lossy().as_ref()],
                )?;
            } else {
                tx.execute(
                    "UPDATE OR REPLACE recent SET path=?1 WHERE path=?2",
                    params![new.to_string_lossy(), old.to_string_lossy()],
                )?;
            }
            tx.commit()?;
            Ok(())
        })
    }
    fn versions(&self, path: &Path) -> Result<Vec<Revision>> {
        self.with(|db| {
            let mut q = db.prepare(
                "SELECT id,time,length(data) FROM revisions WHERE path=?1 ORDER BY id DESC",
            )?;
            let list = q.query_map([path.to_string_lossy().as_ref()], |r| {
                Ok(Revision {
                    id: r.get(0)?,
                    time: r.get(1)?,
                    size: r.get(2)?,
                })
            })?;
            Ok(list.collect::<rusqlite::Result<Vec<_>>>()?)
        })
    }
    fn version(&self, path: &Path, revision: i64) -> Result<String> {
        self.with(|db| {
            let data: Vec<u8> = db.query_row(
                "SELECT data FROM revisions WHERE id=?1 AND path=?2",
                params![revision, path.to_string_lossy()],
                |r| r.get(0),
            )?;
            Ok(decode(&data)?.to_owned())
        })
    }
    fn save(&self, session: Option<Session>) -> Result<()> {
        self.with(|db| {
            match session {
                Some(saved) => {
                    let json = serde_json::to_string(&saved).map_err(|_| Problem::Database)?;
                    db.execute(
                        "INSERT OR REPLACE INTO session(id,data) VALUES(1,?1)",
                        [json],
                    )?;
                }
                None => {
                    db.execute_batch(
                        "BEGIN IMMEDIATE; DELETE FROM session; DELETE FROM recent; COMMIT;",
                    )?;
                }
            }
            Ok(())
        })
    }
    fn load(&self) -> Result<Option<Session>> {
        self.with(|db| {
            let json: Option<String> = db
                .query_row("SELECT data FROM session WHERE id=1", [], |r| r.get(0))
                .optional()?;
            json.map(|s| serde_json::from_str(&s).map_err(|_| Problem::Database))
                .transpose()
        })
    }
}

fn path(files: &Files, id: u64) -> Result<PathBuf> {
    files
        .0
        .lock()
        .map_err(|_| Problem::Busy)?
        .get(&id)
        .map(|d| d.path.clone())
        .ok_or(Problem::Stale)
}

#[tauri::command]
pub async fn record_recent(files: tauri::State<'_, Files>, id: u64) -> Result<()> {
    files.1.track(&path(&files, id)?)
}
#[tauri::command]
pub async fn recent_files(files: tauri::State<'_, Files>) -> Result<Vec<(i64, String)>> {
    Ok(files
        .1
        .recent()?
        .into_iter()
        .map(|(id, p)| (id, p.trim_start_matches(r"\\?\").to_owned()))
        .collect())
}
#[tauri::command]
pub async fn open_recent(files: tauri::State<'_, Files>, id: i64) -> Result<Opened> {
    let (_, path) = files
        .1
        .recent()?
        .into_iter()
        .find(|(key, _)| *key == id)
        .ok_or(Problem::Missing)?;
    let saved = PathBuf::from(path);
    if !same_path(&target(&saved)?, &saved) {
        return Err(Problem::Read);
    }
    files.open(&saved)
}
#[tauri::command]
pub async fn clear_recent(files: tauri::State<'_, Files>) -> Result<()> {
    files.1.with(|db| {
        db.execute("DELETE FROM recent", [])?;
        Ok(())
    })
}

#[tauri::command]
pub async fn versions(files: tauri::State<'_, Files>, id: u64) -> Result<Vec<Revision>> {
    files.1.versions(&path(&files, id)?)
}
#[tauri::command]
pub async fn revision(files: tauri::State<'_, Files>, id: u64, revision: i64) -> Result<String> {
    files.1.version(&path(&files, id)?, revision)
}
#[tauri::command]
pub async fn clear_versions(files: tauri::State<'_, Files>, id: u64) -> Result<()> {
    let key = path(&files, id)?;
    files.1.with(|db| {
        db.execute(
            "DELETE FROM revisions WHERE path=?1",
            [key.to_string_lossy().as_ref()],
        )?;
        Ok(())
    })
}

#[derive(Serialize, Deserialize)]
pub struct Tab {
    #[serde(default)]
    pinned: bool,
    id: u64,
    mode: String,
    cursor: usize,
    active: bool,
}
#[derive(Serialize, Deserialize)]
struct Session {
    root: Option<PathBuf>,
    tabs: Vec<(PathBuf, Tab)>,
    expanded: Vec<String>,
}
#[derive(Serialize)]
pub struct Restored {
    listing: Option<Listing>,
    tabs: Vec<(Opened, Tab)>,
    expanded: Vec<String>,
    missing: usize,
}

#[tauri::command]
pub async fn remember_session(
    files: tauri::State<'_, Files>,
    state: tauri::State<'_, Workspace>,
    enabled: bool,
    root: Option<u64>,
    tabs: Vec<Tab>,
    expanded: Vec<String>,
) -> Result<()> {
    if !enabled {
        return files.1.save(None);
    }
    let root = root
        .map(|id| state.current(id).map(|r| r.dir))
        .transpose()?;
    let docs = files.0.lock().map_err(|_| Problem::Busy)?;
    // Never trust a caller-supplied path for restoring access on next launch.
    let tabs = tabs
        .into_iter()
        .filter_map(|tab| docs.get(&tab.id).map(|doc| (doc.path.clone(), tab)))
        .collect();
    files.1.save(Some(Session {
        root,
        tabs,
        expanded,
    }))
}

#[tauri::command]
pub async fn resume_session(
    files: tauri::State<'_, Files>,
    state: tauri::State<'_, Workspace>,
) -> Result<Option<Restored>> {
    let Some(saved) = files.1.load()? else {
        return Ok(None);
    };
    let mut missing = 0;
    let mut listing = None;
    if let Some(path) = saved.root {
        if let Ok(root) = Root::new(&path).and_then(|r| {
            if same_path(&r.dir, &path) {
                Ok(r)
            } else {
                Err(Problem::Read)
            }
        }) {
            listing = Some(root.list()?);
            *state.0.lock().map_err(|_| Problem::Busy)? = Some(root);
        } else {
            missing += 1
        }
    }
    let mut tabs = Vec::new();
    for (path, tab) in saved.tabs {
        if target(&path).is_ok_and(|p| same_path(&path, &p)) {
            if let Ok(opened) = files.open(&path) {
                tabs.push((opened, tab));
                continue;
            }
        }
        missing += 1;
    }
    Ok(Some(Restored {
        listing,
        tabs,
        missing,
        expanded: saved.expanded,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::tests::Fixture;
    #[test]
    fn persists_session_and_history() {
        let dir = Fixture::new();
        let db = Database::at(dir.0.clone());
        let key = dir.0.join("测试.md");
        let moved = dir.0.join("移动.md");
        for i in 0..52 {
            db.snapshot(&key, format!("值{i}").as_bytes()).unwrap()
        }
        db.relocate(&key, &moved, false).unwrap();
        assert!(db.versions(&key).unwrap().is_empty());
        let list = db.versions(&moved).unwrap();
        assert_eq!(list.len(), 50);
        assert_eq!(db.version(&moved, list[0].id).unwrap(), "值51");
        assert!(db.version(&key, list[0].id).is_err());
        db.save(Some(Session {
            root: Some(dir.0.clone()),
            tabs: vec![(
                moved.clone(),
                Tab {
                    pinned: true,
                    id: 77,
                    mode: "live".into(),
                    cursor: 4,
                    active: true,
                },
            )],
            expanded: vec!["folder".into()],
        }))
        .unwrap();
        drop(db);
        let db = Database::at(dir.0.clone());
        let session = db.load().unwrap().unwrap();
        assert_eq!(session.tabs[0].0, moved);
        assert_eq!(session.tabs[0].1.cursor, 4);
        db.save(None).unwrap();
        assert!(db.load().unwrap().is_none());
    }
    #[test]
    fn recent_files_track_moves_and_respect_privacy_switch() {
        let db = Database::default();
        for i in 0..26 {
            db.track(Path::new(&format!("file{i}.md"))).unwrap();
        }
        db.track(Path::new("file9.md")).unwrap();
        let list = db.recent().unwrap();
        assert_eq!(list.len(), 20);
        assert_eq!(list[0].1, "file9.md");
        db.relocate(Path::new("file9.md"), Path::new("moved.md"), false)
            .unwrap();
        assert_eq!(db.recent().unwrap()[0].1, "moved.md");
        db.relocate(Path::new("moved.md"), Path::new("trash.md"), true)
            .unwrap();
        assert_eq!(db.recent().unwrap().len(), 19);
        db.save(None).unwrap();
        assert!(db.recent().unwrap().is_empty());
    }
}
