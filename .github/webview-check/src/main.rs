/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

//! Whether the desktop app's page can reach its backend on this system. The system's webview gives the page its origin
//! and checks CORS, which no test of the backend alone shows. So this opens a page as the app does (Tauri's `tauri`
//! protocol, through the wry that Tauri uses) and has it call the backend as the app does: a GraphQL POST and a
//! graphql-ws socket. A request to a listener of its own shows the Origin header the webview really sends.

use std::borrow::Cow;
use std::fs::OpenOptions;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use std::{env, process, thread};

use serde_json::Value;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoop};
use tao::window::WindowBuilder;
use wry::http::{header::CONTENT_TYPE, Response};
use wry::WebViewBuilder;

const PAGE: &str = include_str!("page.html");

/// The page's address as Tauri gives it (`tauri_protocol_url` in tauri 2.11.5): wry serves a custom protocol from
/// `http://<name>.localhost` on Windows, and from `<name>://localhost` elsewhere.
const APP_URL: &str = if cfg!(windows) { "http://tauri.localhost" } else { "tauri://localhost" };

/// Where the app's page sends its requests (`graphqlBaseUrl` in the client).
const DEFAULT_BACKEND: &str = "http://localhost:8000/graphql";

/// Enough for a slow CI machine to load the page and make its three requests.
const TIMEOUT: Duration = Duration::from_secs(60);

/// Each request the listener got: its method and Origin header.
type Seen = Arc<Mutex<Vec<String>>>;

fn main() {
    let backend = env::var("BACKEND_URL").unwrap_or_else(|_| DEFAULT_BACKEND.into());
    let seen = Seen::default();
    let listener_port = start_origin_listener(seen.clone());

    thread::spawn(|| {
        thread::sleep(TIMEOUT);
        eprintln!("The page never reported back in {TIMEOUT:?}: it didn't load from {APP_URL}, or its script failed.");
        process::exit(2);
    });

    let event_loop = EventLoop::new();
    let window = WindowBuilder::new().with_title("Webview check").build(&event_loop).expect("a window");
    let builder = WebViewBuilder::new()
        .with_custom_protocol("tauri".into(), |_webview, _request| {
            Response::builder().header(CONTENT_TYPE, "text/html").body(Cow::Borrowed(PAGE.as_bytes())).unwrap()
        })
        .with_ipc_handler(move |request| report(request.body(), &seen))
        .with_url(format!("{APP_URL}/?listener={listener_port}&backend={backend}"));

    #[cfg(not(target_os = "linux"))]
    let _webview = builder.build(&window).expect("a webview");
    #[cfg(target_os = "linux")]
    let _webview = {
        use tao::platform::unix::WindowExtUnix;
        use wry::WebViewBuilderExtUnix;

        builder.build_gtk(window.default_vbox().expect("the window's box")).expect("a webview")
    };

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;

        if let Event::WindowEvent {event: WindowEvent::CloseRequested, ..} = event {
            *control_flow = ControlFlow::Exit;
        }
    });
}

/// Answers any request, letting the page read the reply whatever origin it sent, and records what it sent.
fn start_origin_listener(seen: Seen) -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    let port = listener.local_addr().expect("the listener's address").port();

    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            answer(stream, &seen);
        }
    });

    port
}

fn answer(mut stream: TcpStream, seen: &Seen) {
    let Some(head) = read_request(&mut stream) else { return };
    let method = head.split(' ').next().unwrap_or_default();
    let origin = header(&head, "origin");

    seen.lock().unwrap().push(format!("{method} {}", origin.as_deref().unwrap_or("(no Origin header)")));

    let allowed = origin.filter(|origin| !origin.is_empty()).unwrap_or_else(|| "*".into());
    let reply = format!(
        "HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: {allowed}\r\nAccess-Control-Allow-Methods: POST\r\n\
         Access-Control-Allow-Headers: content-type\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{{}}"
    );
    let _ = stream.write_all(reply.as_bytes());
}

/// The request's line and headers. Its body is read too: closing with it unread can reset the connection.
fn read_request(stream: &mut TcpStream) -> Option<String> {
    stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;

    let mut data = Vec::new();
    let mut chunk = [0u8; 4096];
    let end = loop {
        if let Some(end) = data.windows(4).position(|window| window == b"\r\n\r\n") {
            break end;
        }
        let read = stream.read(&mut chunk).ok().filter(|&read| read > 0)?;
        data.extend_from_slice(&chunk[..read]);
    };
    let head = String::from_utf8_lossy(&data[..end]).into_owned();
    let length: usize = header(&head, "content-length").and_then(|length| length.parse().ok()).unwrap_or(0);

    while data.len() < end + 4 + length {
        let read = stream.read(&mut chunk).ok().filter(|&read| read > 0)?;
        data.extend_from_slice(&chunk[..read]);
    }

    Some(head)
}

fn header(head: &str, name: &str) -> Option<String> {
    head.lines().skip(1).find_map(|line| {
        let (key, value) = line.split_once(':')?;

        key.trim().eq_ignore_ascii_case(name).then(|| value.trim().to_string())
    })
}

/// Prints what the page found, adds it to the GitHub job's summary, and exits: 0 when both of the app's requests worked.
fn report(body: &str, seen: &Seen) {
    let found: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let text = |key: &str| found[key].as_str().unwrap_or("(missing)").to_string();
    let (graphql, socket) = (text("graphql"), text("socket"));
    let works = graphql.starts_with("read 200") && socket.contains("connection_ack");
    let rows = [
        ("Page address", APP_URL.to_string()),
        ("The page's location.origin", text("origin")),
        ("Origin header sent (test listener)", seen.lock().unwrap().join("; ")),
        ("Request to the test listener", text("listener")),
        ("GraphQL POST to the backend", graphql),
        ("WebSocket to the backend", socket),
        ("Result", (if works { "works" } else { "FAILS" }).to_string()),
    ];

    for (name, value) in &rows {
        println!("{name}: {value}");
    }

    if let Ok(path) = env::var("GITHUB_STEP_SUMMARY") {
        let table: String = rows.iter().map(|(name, value)| format!("| {name} | {} |\n", value.replace('|', "\\|"))).collect();

        if let Ok(mut file) = OpenOptions::new().append(true).create(true).open(path) {
            let _ = write!(file, "| | |\n|---|---|\n{table}\n");
        }
    }

    process::exit(if works { 0 } else { 1 });
}
