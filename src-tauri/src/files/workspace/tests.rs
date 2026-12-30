use super::*;
use crate::files::tests::Fixture;

#[test]
fn tree_mutations_are_reversible_and_follow_open_tabs() {
    let tmp = Fixture::new();
    let root = Root::new(&tmp.0).unwrap();
    let files = Files::default();
    root.change(&files, Operation::Folder, "收件箱", "")
        .unwrap();
    root.change(&files, Operation::Create, "a.md", "").unwrap();
    let doc = files.open(&tmp.0.join("a.md")).unwrap().file;
    let saved = files
        .save(Some(doc.id), Some(doc.version), None, "内容")
        .unwrap();
    let change = root
        .change(&files, Operation::Move, "a.md", "收件箱/b.md")
        .unwrap();
    assert_eq!(change.file.unwrap().id, saved.id);
    assert_eq!(change.listing.entries.len(), 2);
    assert_eq!(
        fs::read_to_string(tmp.0.join("收件箱/b.md")).unwrap(),
        "内容"
    );
    let removed = root
        .change(&files, Operation::Trash, "收件箱/b.md", "")
        .unwrap();
    assert_eq!(removed.removed, Some(doc.id));
    let trash = &removed.listing.trash[0].path;
    assert_eq!(
        files
            .save(Some(doc.id), Some(saved.version), None, "x")
            .unwrap_err(),
        Problem::Stale
    );
    root.change(&files, Operation::Restore, trash, "").unwrap();
    let path = tmp.0.join("收件箱/b.md");
    assert_eq!(fs::read_to_string(&path).unwrap(), "内容");
    let reopened = files.open(&path).unwrap();
    assert_ne!(reopened.file.id, doc.id);
    fs::write(&path, "outside").unwrap();
    assert!(matches!(
        root.change(&files, Operation::Trash, "收件箱/b.md", ""),
        Err(Problem::Conflict { .. })
    ));
    assert_eq!(fs::read_to_string(&path).unwrap(), "outside");
}

#[test]
fn rejects_traversal_hidden_and_occupied_paths() {
    let tmp = Fixture::new();
    let root = Root::new(&tmp.0).unwrap();
    let files = Files::default();
    fs::create_dir(tmp.0.join(".hidden")).unwrap();
    fs::write(tmp.0.join(".hidden/private.md"), "private").unwrap();
    fs::write(tmp.0.join("x.png"), "image").unwrap();
    for rel in [
        "../bad.md",
        r"C:\bad.md",
        "/x.md",
        "./x.md",
        ".hidden/private.md",
        "x.md:bad.md",
        "x.exe",
        "CON.txt",
        "NUL.md",
        "node_modules/x.md",
    ] {
        assert!(resolve(&root.dir, rel, false).is_err(), "{rel}");
    }
    assert!(root.list().unwrap().entries.is_empty());
    fs::write(tmp.0.join("a.md"), "A").unwrap();
    fs::write(tmp.0.join("b.md"), "B").unwrap();
    assert!(root
        .change(&files, Operation::Move, "a.md", "b.md")
        .is_err());
    assert!(root.change(&files, Operation::Create, "a.md", "").is_err());
    assert_eq!(fs::read_to_string(tmp.0.join("a.md")).unwrap(), "A");
    assert_eq!(fs::read_to_string(tmp.0.join("b.md")).unwrap(), "B");
}
