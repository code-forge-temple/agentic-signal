# Server

The backend (`server/`) is a Deno program. It runs the work a browser can't do: scraping with Playwright, OAuth-protected APIs, Slack's Socket Mode, serial ports, the workflows folder on disk. It also relays outside apps' calls to the open app. The client reaches it over GraphQL: queries and mutations over HTTP, subscriptions over a WebSocket.

Back to the [overview](../ARCHITECTURE.md).

## Entry Point

`server/main.ts`:

- creates the GraphQL Yoga server from `graphql/schema.ts` (with GraphiQL at `/graphql`, and CORS for the app's origins, `APP_ORIGINS` in `utils/appOrigins.ts`: the dev server and the desktop app, `http://tauri.localhost` on Windows and `tauri://localhost` on macOS and Linux). It runs operations only from JSON POSTs (`utils/jsonPostsOnly.ts`): another POST gets 415, and a GET 405, unless it asks for GraphiQL's page (Yoga's own `shouldRenderGraphiQL`), which runs nothing. A web page can send a GET (an image) or POST a form or multipart body to any address without asking CORS, and Yoga would run the operation in it; queries act too (Form Interaction submits forms, Fetch Web Page loads pages, local ones included). Every client sends JSON POSTs, which another site can send only if CORS agrees. Every reply also forbids framing (`utils/denyFraming.ts`: `X-Frame-Options: DENY`, `frame-ancestors 'none'`), as GraphiQL's page sends what's run in it from the backend's own origin, and a site that framed it out of sight could get a click on its Run;
- serves port **8000** (`BACKEND_PORT`) with `Deno.serve`, sending every request through `webSocketManager.handleRequest`. WebSocket upgrades are handled there; everything else goes to Yoga. First, a request whose `Host` isn't `localhost`, a `*.localhost` name or an IP address gets a 403 (`utils/allowedHosts.ts`, what Vite's dev server allows by default): a page whose own domain is pointed at this computer (DNS rebinding) is the same origin in the browser's view, so CORS and the socket check let it through, but its `Host` is still that domain;
- starts the **commands listener** on port **8001** ([commands.md](commands.md));
- swallows unhandled promise rejections (logging them), so a stray background error can't take the backend down;
- first of all, starts every console line with the time (`utils/logTime.ts`), so `backend.log` shows when each thing happened.

Both ports bind `127.0.0.1` unless `AGENTIC_SIGNAL_HOST` is set (Docker sets `0.0.0.0`). `AGENTIC_SIGNAL_COMMANDS_HOST` sets port 8001's address on its own.

Permissions come from the Deno tasks in `deno.json`: net, read, write, env, run (the browser), sys and ffi. `deno task compile:*` builds the standalone backend binaries the desktop app ships ([build-and-release.md](build-and-release.md)).

## The GraphQL Schema

`graphql/schema-generator.ts` assembles the schema from three sources:

1. **Tools:** `server/tools/toolsRegistry.gen.ts`, generated from every `server/tools/<Name>/mod.ts`. A tool contributes `typeDefs`, `queryDefs` and a `resolver`.
2. **Nodes:** `server/nodes/nodesRegistry.gen.ts`, generated from every `server/nodes/<Name>/mod.ts`. A node may also contribute `mutationDefs` and `subscriptionDefs`.
3. **App modules**, wired by hand because they belong to no node or tool: `workflows/`, `commands/` and `browser/`.

`queryDefs` / `mutationDefs` / `subscriptionDefs` are field definitions, which the generator places inside `type Query { … }` and its siblings. `typeDefs` hold whole types. Resolvers are merged into one object. [nodes.md](nodes.md#the-backend-module) lists exactly what a module must export.

A module usually builds its GraphQL types from its TypeScript field lists with `utils/graphqlUtils.ts`'s `generateGraphQLType`, so the schema and the types in `types.ts` stay in step.

**Error messages:** `main.ts` gives Yoga a `maskError` that passes each error's own message on, so an error a resolver throws reaches the app and the node shows it; only terminal colour codes (Playwright's call logs have them) are taken out, and it keeps the field the error happened at. Yoga's own errors, such as a query the schema doesn't have, go out as they are, with their HTTP status: Yoga's exported `maskError` tells them apart. Yoga's default masking replaced every ordinary error's message with "Unexpected error.". A plain `throw new Error(message)` is enough.

## Subscriptions

Subscriptions don't go through Yoga. `ws/webSocketManager.ts` implements the `graphql-transport-ws` handshake (`connection_init`, `subscribe`, `complete`, `ping`) itself and dispatches each subscription to a registered factory:

```ts
webSocketManager.registerSubscriptionType("timerTrigger", (nodeId, handler) => timerService.subscribe(nodeId, handler));
```

- The subscription's root field (`timerTrigger`) selects the factory.
- By default a subscription is **node-scoped**: it must name a `nodeId`, and events go only to that node's subscribers.
- `registerSubscriptionType(type, factory, {nodeScoped: false})` registers an app-wide one, such as the outside commands' `commandRequests`.
- A client's `complete` really tears its subscription down.
- A factory also gets `{socket}`, the socket's number, and its teardown gets the reason: `"unsubscribed"` (the client's `complete`) or `"connection closed"`.
- A socket opens only for the app's origins, for a page connecting to the address it came from (its origin's host is the request's `Host`: the app opened from another computer or through a remapped Docker port, which the dev server passes on with that `Host`), or for a client without an origin (not a web page). CORS doesn't cover WebSockets, and any page could otherwise subscribe as the app, to outside commands for one (`isAllowedSocketOrigin`; others get a 403, logged as `WebSocket refused`).
- Each socket is logged as it opens (`WebSocket 3 opened (http://tauri.localhost)`: the origin tells the desktop app from a browser tab) and closes (`WebSocket 3 closed (code 1006)`). `commandRequests` logs on that socket when an app starts and stops listening for outside calls.

Modules register their factories in a `websocket.ts`, which `mod.ts` imports for its side effect.

## App Modules

| Module | What it does |
|--------|--------------|
| `workflows/` | The workflows folder: `AGENTIC_SIGNAL_WORKFLOWS_DIR`, else `~/.agentic-signal/workflows`, or the folder named in Settings. Lists, reads and saves `.json` files directly in it, never outside it. The desktop and web apps both use it, which is why the backend owns it. |
| `commands/` | The outside commands gateway: the HTTP listener on port 8001, tokens checked by SHA-256 hash, the `commandRequests` subscription the app listens on, and the mutation it answers with. It also keeps the "accept calls from the network" switch in `~/.agentic-signal/settings.json`. See [commands.md](commands.md). |
| `browser/` | Finds Chrome's executable when Settings leaves the browser path empty. |

## Node and Tool Modules

| Module | Backend work |
|--------|--------------|
| `nodes/TimerNode` | Interval and scheduled timers; ticks go out on the `timerTrigger` subscription. |
| `nodes/ApiRequestNode` | API Request's GET and POST requests, sent from here so CORS doesn't apply, with the reply parsed (JSON, text, CSV or tab-separated, XML). A mutation, not a query: a query also runs from a plain GET link, which any web page can make. Local addresses are refused unless their origin comes in `allowedLocalOrigins`: names are judged by every address DNS gives (one DNS doesn't know counts as local; a lookup that fails throws, rather than call every name local), and each redirect is checked again. Plain HTTP then goes to the address that was checked (a Deno client with a `tcp` proxy; the URL's name stays the Host), so DNS can't give fetch a local one in between (DNS rebinding); HTTPS needs none, as a machine at another address can't show the name's certificate, and behind an `HTTP_PROXY` the proxy looks the name up. A reply through an allowed local origin names it (`localOrigin`). A POST is retried after a 429 only, other requests after a 429 or 503. Time limits: 30 s per attempt for the server to start answering, one 5-minute deadline for the whole request (retries, redirects, reading the reply); a Retry-After over 10 s ends the request at once, its error naming the wait; an empty POST body counts as none. A redirect to another origin keeps only the `Accept` and `Content-Type` headers, and a 307/308 that would repeat the body there isn't followed. An empty reply is `null` (no rows for CSV, empty text for text), and a 404 counts as one when the node asks for it (`notFoundIsEmpty`: PubChem and openFDA answer an unknown name that way). |
| `nodes/HttpNode`, `nodes/JobSearchNode` | Pages rendered with a real browser, job searches. |
| `nodes/RagNode` | Chunking, embedding (through Ollama) and Weaviate ingestion / retrieval. |
| `nodes/SlackInputNode`, `SlackOutputNode`, `SmsNode` (PRO) | Slack Socket Mode listeners and messages, SMS over a serial modem. |
| `tools/*` | Brave and DuckDuckGo search, Web Page to Markdown, Form Interaction (Playwright), Date/Time Now, Gmail / Drive / Calendar. |

**The browser.** Fetch Web Page, DuckDuckGo Search and Web Page to Markdown open Chrome through `utils/browserUtils.ts`'s `launchBrowser`; Form Interaction keeps its own sessions (`tools/FormInteractionTool/utils/sessionManager.ts`). Both run a visible Chrome (`headless: false`), which sites block less, and both open its page with `newMinimizedPage`:

- **Created minimized:** the page is made through CDP (`Target.createTarget` with `windowState: "minimized"`) in a context without a viewport, so the window waits in the taskbar instead of jumping in front. Minimizing a normal window afterwards would still take the focus for about a second.
- **Created off-screen:** Chrome still shows the new window for a moment before minimizing it, holding the focus for about 0.1 s. So it's made at `-32000, -32000`, where that moment is out of sight. Restored from the taskbar, it would come back there, so `bringOnScreenWhenRestored` checks the window every 500 ms and moves a restored one to `80, 80`.
- **If Chrome refuses,** it falls back to a normal window.
- **Size pages with `setPageSize`** (a CDP device-metrics override, kept attached), never `page.setViewportSize`. In a visible browser, Playwright's call also resizes the window, which would restore it.
- **Kept drawing:** a minimized window draws about one frame a second, and Playwright waits for two frames before each click, check or hover (about 2 s each). `keepDrawing` runs a tiny screencast (64×64, frames dropped), which makes Chrome draw as if the window were shown: about 50 frames a second, clicks back to tens of milliseconds. It survives navigations. Timers, loading, IntersectionObserver and page visibility behave as usual either way; Playwright's default flags turn off background throttling.

`shared/types.gen.ts` re-exports every module's `types.ts`, so the client imports the same types (`@shared/types.gen`). A node whose type string lives in its server `types.ts` re-exports it as its client `NODE_TYPE`.

## Tests

`deno task test` runs `deno test` over `server/`. Tests sit next to the code (`service.test.ts`, `listener.test.ts`). The root `bun run test` runs them, followed by the client's tests.
