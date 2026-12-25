//! Kleiner MCP-Server für Claude Code, nur auf diesem PC und nur mit Einmal-Kennwort.
use std::net::Ipv4Addr;
use std::sync::Arc;

use axum::extract::{DefaultBodyLimit, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router};
use serde_json::{Value, json};
use tokio_util::sync::CancellationToken;

use super::{Agent, definitions};
use crate::error::{Error, Result};

struct Mcp {
    agent: Arc<Agent>,
    token: String,
}

pub struct Endpoint {
    pub url: String,
    pub token: String,
    stop: CancellationToken,
}

impl Drop for Endpoint {
    fn drop(&mut self) {
        self.stop.cancel();
    }
}

pub async fn serve(agent: Arc<Agent>) -> Result<Endpoint> {
    let listener = tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await?;
    let url = format!("http://{}/mcp", listener.local_addr()?);
    let token = uuid::Uuid::new_v4().to_string();
    let stop = CancellationToken::new();
    let state = Arc::new(Mcp {
        agent,
        token: format!("Bearer {token}"),
    });
    let router = Router::new()
        .route("/mcp", post(handle))
        .layer(DefaultBodyLimit::max(16 << 20))
        .with_state(state);
    let stopped = stop.clone();
    tokio::spawn(async move {
        tokio::select! {
            _ = axum::serve(listener, router) => {}
            () = stopped.cancelled() => {}
        }
    });
    Ok(Endpoint { url, token, stop })
}

async fn handle(
    State(mcp): State<Arc<Mcp>>,
    headers: HeaderMap,
    Json(message): Json<Value>,
) -> Response {
    // Ohne diese Prüfung könnte jede Webseite im Browser Werkzeuge aufrufen.
    let known = headers
        .get(header::AUTHORIZATION)
        .is_some_and(|value| value.as_bytes() == mcp.token.as_bytes());
    if !known {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    // Benachrichtigungen haben keine id und brauchen keine Antwort.
    let Some(id) = message.get("id").cloned() else {
        return StatusCode::ACCEPTED.into_response();
    };
    let params = &message["params"];
    let result = match message["method"].as_str().unwrap_or_default() {
        "initialize" => json!({
            "protocolVersion": params["protocolVersion"].as_str().unwrap_or("2025-06-18"),
            "capabilities": { "tools": {} },
            "serverInfo": { "name": "blockforge", "version": env!("CARGO_PKG_VERSION") },
        }),
        "ping" => json!({}),
        "tools/list" => list(),
        "tools/call" => {
            let name = params["name"].as_str().unwrap_or_default();
            call(&mcp.agent, name, params["arguments"].clone()).await
        }
        _ => {
            let error = json!({ "code": -32601, "message": "Unbekannte Methode" });
            return Json(json!({ "jsonrpc": "2.0", "id": id, "error": error })).into_response();
        }
    };
    Json(json!({ "jsonrpc": "2.0", "id": id, "result": result })).into_response()
}

fn list() -> Value {
    let mut tools = json!(definitions(true));
    if let Some(tools) = tools.as_array_mut() {
        tools.push(json!({
            "name": "approve",
            "description": "Fragt den Nutzer um Erlaubnis. Nur für Claude Code selbst.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "tool_name": { "type": "string" },
                    "input": { "type": "object" },
                    "tool_use_id": { "type": "string" },
                },
                "required": ["tool_name", "input"],
            },
        }));
    }
    json!({ "tools": tools })
}

async fn call(agent: &Agent, name: &str, args: Value) -> Value {
    match agent.call(name, args).await {
        Ok(output) => {
            let mut content = vec![json!({ "type": "text", "text": output.text })];
            if let Some(data) = output.image {
                content.push(json!({ "type": "image", "data": data, "mimeType": "image/png" }));
            }
            json!({ "content": content })
        }
        Err(Error { message, .. }) => json!({
            "content": [{ "type": "text", "text": message }],
            "isError": true,
        }),
    }
}
