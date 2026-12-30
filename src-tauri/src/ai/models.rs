use super::{credentials, endpoint, Client, Duration, Result, Url, Value, NET};
use std::collections::HashSet;
const FORMAT: &str = "无法识别模型列表，请检查 API 地址及 OpenAI 兼容性";
const PAGING: &str = "未能完整获取模型列表，请检查服务的分页格式";
fn models_url(chat: &Url) -> Result<Url> {
    let base = chat
        .as_str()
        .trim_end_matches('/')
        .strip_suffix("/chat/completions")
        .ok_or("请输入 API 基础地址或完整的 Chat Completions 地址")?;
    Url::parse(&format!("{base}/models")).map_err(|_| FORMAT)
}
fn page(data: &Value) -> Result<(Vec<String>, Option<String>)> {
    let rows = data
        .get("data")
        .or_else(|| data.get("models"))
        .unwrap_or(data)
        .as_array()
        .ok_or(FORMAT)?;
    let mut ids = Vec::new();
    for row in rows {
        let id = row
            .get("id")
            .or_else(|| row.get("name"))
            .unwrap_or(row)
            .as_str()
            .ok_or(FORMAT)?
            .trim();
        if !id.is_empty() {
            ids.push(id.to_owned())
        }
    }
    let next = if data["has_more"] == true {
        Some(
            data["last_id"]
                .as_str()
                .or_else(|| ids.last().map(String::as_str))
                .ok_or(PAGING)?
                .to_owned(),
        )
    } else {
        None
    };
    Ok((ids, next))
}
#[tauri::command]
pub async fn ai_models(address: String, key: Option<String>) -> Result<Vec<String>> {
    let chat = endpoint(&address)?;
    let url = models_url(&chat)?;
    let supplied = key.map(|k| k.trim().to_owned()).filter(|k| !k.is_empty());
    let token = match &supplied {
        Some(k) => Some(k.clone()),
        None => credentials::read(chat.as_str())?,
    };
    let client = Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| NET)?;
    let mut ids = Vec::new();
    let mut seen = HashSet::new();
    let mut cursors = HashSet::new();
    let mut cursor: Option<String> = None;
    let mut remaining = 8_000_000usize;
    loop {
        let mut req = client.get(url.clone()).header("Accept", "application/json");
        if let Some(ref k) = token {
            req = req.bearer_auth(k)
        }
        if let Some(ref after) = cursor {
            req = req.query(&[("after", after)])
        }
        let mut response = req.send().await.map_err(|_| NET)?;
        match response.status().as_u16() {
            200 => (),
            401 | 403 => return Err("认证失败，请检查该平台的 API Key 和访问权限"),
            404 | 405 => return Err("接口不支持获取模型，请检查版本路径或手动添加模型"),
            429 => return Err("请求过于频繁，请稍后再试"),
            _ => return Err("模型服务返回错误，请核对 API 地址或稍后重试"),
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| NET)? {
            remaining = remaining.checked_sub(chunk.len()).ok_or("模型列表过大")?;
            bytes.extend_from_slice(&chunk);
        }
        let (items, next) = page(&serde_json::from_slice(&bytes).map_err(|_| FORMAT)?)?;
        ids.extend(items.into_iter().filter(|id| seen.insert(id.clone())));
        let Some(after) = next else { break };
        if !cursors.insert(after.clone()) || cursors.len() >= 100 {
            return Err(PAGING);
        }
        cursor = Some(after)
    }
    if let Some(k) = supplied {
        credentials::update(chat.as_str(), Some(k))?
    }
    Ok(ids)
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn endpoint_paths() {
        for base in [
            "https://api.deepseek.com",
            "https://example.org/custom/v1",
            "http://localhost:11434/v1",
        ] {
            let chat = endpoint(&format!("{base}/chat/completions")).unwrap();
            assert_eq!(
                models_url(&chat).unwrap().as_str(),
                format!("{base}/models")
            );
        }
        assert!(models_url(&endpoint("https://example.org/not-chat").unwrap()).is_err());
    }
    #[test]
    fn handles_model_lists() {
        assert_eq!(
            page(&json!({"data":[{"id":"a"},{"id":"b"}],"has_more":true})).unwrap(),
            (vec!["a".into(), "b".into()], Some("b".into()))
        );
        assert_eq!(
            page(&json!({"models":[{"name":"abc"}]})).unwrap().0,
            vec!["abc"]
        );
        assert!(page(&json!({"error":"auth"})).is_err());
        assert!(page(&json!({"data":[],"has_more":true})).is_err());
    }
}
