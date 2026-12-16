# AI Buddy

The AI Buddy is the chat assistant in `client/src/components/Dock/components/AIAssistantDock/`. It talks to the user's Ollama models straight from the browser. It can build workflows, explain or change the shown one, and run workflows as commands.

Back to the [overview](../ARCHITECTURE.md). User-facing docs: `docs/docs/getting-started/ai-buddy.md`.

## Parts

| Part | Role |
|------|------|
| `AIAssistantDock.tsx` | The dock button; opens and closes the panel, which opens under it. |
| `components/ChatPanel/ChatPanel.tsx` | The conversation (component state; not kept across a reload), sending, streaming, `/command` runs. The panel itself is portaled into `document.body` and placed by `usePanelDock` ([Docking](#docking)). |
| `.../ChatHeader/` | The model picker, the per-model settings dialog (`LlmSettingsDialog`: thinking, temperature, context window), and the ⚠ warnings (cloud model, context window too small). |
| `.../ChatLog/` | The messages. Each is a memoized `ChatLogMessage`; thinking folds into `ThinkingAccordion` (a finished reply with no answer, blank lines alone or none, gets a muted line saying so, and that the model only thought when it did, cut off at the token limit say; shown only, never sent to the model); a prepared workflow gets a **Load Workflow** button; cards are `ChatCards.tsx` ([Cards](#cards)). Above them, the tip (`ChatTip`): closed with its ×, opened again with the ⓘ left in its place, and kept closed across restarts (`aiBuddyTipHidden`). |
| `.../ChatInput/` | The message box, with suggestions for the `@` keywords and the `/` commands (and their descriptions), the paperclip, and the attached files above it (`AttachedFilesBar`). |
| `.../AttachmentChips/`, `.../AttachmentPreviewDialog/` | Files as chips, above the message box and in the messages that sent them; a file opened from its chip: an image full size, a text file through Data Source's own `FilePreview`, any other file's type and size. |
| `hooks/useAiLayerRun.ts` | Loads a command's workflow onto the AI Buddy layer and runs it through the `CommandRouter` ([commands.md](commands.md#calls-from-the-chat)). Unmounted with the panel (closing the chat, by its × or the dock button), it cancels a run going and empties the layer. |
| `hooks/usePanelDock.ts`, `hooks/usePanelResize.ts`, `utils/panelDock.ts` | Dragging, resizing and docking the panel ([Docking](#docking)). |
| `hooks/useShareMessage.ts` | A message's Share: copies `sharedConversation` (`utils/chatShare.ts`) up to it with `copyText`, and says in a snackbar how it went. Its callback stays the same and reads the chat when clicked, so the messages' memo holds. |
| `hooks/useChatAttachments.ts` | The attached files: added by the paperclip, a paste or a drop on the panel (`useFileDrop.ts`), kept until removed; the ⚠ when the model can't read images; the image shown full size. |
| `utils/` | Model settings and context-window math (`llmSettings.ts`, `modelContext.ts`), the command prompt, suggestion parsing, a command's results and what a message does (`chatCommands.ts`), changes to the chat's entries (`chatEntries.ts`), attached files in messages and command inputs (`chatAttachments.ts`), the messages the model is sent (`modelMessages.ts`), finding a workflow in a reply (`workflowJson.ts`), the model-switch line (`modelSwitch.ts`), the conversation as Share copies it (`chatShare.ts`: the messages as Markdown, without command results, thinking, model switches, a running command's line, a reply still coming in or one with no answer). |
| `cards/` | The cards the chat draws ([Cards](#cards)): a card kind's shape and `asChatCard` (`chatCard.ts`), the list of kinds with a result's cards, the model's copy of them, card blocks and the cards' prompt (`cards.ts`), and a folder per kind (`chart/`). |

The selected model and the per-model settings live in the global store, persisted: `selectedModel`, `aiAssistantLlmSettings` (thinking, temperature) and `aiAssistantModelContext` (context window), the last two as JSON maps keyed by model.

## Docking

The panel floats (under its toolbar button at first) or docks in a full-height column at the window's left or right edge. It's 500px wide until the user widens it.

- **Out of the toolbar.** The panel is `position: fixed`, and the toolbar (`.dock`) is centred with a transform, which would place a fixed child from the toolbar's corner. So `ChatPanel` portals it into `document.body`; its left and top are window coordinates. Its z-index (31) is just above the toolbar's (30), below the version tag, dialogs and snackbars.
- **Dragging** is `hooks/useDraggable.ts` (writes left/top straight to the DOM while the pointer moves): a start threshold, move and drop callbacks, `moveTo`. `usePanelDock` builds on it:
  - while a drag's pointer is within `DOCK_EDGE_ZONE_PX` (32) of an edge, or past it, `.chat-panel-dock-preview` outlines the column, and a drop there docks;
  - a docked panel comes off its edge once dragged `UNDOCK_THRESHOLD_PX` (8), so a click doesn't undock it;
  - a floating drop is pulled back so the header stays inside the window (`keepInWindow`), and so is a floating panel on a window resize.
- **The side** is persisted as `globalData.aiBuddyDockSide` (`"left"` / `"right"`, removed when floating), so reopening, and a restart, dock it again. Clear App Data removes it.
- **Resizing** is `hooks/usePanelResize.ts`, on a 6px `.chat-panel-resize` strip at the free edge (`resizeEdge`: the right one, or the left when docked right). While the pointer moves it writes the width straight to the DOM, with a right-docked panel's left and a docked panel's column variables, so the canvas follows; the drop saves `globalData.aiBuddyWidth`, and a double-click removes it. `panelWidthIn` reads it within the limits: at least `MIN_PANEL_WIDTH_PX`, the default 500px (under about 470px the header cuts its title off with a long model name), at most `maxPanelWidth`, the window less `MIN_CANVAS_WIDTH_PX`. So a widened panel narrows in a smaller window, and widens again with it. The log keeps a 6px margin on that side, so its scrollbar isn't under the strip.
- **Narrow windows.** `canDock` needs the panel's width plus `MIN_CANVAS_WIDTH_PX`; as the width narrows with the window down to 500px, that's 1,100px. In a narrower window the saved side stays, but the panel floats (where it last floated, or under its button) until the window is wide enough.
- **No minimize when docked.** `ChatHeader` gets no `onMinimize`; docking expands a minimized panel, and a panel the window lets dock again shows whole.
- **The column.** While the panel is open and docked, `usePanelDock` sets `--ai-buddy-column-left` / `--ai-buddy-column-right` on the page's root (`AI_BUDDY_COLUMN_VARIABLES`; the panel's width on the docked side, 0 on the other; removed on close). Everything else keeps out of it with CSS ([client.md](client.md#the-app-shell)): the workspace (canvas, toolbar, layer switcher, version tag), `BaseDialog`'s root (dialogs centre on the canvas and maximize to it), and the bottom-left snackbars. React Flow keeps its viewport when its container narrows, so docking left moves the nodes right with the canvas's left edge.

The pure parts (`dockSideAt`, `dockInsets`, `canDock`, `dockedPosition`, `keepInWindow`, `parseDockSide`, `maxPanelWidth`, `panelWidthIn`, `resizeEdge`, `resizedWidth`) are tested in `utils/panelDock.test.ts`.

## The System Prompt

`client/src/services/buildSystemPrompt.ts` builds the prompt from the registries, so it grows with every node and tool:

- the node types, each with its `metadata.description`, ports and settings, with zod schemas converted to JSON Schema (`zod-to-json-schema`);
- the tools, from `toolRegistry`;
- the workflow JSON format, and the rule to output a workflow **only** when the message contains `@prepare-workflow`.

Each request appends:

- `chatCommandsPrompt(commands)`: the current commands and their descriptions, and how to suggest one;
- `chatModelsPrompt(models)`: the Ollama host's models (`modelDetails` in `stores/ollamaModels.ts`), each with its size, capabilities and a `cloud` mark (`isCloudModel`), and which to use for an LLM node's `model` and a RAG node's `embeddingModel`: tools when tools are connected, vision for images, embedding for RAG, a local model unless the user asks for a cloud one. Read from the store as the message goes, so a pull, a delete or a vision correction counts from the next message;
- `chatCardsPrompt()`: how to write the cards the model may write itself, a chart so far ([Cards](#cards)). A command's reply gets it too, after `commandReplySystemPrompt`, naming the cards drawn under it;
- `MESSAGE_TIME_NOTE`, which explains the time stamps.

Every user message is sent with a `[Sun 1 Nov 2026, 14:03 GMT-5]`-style stamp of when it was written, never shown in the chat, so the model knows "today". The AI Buddy's own messages aren't stamped, because models copy the pattern.

`minimumContextWindow(systemPrompt)` estimates the context the prompt needs (characters / 4, plus an 8K reserve, rounded up to 8K; about 32K today), measured on `buildSystemPrompt()` and the cards' sections; the commands and models sections, which change with the workflows folder and the host's models, aren't counted. `contextWindowWarning` shows the ⚠ when the selected model's window (`resolveContextLimit`: the model's setting, Ollama's default, or a cloud model's maximum) is smaller. When a local model's window overflows, Ollama silently drops the oldest messages, and then the start of the system prompt.

## Keywords

| Keyword | Effect |
|---------|--------|
| `@current-workflow` | Replaced, before sending, by the shown layer's workflow JSON (`getWorkflowJson`). |
| `@prepare-workflow` | Allows the model to answer with a workflow JSON block. `findWorkflowJson` finds it in the reply (`JSON.parse` first, `dirty-json` only as a fallback; remembered per block), and **Load Workflow** loads it into whichever layer is shown when pressed. |
| `@attached-files` | Sends the attached files with the message (below). Refused when none are attached. |

## Attached Files

Files of any type are attached with the paperclip, a paste or a drop on the panel, read with `utils/files.ts`'s `readFileBytes` (as Data Source reads its files), and kept until removed. `fileKind` (`@shared/utils`) decides how a file is carried, here as in Data Source and outside apps' calls. The extension decides when a list knows it (`kindByExtension`): text (`CODE_BLOCK_LANG_BY_EXTENSION`, SVG included, as XML), an image (`IMAGE_FILE_EXTENSIONS`), or bytes for tools, named in the text (`BINARY_FILE_EXTENSIONS`: PDF, Office, archives, audio and video, programs). An extension no list has, or none (README, Dockerfile), is decided by the bytes: text when `looksLikeText` reads the first 64 KB as text: UTF-16 by its byte order mark, UTF-8 with no NUL, or text in an 8-bit encoding (an old README in Windows-1252) with no control bytes but those text holds (`TEXT_CONTROL_BYTES`: the ones the Unix `file` command takes for text, such as tab, line breaks, form feed and escape, and DOS's end-of-file Ctrl-Z), where binary data nearly always has a NUL or another control byte. `ts` and `mts` (`TEXT_OR_VIDEO_EXTENSIONS`) are left to the bytes too, as TypeScript's and MPEG transport streams' (a `.ts` recording, an AVCHD clip): `kindByBytes` takes one for video when `isTransportStream` finds packets (every packet in the first 4 KB, and at least three, starts with the byte `0x47`: every 188 bytes, or every 192 after a 4-byte timestamp) or its first 64 KB hold a NUL byte (any other video: a DVB recording's 204-byte packets, a stream cut mid-packet) and it doesn't start with UTF-16's byte order mark (TypeScript saved as Notepad's "Unicode" has a NUL byte in every English character; the packets are checked first, so a recording that happens to start with the mark is still video). Anything else is TypeScript in a `typescript` code block, whatever its encoding. A text file is read as UTF-16 when it starts with its byte order mark (Notepad's "Unicode", PowerShell 5's `>`), as UTF-8 when it is, or is but for a few bad bytes (more characters past ASCII than bad bytes: a log cut mid-character keeps its accents, with a "�" for each bad byte), else as Windows-1252 (`decodeText`), so its accents survive; Slack does the same. The chat's preview uses `fileKindOfBase64`, which decodes only the start of a file, and only when the extension says nothing. Data Source keeps what it decided (`storedFileKind`: a Markdown image and nothing else is an image, an SVG an earlier version kept as one too; a code block is text whatever the name; plain content an earlier version kept is text unless it's the binary placeholder). Slack Input goes by `kindByExtension`, then Slack's filetype (not for ts and mts); otherwise by the bytes once downloaded, as `fileKind` judges them, or text when Slack's type says so and they hold no NUL byte (8-bit text with some other control byte in it) (before the download, when only the images are numbered, such a file is no image). Slack's own MIME type is kept only when it fits: not `text/*` for a file a known binary extension names (a PDF Slack took for text), and only an `image/*` one for an image. A file the bytes made binary keeps a `text/*` type, since it may be text in UTF-16 without its byte order mark, say. They take the outside apps' shape, `{name, base64, mimeType}`. Only a message whose text has `@attached-files` sends them: `submitAction` (`chatCommands.ts`) decides what a message does, for a new message and a resent one alike, and the message keeps a copy of its files in `attachments`, so a resend sends the same ones.

- **To the AI Buddy's model:** `toModelMessages` writes `@attached-files` as "the attached file(s)" and adds the files after the text, built by the Data Source's own `buildDataSourceEnvelope` (`messageWithAttachments`). So images and text files read as they would from a Data Source, and `LlmService` moves the images into Ollama's `images`. Any other file is only named: the chat has no tools.
- **A `/command` message's files:** left out, and named in a line after the text instead (`filesSentToCommands`): `[Files sent to /analyze, not shown to you here: notes.md (text, 41.0 KB)]`, or `shown to you in an earlier message` for those an earlier message showed (the same name and bytes; `showsContent`: a text file, or an image to a model that reads images, not a PDF, which it only names), as the question that led to a suggested command. That question keeps them whole. Only a run that came back with results counts: one that failed or was stopped read nothing, so its files stay whole. `chatModelMessages` asks whether the model reads images only when it will send one. The command's results are cut to half the context window, but whole files aren't, and after a suggestion ran they used to come twice (the question and the command message), in every later request. Only earlier messages count, so a later one can't change what an earlier request read. The question's files stay whole on purpose: with them named too, a model asked about a detail the command's result left out answered from the result as if it were the file (a lab report's "Vitamin D was not measured": "No, vitamin D is not mentioned", every time, whatever the prompt said), and with them whole it answered right. The commands prompt says named files can't be seen, unless shown earlier, and to suggest the command again or ask for a question with `@attached-files`.
- **Images and models without vision:** Ollama refuses a whole request holding an image for such a model (HTTP 400 "Multimodal data provided, but model does not support multimodal requests"), and every request carries the whole chat. When the chat holds an image, `chatModelMessages` asks `modelReadsImages` (`stores/ollamaModels.ts`) first: yes when the model list says `vision`, else the capability from `LlmService.fetchModelReadsImages` (Ollama's `show`; the list leaves `vision` out for some models that have it, such as gemma3), known answers kept per host and model. After each list fetch the store asks that for every text model listed without `vision` and patches the answers into `modelDetails` (`correctVision`), so the attachment ⚠, this check and the models prompt agree, and usually answer without a request. Without it the images are left out, with a note. When Ollama doesn't say, they're sent.
- **To a command:** the text reads `@attached-files` as "the attached file(s)", except when it is the whole text, which then becomes empty (`commandTextWithFiles`), so a workflow sees files with no question (an LLM node with a RAG node then only stores them). `commandInput` builds the input with `commandInputEnvelope`, so Workflow Input puts out what it would for an outside app sending the same text and files ([commands.md](commands.md#calls-from-the-chat)).

## Commands in the Chat

- **Typed:** `/research <topic>` runs the command ([commands.md](commands.md#calls-from-the-chat)). The model then answers from the result (`commandReplySystemPrompt`), and only from it: the workflow has already read the files it was sent, which the command's message only names ([Attached Files](#attached-files)), and it's told not to read any files it can still see (an earlier question's) itself. `commandResults` builds the reply's `commandResults` once, when the run ends:
  - `content`: what the model reads, written by `commandResultsMessage`. Text stays as it is, anything else becomes compact JSON. A card reads as its card gives it to the model (`cardForModel`; a chart as the result has it). In an array, its cards move after the rest, because an Async Data Aggregator lists its inputs in edge order, which the canvas doesn't show; everything else keeps its order. The whole is then cut to half the context window, so a cut loses numbers rather than text. It's fixed when written, so earlier messages read the same on every request.
  - `shown`: what the fold shows for a result that isn't text: indented JSON in the model's order (`fencedCode`, so backticks in the result can't end the block). It's capped at `MAX_FOLD_CHARS` (100,000), since laying out Markdown takes about 2.4 s a megabyte. A line follows for each cut: the fold's, and the model's when its copy was cut. A text result has no `shown`, and the fold shows `content`.
  - `cards`: the result's cards ([Cards](#cards)).

  The reply holds the folded result, the thinking, the answer, then the cards.
- **Rewind & resend** (`handleResendMessage`): on a user message, drops every entry after it and sends it again through the same paths as a new message, `respond(history)` or `handleCommand(…, history)`, so a command runs again. It uses the stored text, so an expanded `@current-workflow` stays the workflow as it was. If a model-switch notice is among the dropped entries, the switch is redrawn before the resent message with `withModelSwitch`, which merges it with a notice already there, as switching models does. The button is disabled while a reply or a command runs.
- **Suggested:** the model may end a reply with a ` ```command ` block holding one command. `MarkdownRenderer`'s `codeBlockRenderer` hook draws it as a card with **Run** / **Skip** (`parseCommandSuggestion`). **Run** sends the command as the user's own message. Nothing runs without the user, by design: an LLM must not run tools unasked. There is no Ollama tool calling here: the model knows the commands from the prompt. The prompt also tells it to write `@attached-files` in a suggestion for a command whose description says it reads files; **Run** then sends the files of the chat's latest user message that sent some (`latestSentFiles`), not the files attached at that moment, and the card names them (`sentFilesUpTo`).

## Cards

A card is something the chat draws from data: a chart, so far. Each kind is a `ChatCardType` (`cards/chatCard.ts`):

- `type`: the `card` a command's result names it by, and the language of a block the model writes it in;
- `name`: what the chat's lines call it ("Drawing chart…");
- `read`: the data as the card draws it, or undefined when it can't;
- `forModel` (optional): what the model reads in place of the data; without it, the model reads the data as the result has it;
- `Card`: the component;
- `drawnNote`: told to the model when a result's card of this kind is drawn under its reply;
- `blockPrompt`, only for a card the model may write itself: how, as a section of its instructions.

`asChatCard` hides the data's type (`CardData`), so every kind fits one list, `CHAT_CARDS` in `cards/cards.ts`; a card is only handed back the data its own `read` gave. A kind's descriptor lives in a `.ts` file and its component in a `.tsx` file of its own, for fast refresh; the descriptor file is `chartCardType.ts`, since Windows would take `chartCard.ts` for `ChartCard.tsx`.

A row that shows a card gets `draws-card`, which makes it 92% of the chat's width: Chart.js sizes the canvas from its box, and a bubble otherwise sizes to its content. That's a reply with a result card drawn (`isDrawnCard`) or a card block (`hasCardBlock`, which reads fences as the Markdown renderer does: backticks or tildes, an info string starting with a block card's type and no word character after it, so `chart-json` counts and `charts` doesn't).

- **From a command's result** (`resultCards`). A card is a part marked `{"card": type, "data": …}` with a type the chat knows, in any case (`isMarkedCard`): the whole payload or, for an array (an Async Data Aggregator's output), each element; nothing nested deeper. Nothing is guessed from the data's shape, and a `card` the chat doesn't know is data, since another API's records may have `card` and `data` keys (a payment API's `{"card": "visa", …}`). Each becomes a `ResultCard`: `{type, data, command}` when its card reads the data (kept as read, whole, whatever the model's copy lost to the cut), or `{type, problem: "unreadable"}`.
  - `ResultCards` (`ChatCards.tsx`) draws them under the reply, once it has finished streaming. Otherwise a card would sit at the bottom, where auto-scroll keeps the view, while the text grows above it. A card that can't be drawn is a muted line saying why (`cardProblemNote`). Cards are keyed by their place in the result, which doesn't change once the result is in.
  - `chatCardsPrompt(cards)` adds an **Under your reply** section with the `drawnNote` of each kind drawn, once each, so the model doesn't draw a chart again or list every value.
  - Outside apps get the result unchanged, card wrapper included: cards are only how the chat shows it.
  - The model learns the chart card where it builds workflows, from the Workflow Output node's description, so a command workflow it builds can return its chart as a card. The description says to wrap the chart data only on its way into the Workflow Output, since a Display Chart node or an LLM node takes it unwrapped. The chart's `blockPrompt` says the card form is only for a Workflow Output: in a reply the model always writes a ` ```chart ` block.
- **In the AI Buddy's own reply.** Each `blockPrompt` shows the model the block for a card it may write.
  - `ChatLogMessage`'s code-block renderer draws a block whose language is such a card's type (`blockCardFor`) as `CardBlock`, in its place; `command` blocks stay suggestions. `MarkdownRenderer` then leaves out the block's code and its Load Workflow button.
  - A block holding a card of its own type, `{"card": "chart", "data": …}` copied from a result the model read, is read from inside (`blockData`); a card of another type in it isn't drawn.
  - `readCardBlock` tries `JSON.parse` on every redraw. The forgiving `dirty-json` (about 100 ms on 15 KB) is tried only once the reply has finished, and kept in a separate memo, so a card the strict parse drew isn't drawn anew as the reply ends.
  - While the block streams in, it shows **Drawing chart…** (the card's `name`). A finished block holding nothing its card draws shows as code under **Couldn't draw this chart**; it isn't sent back to the model.
  - The block stays in the reply's text, so the model sees its earlier cards' data in later turns.

Cards follow their reply's lifecycle. `withReplyReplaced` keeps `commandResults`, so a model error leaves the cards under the error line. Deleting the reply removes them. Rewind & resend runs the command again, with new cards. Closing the panel drops the chat, cards included. The model never reads `shown` or `cards`, only `content`.

### Charts

The chart card (`cards/chart/`) draws with the Display Chart node's own `LineChart` ([client.md](client.md#rendering-notes)). It reads what the node reads (`ChartDataSchema`, unknown keys dropped) when that holds a label and a value. It has no `forModel`: the model reads a result's chart as it is, so it can answer about its values. A single line the data doesn't name (a list, points or `{labels, data}`) is called after the command in the legend ("/stock"); an unnamed dataset in Chart.js data stays unnamed, as in the node, and a chart the model wrote has no command to name it. The chat's charts set `hideCrowdedPoints`, so a long series (100 days of prices) shows no dots in a reply's small chart. Line charts only, as in the node: a new chart type would come to both.

## Ollama Calls

`client/src/services/llm/llmService.ts` (`LlmService`) handles every model call: the chat, the LLM nodes, tool loops, model pulls and deletes. The Ollama-specific part is its provider, `client/src/services/llm/providers/ollama/ollamaProvider.ts` ([client.md](client.md#talking-to-the-backend)).

- **`think` is always sent explicitly.** `think: false` is safe on every model, and leaving it out silently breaks a "thinking off" setting.
- **A request with an `AbortSignal` gets its own Ollama client,** so Stop cancels that stream only. The shared client's `abort()` would cancel every stream in the app.

## Rendering Performance

Fast models stream many large replies (workflow JSON, command results). These rules keep the UI responsive:

- code highlighting through CSS classes, not inline styles (see [client.md](client.md#rendering-notes));
- code blocks shown plain at once and coloured in the background; huge blocks stay plain;
- memoized chat messages with stable callbacks, and a static Markdown `components` map;
- folded sections (thinking, results) mount their content only while open or closing;
- the Load Workflow button's JSON check tries `JSON.parse` before the slow `dirty-json`, and a card block tries `dirty-json` only once its reply has finished;
- a chart's Chart.js data is computed once per chart (`useMemo`), so streamed chunks don't redraw it.

Measured on a production build with six 15 KB workflows: a layer switch during a streamed reply went from 3–9 s to 0.1–0.2 s.
