/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {IMAGE_FILE_EXTENSIONS} from "@shared/constants";
import {FileKind, fileExtension, fileKindOfBase64} from "@shared/utils";
import {AI_ASSISTANT_KEYWORDS, ROLE} from "../../../../../constants";
import {NodeEnvelope} from "../../../../../types/workflow";
import {commandInputEnvelope} from "../../../../../services/commandInput";
import {DATA_SOURCE_TYPES, FileData} from "../../../../nodes/DataSourceNode/types/workflow";
import {buildDataSourceEnvelope, fileDataFromBytes, mimeTypeFromExtension} from "../../../../nodes/DataSourceNode/utils";
import {ChatAttachment, ChatEntry, NOTICE_ROLE} from "../constants";


const TAG = AI_ASSISTANT_KEYWORDS.ATTACHED_FILES;

// What an image becomes for a model that can't read images: Ollama refuses a whole request that holds one.
const IMAGE_LEFT_OUT = "[Left out: the model in use can't read images.]";

export const isImageAttachment = (file: ChatAttachment): boolean => IMAGE_FILE_EXTENSIONS.has(fileExtension(file.name));

/**
 * How the file is carried: by its extension, else by the start of its bytes (`fileKindOfBase64`, so a big file isn't
 * decoded whole); base64 that isn't is bytes.
 */
export function attachmentKind ({name, base64}: Pick<ChatAttachment, "name" | "base64">): FileKind {
    try {
        return fileKindOfBase64(fileExtension(name), base64);
    } catch {
        return "binary";
    }
}

export const attachmentDataUrl = ({base64, mimeType}: ChatAttachment): string => `data:${mimeType};base64,${base64}`;

/** The file's size in bytes, worked out from its base64 (four characters for three bytes, less the padding). */
export function attachmentSize ({base64}: ChatAttachment): number {
    const padding = base64.endsWith("==") ? 2 : Number(base64.endsWith("="));

    return Math.floor(base64.length * 3 / 4) - padding;
}

/** "512 B", "3.4 KB", "12.0 MB". */
export function formatFileSize (bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;

    const kb = bytes / 1024;

    return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

/**
 * A read file as a chat attachment. When the browser gave no type, the one its kind gives (`attachmentKind`: a README is
 * text by its bytes).
 */
export function toAttachment ({name, base64, mimeType}: {name: string; base64: string; mimeType?: string}): ChatAttachment {
    if (mimeType) return {name, base64, mimeType};

    return {name, base64, mimeType: mimeTypeFromExtension(fileExtension(name), attachmentKind({name, base64}))};
}

/** `name`, or `name-2.ext`, `name-3.ext`… when it's taken: every pasted screenshot is "image.png". */
export function uniqueName (name: string, taken: Set<string>): string {
    if (!taken.has(name)) return name;

    const dot = name.lastIndexOf(".");
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    let n = 2;

    while (taken.has(`${stem}-${n}${ext}`)) n++;

    return `${stem}-${n}${ext}`;
}

/** A file left out because its bytes are attached already: its `name`, and the name they're attached `as`. */
export type RepeatedAttachment = {name: string; as: string};

/**
 * The attached files with `added` after them, each named apart from the rest, so the model can tell them apart. A file
 * whose bytes the list holds already, under any name, isn't added again: a copy would go to a command too, and RAG
 * would store it again. `repeated` lists those left out.
 */
export function withAddedAttachments (attached: ChatAttachment[], added: ChatAttachment[]): {files: ChatAttachment[]; repeated: RepeatedAttachment[]} {
    const files = [...attached];
    const repeated: RepeatedAttachment[] = [];
    const taken = new Set(attached.map(file => file.name));

    for (const file of added) {
        const held = files.find(other => other.base64 === file.base64);

        if (held) {
            repeated.push({name: file.name, as: held.name});
            continue;
        }

        const name = uniqueName(file.name, taken);

        taken.add(name);
        files.push({...file, name});
    }

    return {files, repeated};
}

/** "Already attached: \"notes.md\", \"report.pdf\" (as \"report-2023.pdf\")." */
export function alreadyAttachedMessage (repeated: RepeatedAttachment[]): string {
    const names = repeated.map(({name, as}) => (name === as ? `"${name}"` : `"${name}" (as "${as}")`));

    return `Already attached: ${[...new Set(names)].join(", ")}.`;
}

/** The files a message sends: a copy of those attached when its text has @attached-files, none otherwise. */
export const attachmentsFor = (text: string, attached: ChatAttachment[]): ChatAttachment[] | undefined =>
    (text.includes(TAG) ? [...attached] : undefined);

/** The text with @attached-files read out as "the attached file(s)": the files themselves come after the text. */
export const withAttachedFilesNamed = (text: string, count: number): string =>
    text.split(TAG).join(count === 1 ? "the attached file" : "the attached files");

/**
 * A command's text, its files following it: read as withAttachedFilesNamed reads it, but empty when it is nothing but
 * @attached-files, so the workflow gets the files and no question (a RAG workflow then only stores them).
 */
export const commandTextWithFiles = (text: string, count: number): string =>
    (text.trim() === TAG ? "" : withAttachedFilesNamed(text, count));

/**
 * At each entry, the files the latest user message up to it sent: what a command suggested there passes on with
 * @attached-files. References to the messages' own lists, so they stay the same from one render to the next.
 */
export function sentFilesUpTo (entries: ChatEntry[]): (ChatAttachment[] | undefined)[] {
    let latest: ChatAttachment[] | undefined;

    return entries.map((entry) => {
        if (entry.role === ROLE.USER && entry.attachments) latest = entry.attachments;

        return latest;
    });
}

export function latestSentFiles (entries: ChatEntry[]): ChatAttachment[] | undefined {
    const sent = sentFilesUpTo(entries);

    return sent[sent.length - 1];
}

/**
 * A /command message's files, which its workflow read: the AI Buddy's model hears of them by name only, and reads in an
 * earlier message those `shownEarlier` (the question that led to a suggested command, say).
 */
export type SentToCommand = {command: string; shownEarlier: ReadonlySet<ChatAttachment>};

/** The command a /command message ran, and the files it sent. */
export type CommandRun = {command: string; files: ChatAttachment[]};

/** Whether the chat sends the model an image: one a message sent, unless it went to a command (`runs`, by entry). */
export const sendsImages = (entries: ChatEntry[], runs: (CommandRun | undefined)[] = []): boolean =>
    entries.some((entry, index) => entry.role !== NOTICE_ROLE && !runs[index] && entry.attachments?.some(isImageAttachment));

/**
 * Whether a message that sends `file` gives the model what's in it: a text file does, and an image does for a model
 * that `readsImages`; any other file (PDF, Office, audio, …) is only named.
 */
export function showsContent (file: ChatAttachment, readsImages: boolean): boolean {
    const kind = attachmentKind(file);

    return kind === "text" || (kind === "image" && readsImages);
}

/** "notes.md (text, 41.0 KB)". */
const fileSummary = (file: ChatAttachment): string => `${file.name} (${attachmentKind(file)}, ${formatFileSize(attachmentSize(file))})`;

/** "[Files sent to /analyze, not shown to you here: notes.md (text, 41.0 KB), …]", or "shown to you in an earlier message". */
function sentToCommandNote (attachments: ChatAttachment[], {command, shownEarlier}: SentToCommand): string {
    const line = (files: ChatAttachment[], where: string) => (files.length === 0 ? ""
        : `\n\n[${files.length === 1 ? "File" : "Files"} sent to /${command}, ${where}: ${files.map(fileSummary).join(", ")}]`);

    return line(attachments.filter(file => !shownEarlier.has(file)), "not shown to you here")
        + line(attachments.filter(file => shownEarlier.has(file)), "shown to you in an earlier message");
}

/**
 * A user's message with its files, as the AI Buddy's model reads it: the text, then the files the way a Data Source
 * puts them in its text (images numbered, text files in code blocks). Any other file (PDF, Office, audio, …) is only
 * named, since the chat has no tools to read it, and so is an image when the model can't read images. A /command
 * message's files (`sentTo`) are only named, in a line after the text: its workflow read them, and the model answers
 * from its results.
 */
export function messageWithAttachments (text: string, attachments: ChatAttachment[], readsImages: boolean, sentTo?: SentToCommand): string {
    const files = (sentTo ? [] : attachments).map((file): FileData => (!readsImages && isImageAttachment(file)
        ? {name: file.name, content: IMAGE_LEFT_OUT, isToolsPayload: false}
        : fileDataFromBytes({...file, isToolsPayload: false})));
    const {payload} = buildDataSourceEnvelope({
        type: DATA_SOURCE_TYPES.MARKDOWN_AND_FILES,
        value: {text: withAttachedFilesNamed(text, attachments.length) + (sentTo ? sentToCommandNote(attachments, sentTo) : ""), files},
    });

    return String(payload);
}

/**
 * What a /command gets from the chat: what Workflow Input puts out for an outside app that sends the same text and
 * files (images and text files in the text, any other file for tools). Without files, just the text.
 */
export const commandInput = (text: string, attachments: ChatAttachment[] = []): NodeEnvelope =>
    commandInputEnvelope({type: DATA_SOURCE_TYPES.MARKDOWN_AND_FILES, value: {text, files: attachments}});
