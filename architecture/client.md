# Client

The client is a React 19 app built with Vite (`client/`). It renders the canvas with React Flow (`@xyflow/react`) and the UI with MUI in a dark theme, and it **runs the workflows**: execution lives in the node components, not on the server.

Back to the [overview](../ARCHITECTURE.md).

## The App Shell

`client/src/main.tsx` mounts `App` (`components/App/App.tsx`), which renders everything below inside **`.app-workspace`** (`App.scss`): the window less the column a docked AI Buddy panel takes. Its left and right are the `--ai-buddy-column-left/right` variables the panel sets ([ai-buddy.md](ai-buddy.md#docking)), so the canvas shrinks and the docks, layer switcher and version tag move with it. It's a CSS container: the docks' cap (`max-width` in `%`) and their stacking breakpoint (768px, a `@container` query) follow the workspace's width, not the window's. `BaseDialog`'s root and the bottom-left snackbars (`app-snackbars`, set in `main.tsx`) keep out of the same column; the snackbars slide up from the bottom, since from the window's left edge they would cross a panel docked there. `useFitViewOnLoad` follows the docks' height with a ResizeObserver, so the fit view padding is right after they stack.

- **The docks** (`components/Dock/`):
  - the AI Buddy button (`AIAssistantDock`);
  - the actions dock (`ActionsDock`): Settings, docs, Save, Save to Workflows Folder, Clear, Load;
  - the nodes dock (`NodesDock`): one item per node descriptor, dragged onto the canvas.
- **One `WorkflowLayer` per layer**, each inside its own `ReactFlowProvider` and `ErrorBoundary`.
- **The `LayerSwitcher`**, on the right edge.
- **`useOutsideCommands()`**, mounted once, which relays outside apps' calls to the layers ([commands.md](commands.md)).
- **The `VersionTag`** in the top right corner (`components/App/components/VersionTag/`). When the update check is on, `useUpdateCheck` asks GitHub's `releases/latest` once per start (`services/updateCheck.ts`). If that version is newer, the tag turns green and links to the release page, and a notice says so once per version (`agentic-signal.updateNotified`). The tag keeps its size, since the dock leaves fixed room for it. Nothing installs. A release build (`__RELEASE_BUILD__`, true when Vite runs under GitHub Actions) offers **Download**. Any build made from the code (the web app, Docker, a self-built desktop app, PRO builds) says to pull the latest code and build again, and links to the release only for what's new.

The docks live outside the layers and act on the shown one through `getActiveLayerApi()`, which returns a `WorkflowLayerApi`: `save`, `clear`, `loadWorkflowFromJson`, `replaceWorkflow`, `getWorkflowJson`, `hasNodes`.

## Layers

`context/LayersContext.tsx` holds the list of layers, the shown one, and add / delete / rename. Two kinds exist (`LAYER_KIND`):

- **User layers**, created by the user, named `Layer N` by default.
- **The AI Buddy layer** (`AI_LAYER`): always first, never deleted or renamed, read-only to the user. The chat runs commands on it.

**Every layer stays mounted.** A hidden one only gets the `workflow-layer-hidden` class, so its timers, listeners and running nodes keep working. React Flow binds its keyboard shortcuts per canvas on the whole document, so `WorkflowLayer` disables them on hidden layers.

`context/WorkflowLayerContext.ts` tells every component which layer it renders in: `{isActive, layerId, isAiLayer}`. Context passes through portals, so a node's dialogs know it too. Nodes use `layerId` to report to the `CommandRouter`.

## The Workflow Engine

Each `WorkflowLayer` uses `hooks/useWorkflow.ts`, which holds the layer's `nodes` and `edges` (React Flow state) and gives every node's `data` three callbacks. How each one changes the nodes is in `utils/workflowNodes.ts`, as pure functions with their own tests:

| Callback | What it does |
|----------|--------------|
| `onConfigChange(id, partialData)` | Merges settings into the node's `data`, checked by the descriptor's `assertion`. |
| `onResultUpdate(id, envelope?)` | Hands the node's output to every node downstream: it becomes their `data.input`. `undefined` clears it. |
| `onFeedbackSend(id, feedback)` | Sends feedback upstream to the LLM node that produced this node's input (validation loops). |

Data moves in **envelopes** (`types/workflow.ts`): `{payload, toolsPayload?, timerTrigger?}`. The framework never looks inside `payload`. The **Async Data Aggregator** is the one exception to "the latest input replaces the last": it collects one input per source node.

A node reacts to new input in its own component, usually with `useRunOnInputChange` (`hooks/useRunOnTriggerChange.ts`). That hook clears the node's error and output, then runs the node when its input changes. A Timer trigger arrives as an input of its own, which this hook skips: a node with a timer port runs on it through `hooks/useTimerTrigger.ts`, once. `BaseNode/utils.ts`'s `runTask` wraps a run: it marks the node as running, which animates its outgoing edges, and always clears the running state afterwards.

### Ports and Edges

A descriptor's `metadata.ports` declares which connectors a node has (`NodePorts`, `nodes/types.ts`):

| Port | Carries |
|------|---------|
| `flow` | Envelopes between nodes. Its `inputSchema` / `outputSchema` describe them (used by the AI Buddy prompt and the docs). |
| `trigger` | A Timer node's tick, which starts the node's run. |
| `context` | A RAG node's handler, plugged into an LLM node. The LLM node gives it the whole user message and sends the model its findings and the message without the text files (`withoutFileBlocks` in `@shared/utils`, the same rule the RAG server ingests by), in single calls and orchestration alike. It is orchestrated only with a model that calls tools, and there it is also a tool, `searchDocuments` (`ragSearchTool` in `LlmProcessNode/utils/connections.ts`), which sends a query alone, so it stores nothing: see [tools.md](tools.md). |
| `tool` | An AI Tool node's handler and schema, plugged into an LLM node. |

`BaseNode` draws the handles and checks connections while dragging (`nodes/BaseNode/connections.ts`). `components/App/utils/workflowUtils.ts` checks a loaded file's edges against the same rules (`getExpectedEdgeHandle`, `assertValidWorkflowEdges`).

### Node Components

Every node renders `BaseNode` (`nodes/BaseNode/`): the icon, title, ports, and header buttons (settings, logs, output, run). `BaseNode` holds no state of its own.

Nodes with an error log render `MonitoredNode` (`nodes/MonitoredNode/`) instead, passing `error`. It owns the logs button and `LogsDialog`, and reports each new error to the `CommandRouter` for the node's layer, so a node's failure fails the command that layer is serving.

## Saving and Loading

`WorkflowLayer.tsx` only wires the pieces together. The logic is in its `utils/` (pure, with tests) and `hooks/` folders.

**Loading** (`parseWorkflowJson` in `WorkflowLayer/utils/parseWorkflow.ts`):

- positions are filled in where a file (often an LLM's) leaves them out;
- each node's data runs through its descriptor's `migrate` and then its `assertion`;
- the descriptor's default title is used, and an AI Tool node takes its tool's schema, title and default settings;
- edges are validated;
- every node and edge gets a fresh id.

A load into a non-empty layer asks Replace / Add to Existing / Add to New Layer (`hooks/useWorkflowLoading.ts`). Add to Existing puts the loaded workflow under the current one, left sides lined up (`utils/mergeWorkflow.ts`). A layer still named `Layer N` takes the file's name. `replaceWorkflow` skips the question; the AI Buddy uses it.

**Saving** (`workflowToJson` in `utils/workflowFile.ts`): copies each node's data through JSON, which drops the injected callbacks, deletes the node's `data.toSanitize` paths (inputs, tokens, API keys), then drops `toSanitize` itself. The rest of each node is kept as React Flow holds it. The web app downloads the file. The desktop app and **Save to Workflows Folder** write it to the backend-owned workflows folder (`services/workflowsService.ts`).

Workflows are **not** kept across a reload: layers live in memory.

## Settings and App State

| State | Where | Persisted |
|-------|-------|-----------|
| Ollama host, browser path, workflows folder, the update check | `context/SettingsContext.tsx`; the storage in `context/settingsStorage.ts`, also for code outside React and for Clear App Data | `localStorage` keys `ollamaHost`, `browserPath`, `workflowsFolder`, `checkForUpdates` |
| Whether the desktop app starts maximized | `services/windowSettings.ts`, through Tauri commands: the Rust side reads it before the window opens ([build-and-release.md](build-and-release.md#the-desktop-app-tauri)) | `window.json` in the app's config folder |
| Global key/value store (selected model, model settings, outside connections, whether the layer switcher is open, whether the AI Buddy's tip is closed, the side the AI Buddy docks on, shared secrets for the session, ...) | `stores/globalConfig.ts` (zustand) | Only keys written with `persist: true`, under `agentic-signal.globalData.<key>`; kept in sync across tabs |
| Saved credentials and outside connections' tokens | `stores/vault.ts` | Encrypted, in the `agentic-signal.vault` entry ([credentials.md](credentials.md#the-vault)) |
| The Ollama host's models, one list for the app: Settings, the AI Buddy chat, the LLM and RAG nodes read it through `hooks/useFetchModels.ts`, so a fetch by any of them (Settings after a pull or delete) updates all; cleared when the host changes. A node with a model asks for it when it appears (`useModelMissing`, once per host), so a workflow just loaded shows a model Ollama doesn't have: its settings button turns red and `ModelSelect` keeps the model, marked not installed. It also keeps each model's size and capabilities (`modelDetails`, for the AI Buddy's models prompt), with `vision` added after each fetch where the list leaves it out but Ollama's `show` says it (`correctVision`, answers kept per host and model by `modelReadsImages`). Each field shows the models fit for its use (`useFetchModels({use})`, `modelNames`): no `embedding` model in the chat or an LLM node, only those in a RAG node, all in Settings. The list's `embedding` agrees with `show`, so it needs no correction | `stores/ollamaModels.ts` | No, fetched again after a reload |

Settings (`ActionsDock/components/Settings/`) has five tabs: General, Ollama, Workflows, Credentials, Vault. **Clear App Data** removes every persisted setting, every global key and the vault, then reloads.

## Talking to the Backend

| Module | Use |
|--------|-----|
| `utils/graphqlRequest.ts` | `graphqlRequest<T>(query, variables)`: one GraphQL POST, typed result, errors thrown with GraphQL's messages. |
| `services/graphQLSocketManager.ts` | One shared `graphql-ws` client for subscriptions (Timer ticks, Slack events, outside command requests). It connects to the page's own host at `/graphql`; Vite proxies HTTP and WebSocket to the backend, so the app also works from another computer. It keeps reconnecting for as long as the backend is away, on a refused connection too (graphql-ws's default gives up on one at once), waiting 1, 2, 4, then 5 s: the desktop app opens its window before its backend listens. |
| `services/llm/llmService.ts` | `LlmService`, the entry point for every model call (chat, streaming, tool calls, model management), straight from the browser. It answers in the app's own shapes and passes the server's work to a provider (`services/llm/llmProvider.ts`): Ollama's, through `ollama-js`, is `services/llm/providers/ollama/`. What isn't the server's works with any provider: the tool loop (`services/llm/toolLoop.ts`), recovering tool calls a model wrote as text, building a streamed reply. A request with an `AbortSignal` gets a client of its own, so cancelling it never cancels other streams. |

Pages served over plain HTTP on a network address lack `crypto.subtle`, `crypto.randomUUID` and `navigator.clipboard`. `@noble/hashes` and `@noble/ciphers` (SHA-256, and the vault's PBKDF2 and AES-GCM), uuid's v4 and `utils/clipboard.ts` provide fallbacks.

## Rendering Notes

- **`MarkdownRenderer`** renders chat replies and payloads. Code is highlighted with Prism through CSS classes (`prismOneDark.scss`, `useInlineStyles={false}`): inline styles cost a full theme scan per token. A block shows as plain text at once and is coloured in the background (`useDeferredValue`); blocks over 20,000 characters stay plain. The `components` map and the code-block callbacks are stable (a static map plus a context), because a new map remounts and re-highlights every block. With `math` (the AI Buddy chat and its thinking fold), LaTeX is drawn by KaTeX (`remark-math` + `rehype-katex`). KaTeX is large, so `mathPlugins.ts` loads the first time a renderer has `math` on (`useMathPlugins`); until then the text shows without formulas, rather than a spinner. `markdownWithMath` (`mathText.ts`) prepares the text first: `\( \)` and `\[ \]` become dollar signs, and a `$` that can't open or close math under Pandoc's rule is escaped, since `remark-math` alone reads "from $5 to $10" as a formula. A `$$` needs a closing one in its paragraph, or it's escaped too: `remark-math` reads an unclosed `$$` at a line's start as math to the end of the reply. A pair over several lines gets each `$$` on a line of its own, keeping a quote's `>` and a list's indent: `remark-math` takes a `$$` that starts a line for a block's opening and ends the block only at a line holding just `$$`. Text without `$`, `\(` or `\[` is left as it is, without the extra parse. Code, HTML and link addresses are left alone: a parse of the text with `remark-parse` and `remark-gfm` (no math) says where they are, in whatever form they're written. Escaped brackets around numbers or words (`\[1\]`, `\[sic\]`, `\[Smith 2020\]`) stay brackets; a LaTeX sign, an operator or only one-letter names (`\[x\]`, `\[a - b\]`) make them math. Payloads, logs and file previews stay without math, as their data can carry prices.
- **Long-lived lists** (the chat log) render memoized items with stable callbacks (`hooks/useLatestValue.ts`).
- **`LineChart`** (`components/LineChart/`) is the Display Chart node's chart, drawn alike in its dialog and in the AI Buddy's replies ([ai-buddy.md](ai-buddy.md#charts)): react-chartjs-2's `Line`, with Chart.js registered once there. It's styled for dark backgrounds: light labels, legend and title, and a faint light grid. `toLineData` (`lineData.ts`) turns any of the node's input formats into Chart.js data, giving lines without a colour their own (`lineColor`). Their hues are spread evenly round the colour wheel by how many lines there are, starting from a blue, so no two look alike and a chart draws the same each time. They're always light enough for a dark background, and each line, its points and its legend box share one colour. With `hideCrowdedPoints` (the AI Buddy's charts; the node's maximizable dialog leaves it off), a point gets its dot only with 8px of the chart's width to itself. That's `roomyPointRadius` (`chartOptions.ts`, with the rest of the options), a scriptable option Chart.js works out each time it draws, a resize too; the data stays whole. The tooltip then goes to the point nearest the pointer (`intersect: false`), since there's no dot to touch. The chart's box (`.line-chart`) is in `DRAG_CANCEL_SELECTOR`, so a click on a legend entry in the chat hides that line instead of dragging the panel. `ChartFrame` lays it out as a card (`CardFrame`), with a chip per line that hides or shows it, for the AI Buddy's chart cards and the node's output dialog (`ChartLargeView`), so the two look alike.
- **`StructureViewer`** (`components/StructureViewer/`) is the 3D viewer of the Display 3D Structure node and of the AI Buddy's structure cards ([ai-buddy.md](ai-buddy.md#structures)): the data, the downloads, 3Dmol.js and the large view. Both lay it out with **`CardFrame`** (`components/CardFrame/`), the AI Buddy's card layout: the picture on top, then the title, a legend and the source.
- **The PDF reader** (`services/pdf/`) turns a PDF into its pages' text and pictures, in the page, for the PDF Reader node. Known gap: pdf.js doesn't say which text is on a hidden layer, so it's read too. `readPdf` is its entry point; `types.ts` imports nothing, as the docs' schema generator loads it outside Vite.
  - `pdfLibrary.ts` loads pdf.js with the first PDF. It starts pdf.js's worker and fetches its data files itself: on a `tauri://` page pdf.js would go through a `blob:` address and XHR.
  - `plugins/pdfjsData.ts` ships those data files (character maps, fonts, the decoders of scans) under `/pdfjs/`. **Without them a page is drawn blank and pdf.js reports success**: after an update of `pdfjs-dist`, read a JBIG2 and a JPEG 2000 scan. The Liberation fonts stay out, as they're under the GPL.
  - `pagePicture.ts` draws with the `print` intent: the default one waits for the window to redraw, which a hidden window doesn't. It uses pdf.js's build for older browsers, which still targets Safari 18; on an older one only this node fails.
  - `pageDrawing.ts` works out from pdf.js's list of drawing steps how much of a page its images cover, fax-style scans (masks) included, so a page is drawn only when its picture is needed.
  - `annotations.ts` reads what isn't in the page's own text: form values and text typed on with a viewer's tool. Those a viewer hides are left out. In Automatic, a page with anything added to it (`hasAdditions`) also comes as a picture, as only that shows what the addition belongs to. `printAsShown` and `layersAsShown` (`layers.ts`) have the picture show what a viewer shows, not what a printer prints.
  - A PDF is closed before its worker ends: only the worker's answer makes pdf.js take the PDF's fonts off the page.
  - The node (`PdfReaderNode/pdfPages.ts`) writes the pages as Data Source writes attached files, so every reader of those understands them, in the order the PDFs are attached.
- **`WorldMap`** (`components/WorldMap/`) is the map the AI Buddy's flight and earthquake cards draw on ([ai-buddy.md](ai-buddy.md#maps)): equirectangular frames, Natural Earth's land and borders, loaded the first time a map is drawn, and the map clipped to its frame.

## Tests

`client/` uses Vitest (`vitest.config.ts`), in Node and in worker threads. A test that renders, or uses `document`, `window` or `localStorage`, says `// @vitest-environment jsdom` under its header: jsdom takes seconds to set up for every file. Imports cost the most after that, so MUI components come from their own paths (`@mui/material/Button`, theme helpers from `@mui/material/styles`), and lint refuses `@mui/material`, `@mui/lab` and `@mui/icons-material` themselves, which load the whole package. iconoir-react has no per-icon paths, so Vitest bundles it once (`deps.optimizer`). Tests sit next to the code (`*.test.ts(x)`). Vitest runs without `globals`, so component tests call `cleanup()` in `afterEach`. The typecheck is `bunx tsc -b` (the root `tsconfig.json` has `files: []`, so `tsc --noEmit -p .` checks nothing).
