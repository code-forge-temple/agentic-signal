/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {AI_ASSISTANT_KEYWORDS, ROLE} from "../../../../../constants";
import {NodeEnvelope} from "../../../../../types/workflow";
import {Message, MessageRole} from "../../../../../services/llm/types";
import {CommandError} from "../../../../../services/commandRouter";
import type {CommandWorkflow} from "../../../../../workflows";
import {AI_ASSISTANT_TITLE, ChatAttachment, ChatEntry, ChatMessage, CommandCall, CommandResults, NOTICE_ROLE} from "../constants";
import {attachmentsFor, CommandRun, commandTextWithFiles, messageWithAttachments, SentToCommand, showsContent} from "./chatAttachments";
import {cardForModel, isMarkedCard, MarkedCard, resultCards} from "../cards/cards";
import {errorMessage, fencedCode} from "@shared/utils";


// How much of the model's context window a result may take, leaving the rest to the conversation
// and the reply; and a rough characters-per-token, since nothing here counts tokens exactly.
const RESULTS_SHARE_OF_CONTEXT = 0.5;
const CHARS_PER_TOKEN = 3;

/** The language of the fenced block in which the AI Buddy suggests a command. */
export const COMMAND_SUGGESTION_LANGUAGE = "command";

/**
 * Added to the AI Buddy's instructions: the commands it may suggest, and how. It answers first, then offers
 * a command when more could be looked up; the user runs it, as if they had typed it, or skips it. Leans
 * towards offering one: a needless offer costs a click, a missing one leaves a poorer answer.
 */
export function chatCommandsPrompt (commands: {command: string; description: string}[]): string {
    const list = commands.map(({command, description}) => `- /${command}${description ? `: ${description}` : ""}`).join("\n");
    const fence = "```";

    /* eslint-disable max-len */
    return `

---

## Commands you can suggest

The user has commands: workflows that look things up and come back with fresh results. You can't run them, but you can suggest one at the end of a reply: the user sees it with a Run button, and running it is like typing it.

The commands:
${list}

- Suggest one when the user asks for something the conversation can't fully answer: a new angle or aspect of a topic, a comparison with something earlier results didn't cover, a different place, or more recent information. Answer first from what you have, saying what it doesn't cover, then suggest the command that would find out. Don't stretch earlier results to a question they weren't about, and don't present your own memory as if it had been looked up.
- Don't suggest one when the question is about the conversation itself (summarising or explaining earlier results, rewording an answer) or about this app and its workflows, nor to build or change a workflow.
- The user's messages may come with files: sections after their text headed ### File name "…" or ### Image N (file name "…") attached. To pass those files to a command whose description says it reads files (images, documents…), write ${AI_ASSISTANT_KEYWORDS.ATTACHED_FILES} in its input where you refer to them, for example: what does ${AI_ASSISTANT_KEYWORDS.ATTACHED_FILES} show? Never write it for any other command.
- Files the user sent to a command are only named, in a line such as [Files sent to /command, not shown to you here: …]: you can't see what's in them, unless the line says they're shown to you in an earlier message, where you can read them. The command's results are what it made of them, not the files themselves, so never say a file does or doesn't hold something the results don't show. Asked about their content when the results don't cover it, suggest that command again with ${AI_ASSISTANT_KEYWORDS.ATTACHED_FILES} if it would answer; otherwise say you can't see the files now and ask the user to send their question again with ${AI_ASSISTANT_KEYWORDS.ATTACHED_FILES} in it.
- Suggest at most one, as the very last thing in the reply, in exactly this form: the command and its input on one line, the input a complete request worded from the conversation (for research, the topic together with the angle asked about).

${fence}${COMMAND_SUGGESTION_LANGUAGE}
/research universal basic income and AI-driven job displacement
${fence}`;
    /* eslint-enable max-len */
}

/**
 * A fenced block the AI Buddy wrote to suggest a command, as the message running it sends: one `/command input`
 * line in a `command` block, naming one of `commands`. Null for any other block, which stays code.
 */
export function parseCommandSuggestion (code: string, language: string | undefined, commands: string[]): {command: string; text: string; message: string} | null {
    const message = code.trim();

    if (language?.toLowerCase() !== COMMAND_SUGGESTION_LANGUAGE || message.includes("\n")) return null;

    const parsed = parseCommandMessage(message);

    return parsed && commands.includes(parsed.command) ? {...parsed, message} : null;
}

/** "/research failed at **API Request**: HTTP 404": a failed run, naming the node it failed at when known. */
export function commandFailureText (command: string, error: unknown): string {
    const failedNode = error instanceof CommandError ? error.node : undefined;
    const reason = failedNode?.message ?? (errorMessage(error));

    return `/${command} failed${failedNode ? ` at **${failedNode.nodeTitle}**` : ""}: ${reason}`;
}

/** `/command rest of the message` → the command and the text after it, or null for an ordinary message. */
export function parseCommandMessage (message: string): {command: string; text: string} | null {
    const match = /^\s*\/([a-z0-9][a-z0-9-]*)(?:\s+([\s\S]*))?$/i.exec(message);

    return match ? {command: match[1].toLowerCase(), text: (match[2] ?? "").trim()} : null;
}

/**
 * The command a message starts with, the text after it, and the workflow that answers to it (none when no workflow
 * does); null for an ordinary message.
 */
export function resolveCommand<W extends {command: string}> (message: string, workflows: W[]): {command: string; text: string; workflow: W | undefined} | null {
    const parsed = parseCommandMessage(message);

    return parsed && {...parsed, workflow: workflows.find(workflow => workflow.command === parsed.command)};
}

export const commandResultsLabel = (command: string) => `Results of /${command}`;

/**
 * For the reply to a command: the workflow-building system prompt has nothing to say here. It names the
 * request, since with an earlier question in the chat some models (gpt-oss) answered that one instead.
 * `result` is what `resultForModel` gives, not the whole message: its heading repeats the request, which may hold a link.
 */
export function commandReplySystemPrompt (command: string, description: string, text: string, result: string): string {
    const what = description ? ` (${description.replace(/\.$/, "")})` : "";
    const request = [`/${command}`, text].filter(Boolean).join(" ");
    // Asked to keep them when the result has none, llama3.2:3b and gemma3:4b made up links in 13 of 16 replies.
    const sources = /https?:\/\//.test(result) ? ", keeping any sources (with their URLs) the result cites" : "";

    // eslint-disable-next-line max-len
    return `You are ${AI_ASSISTANT_TITLE}. You ran the workflow /${command}${what} for the user's request "${request}", and its result is in the last message. Answer that request from it: clear and well structured, in Markdown${sources}. When the result names the user's files, name each one exactly as it does (its full file name), so the user can tell which file each part is about. Say nothing the result doesn't support. Use only that result: the workflow has already read any files the user attached, so don't read them yourself, even if you can see them.`;
}

/**
 * A structured result in the order the model reads it: in an array, as an Async Data Aggregator puts out, its cards go
 * last, whatever order the edges were made in. A result cut to fit then loses a chart's numbers rather than the text
 * around them. `showCard` gives each card as it's shown: by default, as the result has it.
 */
function modelOrder (payload: unknown, showCard: (card: MarkedCard) => unknown = card => card): unknown {
    if (isMarkedCard(payload)) return showCard(payload);

    if (!Array.isArray(payload)) return payload;

    const parts: unknown[] = payload;

    return [...parts.filter(part => !isMarkedCard(part)), ...parts.filter(isMarkedCard).map(showCard)];
}

/** A result that is a list of text and cards, a card among them (an LLM's analysis and a chart): its text and its cards. */
type TextAndCards = {text: string; cards: MarkedCard[]};

function textAndCards (payload: unknown): TextAndCards | undefined {
    if (!Array.isArray(payload)) return undefined;

    const parts: unknown[] = payload;
    const cards = parts.filter(isMarkedCard);
    const onlyTextAndCards = parts.every(part => typeof part === "string" || isMarkedCard(part));

    if (cards.length === 0 || !onlyTextAndCards) return undefined;

    return {text: parts.filter(part => typeof part === "string").join("\n\n"), cards};
}

/** A card after a result's text: one line of compact JSON, holding what its card gives the model in place of its data. */
const cardLines = (cards: MarkedCard[]) => cards.map(card => JSON.stringify(cardForModel(card))).join("\n");

/**
 * A result's payload as the model reads it: text as it is, and so is a list of text and cards, then a line for each
 * card. Anything else is compact JSON, since indenting only doubles its length. A card is what its card gives the model
 * in place of its data, if it gives anything.
 */
function resultText (payload: unknown): string {
    if (typeof payload === "string") return payload;

    const mixed = textAndCards(payload);

    if (mixed) return [mixed.text, cardLines(mixed.cards)].filter(Boolean).join("\n\n");

    return JSON.stringify(modelOrder(payload, cardForModel)) ?? "";
}

const maxResultChars = (contextLimit: number) => Math.floor(contextLimit * RESULTS_SHARE_OF_CONTEXT * CHARS_PER_TOKEN);

const resultsHeading = (command: string, text: string) =>
    `Results of /${command}${text ? ` for "${text}"` : ""}, from the workflow you ran on the ${AI_ASSISTANT_TITLE} layer:`;

/** The workflow's result as the AI Buddy's model reads it, cut to fit a `contextLimit`-token window. */
export function resultForModel (result: NodeEnvelope, contextLimit: number): string {
    const raw = resultText(result.payload);
    const maxChars = maxResultChars(contextLimit);

    return raw.length > maxChars
        ? `${raw.slice(0, maxChars)}\n\n[… cut to fit the model's context window]`
        : raw;
}

export const commandResultsMessage = (command: string, text: string, result: NodeEnvelope, contextLimit: number): string =>
    `${resultsHeading(command, text)}\n\n${resultForModel(result, contextLimit)}`;

// The most of a structured result the fold shows: laying out Markdown takes about 2.4 s a megabyte.
const MAX_FOLD_CHARS = 100_000;

const formatChars = (chars: number) => chars.toLocaleString("en-US");

// How the fold and the model's copy lay a result out, as their cut notes say: JSON indented and compact, or text.
type Layout = {fold: string; model: string};

const JSON_LAYOUT: Layout = {fold: ", indented", model: ", compact"};
const TEXT_LAYOUT: Layout = {fold: "", model: ""};

const foldCutNote = (length: number, {fold}: Layout) =>
    (length > MAX_FOLD_CHARS ? `\n\n*Shown here: the first ${formatChars(MAX_FOLD_CHARS)} of its ${formatChars(length)} characters${fold}.*` : "");

const modelCutNote = (length: number, readChars: number, {model}: Layout) =>
    (length > readChars ? `\n\n*The model read it cut to fit its context window: the first ${formatChars(readChars)} of its ${formatChars(length)} characters${model}.*` : "");

/** What the fold shows of a result: `length` characters in all, of which `body` lays out the first `max`. */
type Fold = {length: number; body: (max: number) => string; layout: Layout};

// A fence line: its indentation (a list item's code block is indented further), three or more backticks or tildes,
// then the rest of the line: an opening fence's language.
const FENCE_LINE = /^([ \t]*)(`{3,}|~{3,})(.*)$/;

// A backtick fence's language can't hold a backtick: "```npm i``` first" is inline code.
const isFence = (fence: string | undefined, rest: string) => fence !== undefined && !(fence[0] === "`" && rest.includes("`"));

/** A code block's opening fence, with the indentation its closing fence needs to stay in the same list item. */
type OpenFence = {indent: string; fence: string};

/** The opening fence of a code block left open at the end of `markdown`, if any. */
function openFence (markdown: string): OpenFence | undefined {
    let open: OpenFence | undefined;

    for (const line of markdown.split(/\r?\n/)) {
        const [, indent = "", fence, rest = ""] = FENCE_LINE.exec(line) ?? [];

        if (!isFence(fence, rest)) continue;

        if (open === undefined) open = {indent, fence};
        else if (fence[0] === open.fence[0] && fence.length >= open.fence.length && rest.trim() === "") open = undefined;
    }

    return open;
}

/** Markdown cut short, with a code block the cut left open closed: it would take in all that follows. */
function closeCutFence (markdown: string): string {
    const open = openFence(markdown);

    return open ? `${markdown}\n${open.indent}${open.fence}` : markdown;
}

/** A list of text and cards: its text in Markdown, then the cards' lines in a small JSON block, cut as one. */
function mixedFold ({text, cards}: TextAndCards): Fold {
    const lines = cardLines(cards);

    return {
        length: text.length + lines.length,
        body: (max) => {
            const shownText = text.length > max ? closeCutFence(text.slice(0, max)) : text;
            const shownLines = lines.slice(0, Math.max(0, max - shownText.length));

            return [shownText, shownLines && fencedCode(shownLines, "json")].filter(Boolean).join("\n\n");
        },
        layout: TEXT_LAYOUT,
    };
}

/**
 * A list of text and cards shows as its text, then its cards' lines; anything else structured, as indented JSON in the
 * order the model read it. Undefined for text, which the fold shows as the model read it.
 */
function foldOf (payload: unknown): Fold | undefined {
    if (typeof payload === "string") return undefined;

    const mixed = textAndCards(payload);

    if (mixed) return mixedFold(mixed);

    const indented: string | undefined = JSON.stringify(modelOrder(payload), null, 4);

    return indented === undefined ? undefined : {length: indented.length, body: max => fencedCode(indented.slice(0, max), "json"), layout: JSON_LAYOUT};
}

/** What the fold shows for a result that isn't text, up to `MAX_FOLD_CHARS`, with a line for each cut, the fold's and the model's. */
function resultsFoldText (command: string, text: string, payload: unknown, contextLimit: number): string | undefined {
    const fold = foldOf(payload);

    if (!fold) return undefined;

    const notes = foldCutNote(fold.length, fold.layout) + modelCutNote(resultText(payload).length, maxResultChars(contextLimit), fold.layout);

    return `${resultsHeading(command, text)}\n\n${fold.body(MAX_FOLD_CHARS)}${notes}`;
}

/** A command's results as its reply keeps them: the text the model reads, what the fold shows, and the cards to draw. */
export function commandResults (command: string, text: string, result: NodeEnvelope, contextLimit: number): CommandResults {
    const shown = resultsFoldText(command, text, result.payload, contextLimit);
    const cards = resultCards(result.payload, command);

    return {
        label: commandResultsLabel(command),
        content: commandResultsMessage(command, text, result, contextLimit),
        ...(shown === undefined ? {} : {shown}),
        ...(cards.length > 0 ? {cards} : {}),
    };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "GMT+2", "GMT+5:30", "GMT-4", or "GMT": a time zone `minutesEast` of Greenwich. */
export function formatUtcOffset (minutesEast: number): string {
    if (minutesEast === 0) return "GMT";

    const minutes = Math.abs(minutesEast);
    const rest = minutes % 60;

    return `GMT${minutesEast > 0 ? "+" : "-"}${Math.floor(minutes / 60)}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`;
}

/** "[Sun 1 Nov 2026, 14:03 GMT-5]": when a message was sent, in the user's time zone, weekday included. */
export function messageTimeStamp (sentAt: number): string {
    const date = new Date(sentAt);
    const time = [date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, "0")).join(":");

    return `[${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${time} ${formatUtcOffset(-date.getTimezoneOffset())}]`;
}

/**
 * Added to the end of the AI Buddy's instructions, where it keeps them unchanged from one message to the next:
 * what the stamp on each of the user's messages is. Without it, models don't know today's date (one suggested
 * "/holidays Cyprus 2024" in 2026), and some comment on the stamp. "Trust it" because gpt-oss sometimes went
 * by its own sense of the date instead ("Monday, 3 November 2024").
 */
// eslint-disable-next-line max-len
export const MESSAGE_TIME_NOTE = "\n\nEach user message starts with when it was sent, in the user's time zone, for example [Sun 1 Nov 2026, 14:03 GMT-5]. The stamp on the latest message is the current date and time: trust it over anything you remember. Use it for dates and times such as today, tomorrow, this weekend or this year, and for how long ago something was said. Don't repeat it in your replies.";

const sameFile = (a: ChatAttachment, b: ChatAttachment): boolean => a.name === b.name && a.base64 === b.base64;

const hasResults = (reply: ChatEntry | undefined): boolean => reply?.role === ROLE.ASSISTANT && reply.commandResults !== undefined;

/**
 * The command a /command message ran and the files it sent, once the run came back with results for its `reply`: a
 * run that failed or was stopped read nothing. Undefined for any other entry.
 */
function commandRun (entry: ChatEntry, reply: ChatEntry | undefined): CommandRun | undefined {
    if (entry.role !== ROLE.USER || !entry.attachments || !hasResults(reply)) return undefined;

    const parsed = parseCommandMessage(entry.content);

    return parsed ? {command: parsed.command, files: entry.attachments} : undefined;
}

/** At each entry, the /command run it is, with results: undefined for any other entry. */
export const commandRuns = (entries: ChatEntry[]): (CommandRun | undefined)[] =>
    entries.map((entry, index) => commandRun(entry, entries[index + 1]));

/**
 * At each entry, the files a /command message sent, once its run came back with results (`runs`): the model hears of
 * them by name only. Those an earlier message showed (the same name and bytes: a text file, or an image to a model that
 * `readsImages`), as the question that led to a suggested command, are said to be there; a PDF, say, it only named.
 * Worked out from the chat as it stands.
 */
export function filesSentToCommands (entries: ChatEntry[], readsImages = true, runs = commandRuns(entries)): (SentToCommand | undefined)[] {
    const shown = entries.map((entry, index) => (entry.role === ROLE.USER && !runs[index] ? entry.attachments ?? [] : [])
        .filter(file => showsContent(file, readsImages)));

    return runs.map((run, index) => {
        if (!run) return undefined;

        const earlier = shown.slice(0, index).flat();

        return {command: run.command, shownEarlier: new Set(run.files.filter(file => earlier.some(other => sameFile(other, file))))};
    });
}

/**
 * A message's text as the model reads it: stamped with when the user sent it, followed by the files it sent, only named
 * when they went to a command (`sentTo`).
 */
function modelContent (message: ChatMessage, readsImages: boolean, sentTo?: SentToCommand): string {
    const content = message.attachments ? messageWithAttachments(message.content, message.attachments, readsImages, sentTo) : message.content;

    return message.sentAt === undefined ? content : `${messageTimeStamp(message.sentAt)} ${content}`;
}

/**
 * The chat as the model reads it: the user's messages stamped with when they were sent and followed by their files
 * (images only for a model that `readsImages`; a /command message's files only named), a command reply's results as a
 * user message just before the reply, and notices (a model switch) left out. A stamp never changes once written, so
 * earlier messages read the same on every request.
 */
export function toModelMessages (
    messages: ChatEntry[],
    {readsImages = true, sentToCommands = filesSentToCommands(messages, readsImages)}: {readsImages?: boolean; sentToCommands?: (SentToCommand | undefined)[]} = {}
): Message[] {
    return messages.flatMap((message, index): Message[] => message.role === NOTICE_ROLE ? [] : [
        ...(message.commandResults ? [{role: MessageRole.USER, content: message.commandResults.content}] : []),
        // A reply still to come (or one that never got any text) has nothing for the model yet.
        ...(message.content ? [{role: message.role, content: modelContent(message, readsImages, sentToCommands[index])}] : []),
    ]);
}

/**
 * A /command to run from the chat. With files, @attached-files in its text reads "the attached file(s)" (nothing, when
 * it is the whole text: commandTextWithFiles), and the files follow the text in the workflow's input.
 */
const commandCall = (message: string, {workflow, text}: {workflow: CommandWorkflow; text: string}, attachments?: ChatAttachment[]): CommandCall =>
    ({message, workflow, text: attachments ? commandTextWithFiles(text, attachments.length) : text, ...(attachments ? {attachments} : {})});

// eslint-disable-next-line max-len
const unknownCommandText = (command: string) => `Unknown command /${command}. Save a workflow that answers to it to your workflows folder, or type / to see the commands you can run.`;

// eslint-disable-next-line max-len
export const NO_ATTACHMENTS_TEXT = "No files are attached for @attached-files to send. Attach some with the paperclip (or paste or drop them here), or take @attached-files out of the message.";

/** Why a suggested command with @attached-files can't run: it passes on files a message sent, and none did. */
export const NO_SENT_FILES_TEXT = "No message in this chat sent files for @attached-files to pass on to the command.";

/** What a message from the chat does: refused (and why), sent to the AI Buddy (with its files), or a /command run. */
export type SubmitAction =
    | {kind: "refuse"; warning: string}
    | {kind: "send"; files?: ChatAttachment[]}
    | {kind: "command"; call: CommandCall};

/**
 * What `text` does, given the files `attached` and the commands' `workflows`. A message with @attached-files sends a
 * copy of the attached files, and is refused with `noFilesWarning` when there are none; a /command no workflow
 * answers to is refused.
 */
export function submitAction (text: string, attached: ChatAttachment[], workflows: CommandWorkflow[], noFilesWarning = NO_ATTACHMENTS_TEXT): SubmitAction {
    const files = attachmentsFor(text, attached);

    if (files?.length === 0) return {kind: "refuse", warning: noFilesWarning};

    const command = resolveCommand(text, workflows);

    if (!command) return {kind: "send", ...(files ? {files} : {})};

    if (!command.workflow) return {kind: "refuse", warning: unknownCommandText(command.command)};

    return {kind: "command", call: commandCall(text, {workflow: command.workflow, text: command.text}, files)};
}
