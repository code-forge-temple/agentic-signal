# AI Buddy

The AI Buddy is the chat assistant in `client/src/components/Dock/components/AIAssistantDock/`. It talks to the user's Ollama models straight from the browser. It can build workflows, explain or change the shown one, and run workflows as commands.

Back to the [overview](../ARCHITECTURE.md). User-facing docs: `docs/docs/getting-started/ai-buddy.md`.

## Parts

| Part | Role |
|------|------|
| `AIAssistantDock.tsx` | The dock button; opens and closes the panel, which opens under it. |
| `components/ChatPanel/ChatPanel.tsx` | The conversation (component state; not kept across a reload), sending, streaming, `/command` runs. The panel itself is portaled into `document.body` and placed by `usePanelDock` ([Docking](#docking)). |
| `.../ChatHeader/` | The model picker, the per-model settings dialog (`LlmSettingsDialog`: thinking, temperature, context window), and the ⚠ warnings (cloud model, context window too small). |
| `.../ChatLog/` | The messages. Each is a memoized `ChatLogMessage`; thinking folds into `ThinkingAccordion`; a prepared workflow gets a **Load Workflow** button. Above them, the tip (`ChatTip`): closed with its ×, opened again with the ⓘ left in its place, and kept closed across restarts (`aiBuddyTipHidden`). |
| `.../ChatInput/` | The message box, with suggestions for the `@` keywords and the `/` commands (and their descriptions), the paperclip, and the attached files above it (`AttachedFilesBar`). |
| `.../AttachmentChips/`, `.../AttachmentPreviewDialog/` | Files as chips, above the message box and in the messages that sent them; a file opened from its chip: an image full size, a text file through Data Source's own `FilePreview`, any other file's type and size. |
| `hooks/useAiLayerRun.ts` | Loads a command's workflow onto the AI Buddy layer and runs it through the `CommandRouter` ([commands.md](commands.md#calls-from-the-chat)). |
| `hooks/usePanelDock.ts`, `utils/panelDock.ts` | Dragging and docking the panel ([Docking](#docking)). |
| `hooks/useChatAttachments.ts` | The attached files: added by the paperclip, a paste or a drop on the panel (`useFileDrop.ts`), kept until removed; the ⚠ when the model can't read images; the image shown full size. |
| `utils/` | Model settings and context-window math (`llmSettings.ts`, `modelContext.ts`), the command prompt, suggestion parsing and what a message does (`chatCommands.ts`), attached files in messages and command inputs (`chatAttachments.ts`), the messages the model is sent (`modelMessages.ts`), finding a workflow in a reply (`workflowJson.ts`), the model-switch line (`modelSwitch.ts`). |

The selected model and the per-model settings live in the global store, persisted: `selectedModel`, `aiAssistantLlmSettings` (thinking, temperature) and `aiAssistantModelContext` (context window), the last two as JSON maps keyed by model.

## Docking

The panel floats (500px wide, under its toolbar button at first) or docks in a full-height column at the window's left or right edge.

- **Out of the toolbar.** The panel is `position: fixed`, and the toolbar (`.dock`) is centred with a transform, which would place a fixed child from the toolbar's corner. So `ChatPanel` portals it into `document.body`; its left and top are window coordinates. Its z-index (31) is just above the toolbar's (30), below the version tag, dialogs and snackbars.
- **Dragging** is `hooks/useDraggable.ts` (writes left/top straight to the DOM while the pointer moves): a start threshold, move and drop callbacks, `moveTo`. `usePanelDock` builds on it:
  - while a drag's pointer is within `DOCK_EDGE_ZONE_PX` (32) of an edge, or past it, `.chat-panel-dock-preview` outlines the column, and a drop there docks;
  - a docked panel comes off its edge once dragged `UNDOCK_THRESHOLD_PX` (8), so a click doesn't undock it;
  - a floating drop is pulled back so the header stays inside the window (`keepInWindow`), and so is a floating panel on a window resize.
- **The side** is persisted as `globalData.aiBuddyDockSide` (`"left"` / `"right"`, removed when floating), so reopening, and a restart, dock it again. Clear App Data removes it.
- **Narrow windows.** `canDock` needs `PANEL_WIDTH_PX + MIN_CANVAS_WIDTH_PX` (1,100px). In a narrower window the saved side stays, but the panel floats (where it last floated, or under its button) until the window is wide enough.
- **No minimize when docked.** `ChatHeader` gets no `onMinimize`; docking expands a minimized panel, and a panel the window lets dock again shows whole.
- **The column.** While the panel is open and docked, `usePanelDock` sets `--ai-buddy-column-left` / `--ai-buddy-column-right` on the page's root (`AI_BUDDY_COLUMN_VARIABLES`; 500px on the docked side, 0 on the other; removed on close). Everything else keeps out of it with CSS ([client.md](client.md#the-app-shell)): the workspace (canvas, toolbar, layer switcher, version tag), `BaseDialog`'s root (dialogs centre on the canvas and maximize to it), and the bottom-left snackbars. React Flow keeps its viewport when its container narrows, so docking left moves the nodes right with the canvas's left edge.

The pure parts (`dockSideAt`, `dockInsets`, `canDock`, `dockedPosition`, `keepInWindow`, `parseDockSide`) are tested in `utils/panelDock.test.ts`.

## The System Prompt

`client/src/services/buildSystemPrompt.ts` builds the prompt from the registries, so it grows with every node and tool:

- the node types, each with its `metadata.description`, ports and settings, with zod schemas converted to JSON Schema (`zod-to-json-schema`);
- the tools, from `toolRegistry`;
- the workflow JSON format, and the rule to output a workflow **only** when the message contains `@prepare-workflow`.

Each request appends:

- `chatCommandsPrompt(commands)`: the current commands and their descriptions, and how to suggest one;
- `MESSAGE_TIME_NOTE`, which explains the time stamps.

Every user message is sent with a `[Sun 1 Nov 2026, 14:03 GMT-5]`-style stamp of when it was written, never shown in the chat, so the model knows "today". The AI Buddy's own messages aren't stamped, because models copy the pattern.

`minimumContextWindow(systemPrompt)` estimates the context the prompt needs (characters / 4, plus an 8K reserve, rounded up to 8K; about 32K today). `contextWindowWarning` shows the ⚠ when the selected model's window (`resolveContextLimit`: the model's setting, Ollama's default, or a cloud model's maximum) is smaller. When a local model's window overflows, Ollama silently drops the oldest messages, and then the start of the system prompt.

## Keywords

| Keyword | Effect |
|---------|--------|
| `@current-workflow` | Replaced, before sending, by the shown layer's workflow JSON (`getWorkflowJson`). |
| `@prepare-workflow` | Allows the model to answer with a workflow JSON block. `findWorkflowJson` finds it in the reply (`JSON.parse` first, `dirty-json` only as a fallback; remembered per block), and **Load Workflow** loads it into whichever layer is shown when pressed. |
| `@attached-files` | Sends the attached files with the message (below). Refused when none are attached. |

## Attached Files

Files of any type are attached with the paperclip, a paste or a drop on the panel, read with `utils/files.ts`'s `readFileBytes` (as Data Source reads its files), and kept until removed. `fileKind` (`@shared/utils`) decides how a file is carried, here as in Data Source, outside apps' calls and Slack Input: text by its extension (`CODE_BLOCK_LANG_BY_EXTENSION`), an image, or any other file as bytes for tools, named in the text. They take the outside apps' shape, `{name, base64, mimeType}`. Only a message whose text has `@attached-files` sends them: `submitAction` (`chatCommands.ts`) decides what a message does, for a new message and a resent one alike, and the message keeps a copy of its files in `attachments`, so a resend sends the same ones.

- **To the AI Buddy's model:** `toModelMessages` writes `@attached-files` as "the attached file(s)" and adds the files after the text, built by the Data Source's own `buildDataSourceEnvelope` (`messageWithAttachments`). So images and text files read as they would from a Data Source, and `LlmService` moves the images into Ollama's `images`. Any other file is only named: the chat has no tools.
- **Images and models without vision:** Ollama refuses a whole request holding an image for such a model (HTTP 400 "Multimodal data provided, but model does not support multimodal requests"), and every request carries the whole chat. When the chat holds an image, `chatModelMessages` asks `modelReadsImages` first: the `vision` capability from `LlmService.fetchModelReadsImages` (Ollama's `show`; the model list leaves `vision` out for some models that have it, such as gemma3), known answers kept per host and model. Without it the images are left out, with a note. When Ollama doesn't say, they're sent.
- **To a command:** `commandInput` builds the input with `commandInputEnvelope`, so Workflow Input puts out what it would for an outside app sending the same text and files ([commands.md](commands.md#calls-from-the-chat)).

## Commands in the Chat

- **Typed:** `/research <topic>` runs the command ([commands.md](commands.md#calls-from-the-chat)). The model then answers from the result (`commandReplySystemPrompt`), and only from it: the workflow has already read any attached files, so a chat model with vision is told not to read them itself. The reply holds the folded result, the thinking, then the answer.
- **Rewind & resend** (`handleResendMessage`): on a user message, drops every entry after it and sends it again through the same paths as a new message, `respond(history)` or `handleCommand(…, history)`, so a command runs again. It uses the stored text, so an expanded `@current-workflow` stays the workflow as it was. If a model-switch notice is among the dropped entries, the switch is redrawn before the resent message with `withModelSwitch`, which merges it with a notice already there, as switching models does. The button is disabled while a reply or a command runs.
- **Suggested:** the model may end a reply with a ` ```command ` block holding one command. `MarkdownRenderer`'s `codeBlockRenderer` hook draws it as a card with **Run** / **Skip** (`parseCommandSuggestion`). **Run** sends the command as the user's own message. Nothing runs without the user, by design: an LLM must not run tools unasked. There is no Ollama tool calling here: the model knows the commands from the prompt. The prompt also tells it to write `@attached-files` in a suggestion for a command whose description says it reads files; **Run** then sends the files of the chat's latest user message that sent some (`latestSentFiles`), not the files attached at that moment, and the card names them (`sentFilesUpTo`).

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
- the Load Workflow button's JSON check tries `JSON.parse` before the slow `dirty-json`.

Measured on a production build with six 15 KB workflows: a layer switch during a streamed reply went from 3–9 s to 0.1–0.2 s.
