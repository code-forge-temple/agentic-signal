/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {TRIPLE_BACKTICK} from "@shared/constants";
import {arrayBufferToBase64,
    attachedImageCount,
    decodeText,
    base64ToBytes,
    FileKind,
    fileExtension,
    fileKind,
    kindByExtension,
    extractFromMarkdown,
    EXTRACTION_TYPE,
    fencedCode,
    fileExtensionToCodeBlockLang,
    markdownFilePrefix,
    markdownImageFilePrefix, errorMessage} from "@shared/utils";
import {AttachedFile} from "@shared/types.gen";
import {NodeEnvelope} from "../../../types/workflow";
import {DATA_SOURCE_TYPES, DataSourceNodeData, FileData, MarkdownAndFilesDataSource} from "./types/workflow";


// svg: for an SVG an earlier version kept as an image.
const IMAGE_MIME_SUBTYPES: Partial<Record<string, string>> = {jpg: "jpeg", svg: "svg+xml"};

export const mimeTypeFromExtension = (ext: string, kind: FileKind = fileKind(ext)): string => {
    if (kind === "image") return `image/${IMAGE_MIME_SUBTYPES[ext] ?? ext}`;

    if (kind === "binary") return "application/octet-stream";

    return ext === "csv" ? "text/csv" : "text/plain";
};

// How a text file's `content` is saved: its language (group 1) and its text (group 2) in a three-backtick code block.
const STORED_CODE_BLOCK = /^```([a-zA-Z0-9]*)\n([\s\S]*)\n```$/;

/**
 * A text file's own text, from the code block its `content` is saved in. Takes everything up to the closing fence
 * at the very end, so a file with code blocks of its own (e.g. Markdown) comes out whole.
 * `undefined` when `content` isn't wrapped in a code block.
 */
export const fileText = (content: string): string | undefined => content.match(STORED_CODE_BLOCK)?.[2];

// How an image's `content` is saved: a Markdown image of its data URL, and nothing else (plain Markdown an earlier
// version kept may start with one).
const STORED_IMAGE = /^!\[.*?\]\(data:image\/[^)]*\)$/;

// How a binary file's `content` is saved: a placeholder naming it.
const BINARY_PLACEHOLDER_START = "[Binary attachment: ";
const binaryPlaceholder = (name: string) => `${BINARY_PLACEHOLDER_START}${name}]`;

/** The files a message only names: set to go into its text, though they're neither text nor images. Their bytes are left out. */
export const namedOnlyFiles = (markdown: string): string[] =>
    markdown.split("\n")
        .filter(line => line.startsWith(BINARY_PLACEHOLDER_START) && line.endsWith("]"))
        .map(line => line.slice(BINARY_PLACEHOLDER_START.length, -1));

/**
 * A kept file's kind, from how it was kept: a Markdown image is an image, a code block is text, whatever the name.
 * Content an earlier version kept goes by its extension, else a placeholder is binary and plain content text.
 */
export const storedFileKind = (file: FileData): FileKind => {
    if (STORED_IMAGE.test(file.content)) return "image";

    if (fileText(file.content) !== undefined) return "text";

    return kindByExtension(fileExtension(file.name)) ?? (file.content.startsWith(BINARY_PLACEHOLDER_START) ? "binary" : "text");
};

/**
 * A file's `content` as a message carries it: a text file's code block fenced anew (fencedCode), so a file with code
 * blocks of its own stays one block; an image or a placeholder as it is. The saved `content` keeps three backticks.
 * Plain text an earlier version kept is fenced too: without a fence, the file would end at its first blank line.
 */
const messageFileContent = (content: string, kind: FileKind): string => {
    if (kind !== "text") return content;

    const [, lang, text] = content.match(STORED_CODE_BLOCK) ?? [content, "", content];

    return fencedCode(text, lang);
};

/**
 * The file's bytes as base64. Workflows saved before every attached file kept its `base64` have only the
 * Markdown `content`: a text file's code block or an image's data URL, both rebuilt here. A binary file
 * (PDF, DOCX, …) can't be rebuilt from its placeholder text, so it returns `undefined`.
 */
export const fileBase64 = (file: FileData): string | undefined => {
    if (file.base64 !== undefined) return file.base64;

    const kind = storedFileKind(file);

    if (kind === "image") return extractFromMarkdown(file.content, EXTRACTION_TYPE.IMAGE)[0]?.split(",")[1];

    if (kind === "binary") return undefined;

    return arrayBufferToBase64(new TextEncoder().encode(fileText(file.content) ?? file.content).buffer);
};

const toArray = (x: unknown): unknown[] => x === undefined ? [] : (Array.isArray(x) ? x : [x]);

/**
 * A file, given as its bytes, the way Data Source keeps an attached one: an image as a Markdown image, a
 * text file as a code block, any other file (PDF, DOCX, audio, …) as a placeholder and sent to tools only unless
 * `isToolsPayload` says otherwise. A file whose extension says nothing is text when its bytes read as text.
 * Throws when `base64` isn't base64.
 */
export const fileDataFromBytes = (
    {name, base64, mimeType, isToolsPayload}: {name: string; base64: string; mimeType?: string; isToolsPayload?: boolean}
): FileData => {
    const ext = fileExtension(name);
    // Decoded even when only the bytes are kept, so bad base64 is caught here rather than by a tool later.
    const bytes = base64ToBytes(base64);
    const kind = fileKind(ext, bytes);
    const type = mimeType || mimeTypeFromExtension(ext, kind);
    const isBinary = kind === "binary";
    const content = kind === "image"
        ? `![${name}](data:${type};base64,${base64})`
        : isBinary
            ? binaryPlaceholder(name)
            : `${TRIPLE_BACKTICK}${fileExtensionToCodeBlockLang(ext)}\n${decodeText(bytes)}\n${TRIPLE_BACKTICK}`;

    return {name, content, base64, mimeType: type, isToolsPayload: isToolsPayload ?? isBinary};
};

/**
 * What a Data Source puts out: its own content, JSON or text with files, together with what came from upstream.
 * Files go into the text, except tools-only ones, which go to `toolsPayload`. Throws when the JSON doesn't
 * parse or a tools-only file has no data to send.
 */
export function buildDataSourceEnvelope (dataSource: DataSourceNodeData["dataSource"], upstream?: NodeEnvelope): NodeEnvelope {
    return dataSource.type === DATA_SOURCE_TYPES.JSON ? jsonEnvelope(dataSource.value, upstream) : markdownEnvelope(dataSource.value, upstream);
}

/** The envelope, with its tools files when there are any. */
const envelopeWith = (payload: unknown, toolsPayload: unknown[]): NodeEnvelope => ({payload, ...(toolsPayload.length > 0 ? {toolsPayload} : {})});

function jsonEnvelope (value: string | undefined, upstream?: NodeEnvelope): NodeEnvelope {
    const up = upstream?.payload;
    let own: unknown;

    try {
        own = JSON.parse(value || "{}");
    } catch (e) {
        throw new Error("Invalid JSON data: " + (errorMessage(e)));
    }

    // Upstream and own are kept as distinct array elements rather than merged —
    // an object-spread merge would silently drop upstream keys on collision.
    // JSON mode never contributes its own new tools attachments.
    const payload = up === undefined
        ? own
        : typeof up === 'string'
            ? [own, ...toArray(up)]
            : [...toArray(up), own];

    return envelopeWith(payload, toArray(upstream?.toolsPayload));
}

/**
 * The attached files: images and text files added to the text (images numbered from `firstImage`), tools-only files as
 * attachments. Throws when a tools-only file was saved without its data.
 */
function markdownFiles (files: FileData[], firstImage: number): {text: string; tools: AttachedFile[]} {
    let text = "";
    let imageCounter = firstImage;
    const tools: AttachedFile[] = [];
    const filesWithoutData: string[] = [];

    for (const file of files) {
        const kind = storedFileKind(file);

        // isToolsPayload=undefined means infer from how it was kept (backward compat with saved workflows)
        if (file.isToolsPayload ?? kind === "binary") {
            const base64 = fileBase64(file);

            if (base64 === undefined) filesWithoutData.push(file.name);
            else tools.push({name: file.name, base64, mimeType: file.mimeType || mimeTypeFromExtension(fileExtension(file.name), kind)});

            continue;
        }

        const prefix = kind === "image" ? markdownImageFilePrefix(imageCounter++, file.name) : markdownFilePrefix(file.name);

        text += `\n\n${prefix}${messageFileContent(file.content, kind)}\n\n`;
    }

    if (filesWithoutData.length > 0) {
        throw new Error(`No file data saved for ${filesWithoutData.map(name => `"${name}"`).join(", ")} — remove the file and attach it again.`);
    }

    return {text, tools};
}

function markdownEnvelope (value: MarkdownAndFilesDataSource["value"] | undefined, upstream?: NodeEnvelope): NodeEnvelope {
    const up = upstream?.payload;
    // Numbered on from the images of the text it's joined to, so no two have the same number.
    const files = markdownFiles(value?.files || [], typeof up === "string" ? attachedImageCount(up) + 1 : 1);
    const own = (value?.text || "") + files.text;

    // Both naturally textual — join into one document rather than keeping separate
    // array elements. Otherwise, upstream is kept distinct (spread if already an
    // array, wrapped as one element otherwise) with own appended last.
    const payload = up === undefined
        ? own
        : typeof up === 'string'
            ? up + own
            : [...toArray(up), own];

    return envelopeWith(payload, [...toArray(upstream?.toolsPayload), ...files.tools]);
}
