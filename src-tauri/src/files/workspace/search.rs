use super::*;
use rusqlite::{params, Connection};
use std::collections::HashSet;

struct Index {
    root: u64,
    db: Connection,
    stamps: HashMap<String, (u128, u64, i64)>,
}

#[derive(Clone, Default)]
pub(super) struct Search(std::sync::Arc<Mutex<Option<Index>>>);

#[derive(Serialize, Debug)]
pub struct Hit {
    path: String,
    line: usize,
    excerpt: String,
}
#[derive(Serialize)]
pub struct Matches {
    hits: Vec<Hit>,
    skipped: usize,
    limited: bool,
}

impl Index {
    fn new(root: u64) -> Result<Self> {
        let db = Connection::open_in_memory()?;
        db.execute_batch("PRAGMA temp_store=MEMORY; CREATE VIRTUAL TABLE notes USING fts5(path, body, tokenize='trigram');")?;
        Ok(Self {
            root,
            db,
            stamps: HashMap::new(),
        })
    }
    fn sync(&mut self, root: &Root) -> Result<usize> {
        let list = root.list()?;
        let mut skipped = list.skipped;
        let mut available = HashSet::new();
        let mut capacity = 64_000_000;
        for e in list.entries.into_iter().filter(|e| !e.folder) {
            if e.size > LIMIT || e.size > capacity {
                skipped += 1;
                continue;
            }
            capacity -= e.size;
            let stamp = self.stamps.get(&e.path);
            if stamp.is_some_and(|&(m, s, _)| (m, s) == (e.modified, e.size)) {
                available.insert(e.path);
                continue;
            }
            let data = root.path(&e.path).and_then(|p| read(&p)).ok().flatten();
            let Some(text) = data.as_deref().and_then(|bytes| decode(bytes).ok()) else {
                skipped += 1;
                continue;
            };
            if let Some((_, _, row)) = self.stamps.remove(&e.path) {
                self.db.execute("DELETE FROM notes WHERE rowid=?1", [row])?;
            }
            self.db.execute(
                "INSERT INTO notes(path,body) VALUES(?1,?2)",
                params![e.path, text.replace("\r\n", "\n").replace('\r', "\n")],
            )?;
            self.stamps.insert(
                e.path.clone(),
                (e.modified, e.size, self.db.last_insert_rowid()),
            );
            available.insert(e.path);
        }
        let removed: Vec<_> = self
            .stamps
            .keys()
            .filter(|k| !available.contains(*k))
            .cloned()
            .collect();
        for key in removed {
            if let Some((_, _, row)) = self.stamps.remove(&key) {
                self.db.execute("DELETE FROM notes WHERE rowid=?1", [row])?;
            }
        }
        Ok(skipped)
    }

    fn find(&mut self, root: &Root, term: &str) -> Result<Matches> {
        let skipped = self.sync(root)?;
        let (sql, needle) = if term.chars().count() >= 3 {
            (
                "SELECT path, body FROM notes WHERE notes MATCH ?1 ORDER BY rank LIMIT 101",
                format!("\"{}\"", term.replace('"', "\"\"")),
            )
        } else {
            ("SELECT path, body FROM notes WHERE instr(lower(body),lower(?1)) OR instr(lower(path),lower(?1)) ORDER BY path LIMIT 101",term.to_string())
        };
        let key = term.to_lowercase();
        let mut q = self.db.prepare(sql)?;
        let mut rows = q.query([needle])?;
        let mut hits = Vec::new();
        let mut limited = false;
        while let Some(row) = rows.next()? {
            if hits.len() == 100 {
                limited = true;
                break;
            }
            let path = row.get(0)?;
            let body: String = row.get(1)?;
            let (line, excerpt) = body
                .split('\n')
                .enumerate()
                .find_map(|(i, s)| {
                    let s = s.trim();
                    let lowered = s.to_lowercase();
                    let start = lowered.find(&key)?;
                    Some((
                        i + 1,
                        s.chars()
                            .skip(lowered[..start].chars().count().saturating_sub(30))
                            .take(120)
                            .collect(),
                    ))
                })
                .unwrap_or((1, "文件名匹配".to_string()));
            hits.push(Hit {
                path,
                line,
                excerpt,
            });
        }
        Ok(Matches {
            hits,
            limited,
            skipped,
        })
    }
}

#[tauri::command]
pub async fn search_workspace(
    state: tauri::State<'_, Workspace>,
    id: u64,
    term: String,
) -> Result<Matches> {
    let root = state.current(id)?;
    let term = term.trim().to_owned();
    if term.is_empty() || term.len() > 512 || term.contains('\0') {
        return Err(Problem::InvalidName);
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut cache = root.index.0.lock().map_err(|_| Problem::Busy)?;
        if cache.as_ref().is_none_or(|c| c.root != id) {
            *cache = Some(Index::new(id)?);
        }
        cache.as_mut().ok_or(Problem::Database)?.find(&root, &term)
    })
    .await
    .map_err(|_| Problem::Database)?
}

#[test]
fn updates_index_for_short_chinese_and_literal_queries() {
    let dir = crate::files::tests::Fixture::new();
    let path = dir.0.join("中文.md");
    fs::write(&path, "标题\r\n橘色的海岸与灯塔\nfoo \"x\"").unwrap();
    let root = Root::new(&dir.0).unwrap();
    let mut index = Index::new(root.id).unwrap();
    assert_eq!(index.find(&root, "灯塔").unwrap().hits[0].line, 2);
    assert_eq!(index.find(&root, "橘色的海").unwrap().hits[0].line, 2);
    assert_eq!(index.find(&root, "foo \"x\"").unwrap().hits[0].line, 3);
    fs::write(&path, "变动后").unwrap();
    assert!(index.find(&root, "橘色").unwrap().hits.is_empty());
    assert_eq!(index.find(&root, "变动后").unwrap().hits.len(), 1);
    fs::remove_file(&path).unwrap();
    assert!(index.find(&root, "变动后").unwrap().hits.is_empty());
}
