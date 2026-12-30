use super::*;

pub(super) struct Fixture(pub(super) PathBuf);

impl Fixture {
    pub(super) fn new() -> Self {
        let path = std::env::temp_dir().join(format!(
            "orangemark-test-{}-{}",
            std::process::id(),
            next_id()
        ));
        fs::create_dir(&path).unwrap();
        Self(path)
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0).unwrap();
    }
}

#[test]
fn round_trip() {
    for sample in [
        "",
        "a",
        "中文  \r\n# 标题\r\n",
        "\u{feff}x\ry",
        "a\nb\r\nc\r",
        "\u{feff}a\n\n",
    ] {
        let bytes = sample.as_bytes();
        let normalized = decode(bytes)
            .unwrap()
            .replace("\r\n", "\n")
            .replace('\r', "\n");
        assert_eq!(encode(bytes, &normalized).unwrap(), bytes);
    }
    assert_eq!(
        encode(b"\xef\xbb\xbfX\r\nY", "甲\n乙\n").unwrap(),
        "\u{feff}甲\r\n乙\r\n".as_bytes()
    );
    assert_eq!(
        encode(b"1\r\n2\n3", "a\n1\n2\n3").unwrap(),
        b"a\r\n1\r\n2\n3"
    );
}

#[test]
fn file_contract() {
    let dir = Fixture::new();
    let path = dir.0.join("笔记.md");
    fs::write(&path, b"\xef\xbb\xbfA\r\nB").unwrap();
    let files = Files::default();
    let f = files.open(&path).unwrap().file;
    assert_eq!(f.id, files.open(&path).unwrap().file.id);
    assert_eq!(f.eol, "CRLF");
    assert!(f.bom);
    let saved = files
        .save(Some(f.id), Some(f.version), None, "A\nB2")
        .unwrap();
    assert_eq!(
        files
            .save(Some(f.id), Some(f.version), None, "late")
            .unwrap_err(),
        Problem::Stale
    );
    assert_eq!(fs::read(&path).unwrap(), b"\xef\xbb\xbfA\r\nB2");
    let copy = dir.0.join("copy.md");
    let next = files
        .save(Some(f.id), Some(saved.version), Some(&copy), "C\nD")
        .unwrap();
    assert_eq!(next.name, "copy.md");
    assert_eq!(fs::read(&path).unwrap(), b"\xef\xbb\xbfA\r\nB2");
    assert_eq!(fs::read(&copy).unwrap(), b"\xef\xbb\xbfC\r\nD");
    assert_eq!(fs::read_dir(&dir.0).unwrap().count(), 2);
}

#[test]
fn no_silent_overwrite() {
    let dir = Fixture::new();
    let path = dir.0.join("note.md");
    let files = Files::default();
    let f = files.save(None, None, Some(&path), "first").unwrap();
    fs::write(&path, "external").unwrap();
    assert_eq!(
        files
            .save(Some(f.id), Some(f.version), None, "edit")
            .unwrap_err(),
        Problem::Conflict {
            disk: Some("external".into())
        }
    );
    assert_eq!(fs::read_to_string(&path).unwrap(), "external");
    assert_eq!(
        files
            .save(None, None, Some(&path), "other tab")
            .unwrap_err(),
        Problem::Busy
    );
    fs::remove_file(&path).unwrap();
    assert_eq!(
        files
            .save(Some(f.id), Some(f.version), None, "edit")
            .unwrap_err(),
        Problem::Conflict { disk: None }
    );
    assert!(!path.exists());
}

#[test]
fn rejects_unsupported_or_oversize_data() {
    let dir = Fixture::new();
    let files = Files::default();
    let path = dir.0.join("invalid.md");
    assert_eq!(
        files
            .save(None, None, Some(&dir.0.join("wrong.exe")), "test")
            .unwrap_err(),
        Problem::Extension
    );
    for data in [b"\xff\xfe", b"\0a"] {
        fs::write(&path, data).unwrap();
        assert_eq!(files.open(&path).unwrap_err(), Problem::Format);
    }
    fs::write(&path, vec![0; LIMIT as usize + 1]).unwrap();
    assert_eq!(files.open(&path).unwrap_err(), Problem::TooLarge);
    assert_eq!(
        encode(b"a\r\n", &"\n".repeat(LIMIT as usize / 2 + 1)).unwrap_err(),
        Problem::TooLarge
    );
}
