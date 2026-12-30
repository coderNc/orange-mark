mod credentials;
mod models;
pub use models::*;
use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::HashMap, sync::Mutex, time::Duration};
use tauri::ipc::Channel;
use tokio::sync::oneshot;
type Result<T> = std::result::Result<T, &'static str>;
const INVALID: &str = "请填写完整的 HTTPS 对话接口，本机可使用 HTTP";
const BAD: &str = "未收到完整的对话流，请检查接口是否支持 Chat Completions 流式输出";
const NET: &str = "连接失败或请求超时，请检查服务地址和网络";
fn endpoint(input: &str) -> Result<Url> {
    let url = Url::parse(input).map_err(|_| INVALID)?;
    if input.len() > 512
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || !(url.scheme() == "https"
            || url.scheme() == "http"
                && matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]")))
    {
        return Err(INVALID);
    }
    Ok(url)
}
#[tauri::command]
pub fn ai_has_key(address: String) -> Result<bool> {
    Ok(credentials::read(endpoint(&address)?.as_str())?.is_some())
}
#[tauri::command]
pub fn ai_key(address: String, key: Option<String>) -> Result<()> {
    credentials::update(endpoint(&address)?.as_str(), key)
}
#[derive(Default)]
pub struct Jobs(Mutex<HashMap<String, oneshot::Sender<()>>>);
#[tauri::command]
pub fn ai_cancel(id: String, jobs: tauri::State<'_, Jobs>) {
    if let Ok(mut map) = jobs.0.lock() {
        if let Some(tx) = map.remove(&id) {
            let _ = tx.send(());
        }
    }
}
#[derive(Deserialize, Serialize)]
pub struct Message {
    role: String,
    content: String,
}
#[derive(Deserialize)]
pub struct Request {
    id: String,
    address: String,
    model: String,
    messages: Vec<Message>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    delta: String,
    done: bool,
}
#[derive(Default)]
struct Stream {
    pending: Vec<u8>,
    size: usize,
    output: usize,
}
impl Stream {
    fn push(&mut self, chunk: &[u8], mut emit: impl FnMut(String) -> Result<()>) -> Result<bool> {
        self.size += chunk.len();
        if self.size > 4_000_000 {
            return Err("响应过大，已停止");
        }
        self.pending.extend_from_slice(chunk);
        let mut start = 0;
        let mut text = String::new();
        let mut done = false;
        while let Some(length) = self.pending[start..].iter().position(|b| *b == b'\n') {
            let line = std::str::from_utf8(&self.pending[start..start + length])
                .map_err(|_| BAD)?
                .trim();
            start += length + 1;
            let Some(data) = line.strip_prefix("data:").map(str::trim) else {
                continue;
            };
            if data == "[DONE]" {
                done = true;
                break;
            }
            if data.is_empty() {
                continue;
            }
            let value: Value = serde_json::from_str(data).map_err(|_| BAD)?;
            if value.get("error").is_some() {
                return Err(BAD);
            }
            let choice = &value["choices"][0];
            if let Some(s) = choice["delta"]["content"].as_str() {
                text.push_str(s)
            }
            if let Some(reason) = choice["finish_reason"].as_str() {
                if reason != "stop" {
                    return Err("生成被截断或服务拒绝了请求，请缩短输入后重试");
                }
                done = true;
                break;
            }
        }
        self.pending.drain(..start);
        self.output += text.len();
        if self.output > 500_000 {
            return Err("输出过长，已停止");
        }
        if !text.is_empty() {
            emit(text)?
        }
        if done && self.output == 0 {
            return Err(BAD);
        }
        Ok(done)
    }
}
async fn generate(request: &Request, channel: &Channel<Event>) -> Result<()> {
    let url = endpoint(&request.address)?;
    if request.model.trim().is_empty()
        || request.model.len() > 200
        || request.messages.len() > 24
        || request
            .messages
            .iter()
            .map(|m| m.content.len())
            .sum::<usize>()
            > 240000
    {
        return Err("模型为空或输入过长，请缩小选区或清空会话");
    }
    let client = Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(180))
        .connect_timeout(Duration::from_secs(15))
        .build()
        .map_err(|_| NET)?;
    let key = credentials::read(url.as_str())?;
    let mut req = client
        .post(url)
        .json(&json!({"model":request.model,"messages":request.messages,"stream":true}));
    if let Some(token) = key {
        req = req.bearer_auth(token)
    }
    let mut response = req.send().await.map_err(|_| NET)?;
    match response.status().as_u16() {
        200 => (),
        401 | 403 => return Err("授权失败，请检查当前接口的 API Key"),
        429 => return Err("请求频率或额度超限，请稍后再试"),
        _ => return Err("模型服务返回错误，请核对地址与模型名称"),
    }
    let mut stream = Stream::default();
    while let Some(bytes) = response.chunk().await.map_err(|_| NET)? {
        if stream.push(&bytes, |delta| {
            channel.send(Event { delta, done: false }).map_err(|_| BAD)
        })? {
            return channel
                .send(Event {
                    delta: String::new(),
                    done: true,
                })
                .map_err(|_| BAD);
        }
    }
    Err(BAD)
}
#[tauri::command]
pub async fn ai_chat(
    request: Request,
    channel: Channel<Event>,
    jobs: tauri::State<'_, Jobs>,
) -> Result<()> {
    let (tx, rx) = oneshot::channel();
    let busy = "已有请求正在处理";
    {
        let mut jobs = jobs.0.lock().map_err(|_| busy)?;
        if jobs.contains_key(&request.id) || jobs.len() >= 4 {
            return Err(busy);
        }
        jobs.insert(request.id.clone(), tx);
    }
    let result = tokio::select! {_ = rx=>Err("已停止"), result=generate(&request,&channel)=>result};
    jobs.0.lock().map_err(|_| busy)?.remove(&request.id);
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn addresses() {
        for x in [
            "http://example.org",
            "https://a:b@localhost",
            "file:///a",
            "https://example.org/?token=x",
            "https://example.org/#test",
        ] {
            assert!(endpoint(x).is_err())
        }
        assert!(endpoint("http://127.0.0.1:7700/api").is_ok());
        assert!(endpoint("https://example.org/v1/chat/completions").is_ok());
    }
    #[test]
    fn split_unicode() {
        let data=":ping\r\ndata: {\"choices\":[{\"delta\":{\"content\":\"橘子\"}}]}\r\n\r\ndata: [DONE]\n";
        let mut stream = Stream::default();
        let mut out = String::new();
        let mut done = false;
        for byte in data.bytes() {
            done = stream
                .push(&[byte], |text| {
                    out.push_str(&text);
                    Ok(())
                })
                .unwrap();
        }
        assert!(done);
        assert_eq!(out, "橘子")
    }
    #[test]
    fn bad_stream() {
        for data in [
            "data: [DONE]\n",
            "data: broken\n",
            "data: {\"choices\":[{\"finish_reason\":\"length\"}]}\n",
        ] {
            assert!(Stream::default().push(data.as_bytes(), |_| Ok(())).is_err())
        }
    }
}
