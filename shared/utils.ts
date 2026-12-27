import {BINARY_FILE_EXTENSIONS, CODE_BLOCK_LANG_BY_EXTENSION, DEFAULT_RAG_COLLECTION, IMAGE_FILE_EXTENSIONS, TEXT_OR_VIDEO_EXTENSIONS} from "./constants.ts";


export const EXTRACTION_TYPE = {
    IMAGE: 'IMAGE',
    CODE_BLOCK: 'CODE_BLOCK',
} as const;

export type EXTRACTION_TYPE = typeof EXTRACTION_TYPE[keyof typeof EXTRACTION_TYPE];

export const extractFromMarkdown = (markdown: string, type: EXTRACTION_TYPE): string[] => {
    const results: string[] = [];

    if (type === EXTRACTION_TYPE.IMAGE) {
        const imageRegex = /!\[[^\]]*\]\((data:[^)]*)\)/g;
        let match;

        while ((match = imageRegex.exec(markdown)) !== null) {
            results.push(match[1]);
        }
    }

    if (type === EXTRACTION_TYPE.CODE_BLOCK) {
        const codeBlockRegex = /```[a-zA-Z0-9]*\n([\s\S]*?)\n```/g;
        let match;

        while ((match = codeBlockRegex.exec(markdown)) !== null) {
            results.push(match[1]);
        }
    }

    return results;
};

// The headings a message's attachments are written under (markdownFilePrefix, markdownImageFilePrefix), after a blank
// line or at the very start (a Slack message with files and no text starts with one); group 1 is a text file's name,
// groups 2 and 3 an image's number and name. A name runs to the end of its heading line, so quotes and parentheses in it ('my "draft".md',
// 'photo (1).png') are part of it. Only these split a message: a document's own "### " headings, and any heading in the
// text, are text; so is one of these inside an attached file, which is read to its end before the next is looked for.
const ATTACHMENT_HEADING = /(?:^|\n\n)### (?:File name "([^\n]+)"|Image (\d+) \(file name "?([^\n]*?)"?\) attached)\n/g;
// A text file's opening fence, right where its content starts (sticky): three backticks or more (group 1), then its
// language.
const OPENING_FENCE = /(`{3,})[^`\n]*\n/y;

/**
 * `text` in a code block that nothing in it can close: its fence is one backtick longer than the longest run of
 * backticks in the text, and at least three. So a Markdown file with code blocks of its own stays one block.
 */
export function fencedCode (text: string, lang = ""): string {
    const longestRun = (text.match(/`+/g) ?? []).reduce((longest, run) => Math.max(longest, run.length), 0);
    const fence = "`".repeat(Math.max(3, longestRun + 1));

    return `${fence}${lang}\n${text}\n${fence}`;
}

/**
 * Where the attachment whose content starts at `from` (right after its heading) ends: a text file at the first line of
 * only as many backticks as its opening fence or more (fencedCode puts none inside), so what follows (another file, a
 * message's suffix with code blocks of its own) isn't the file's; anything else (an image, a placeholder line) at the
 * first blank line. Positions, not copies: a message can hold many files and images of megabytes.
 */
function attachmentEnd (markdown: string, from: number): number {
    const openingFence = new RegExp(OPENING_FENCE);

    openingFence.lastIndex = from;
    const opening = openingFence.exec(markdown);

    if (!opening) {
        const blankLine = markdown.indexOf("\n\n", from);

        return blankLine === -1 ? markdown.length : blankLine;
    }

    const closingFence = new RegExp(`\\n\`{${opening[1].length},}[ \\t]*(?=\\n|$)`, "g");

    // From the opening line's own line break, so a closing fence right under it (an empty file) is found too.
    closingFence.lastIndex = from + opening[0].length - 1;
    const closing = closingFence.exec(markdown);

    return closing ? closing.index + closing[0].length : markdown.length;
}

type AttachmentSection = {fileName?: string; image?: number; imageName?: string; start: number; end: number; content: string};

/** A message's attachments, in order: where each starts (its heading) and ends, its content, and its name as a text file or an image. */
function attachmentSections (markdown: string): AttachmentSection[] {
    const sections: AttachmentSection[] = [];
    const headings = new RegExp(ATTACHMENT_HEADING);

    for (let heading = headings.exec(markdown); heading; heading = headings.exec(markdown)) {
        const contentStart = heading.index + heading[0].length;
        const end = attachmentEnd(markdown, contentStart);

        sections.push({
            fileName: heading[1],
            image: heading[2] === undefined ? undefined : Number(heading[2]),
            imageName: heading[3],
            start: heading.index,
            end,
            content: markdown.slice(contentStart, end).trim(),
        });
        // The next heading after this attachment, never one inside it.
        headings.lastIndex = end;
    }

    return sections;
}

/**
 * The text files in a message built by DataSourceNode (markdownFilePrefix sections), as {name, content}: what the RAG
 * node ingests. Images aren't files here.
 */
export const extractFileBlocksFromMarkdown = (markdown: string): Array<{name: string; content: string}> =>
    attachmentSections(markdown).flatMap(({fileName, content}) => (fileName === undefined ? [] : [{name: fileName, content}]));

export type AttachedSection = {
    name: string;
    /** The number an image has in its heading; none for a text file. */
    image?: number;
    /** The file as the message has it, under its heading. */
    markdown: string;
};

/** A message's attachments, text files and images. */
export const attachedSections = (markdown: string): AttachedSection[] =>
    attachmentSections(markdown).map(({fileName, image, imageName, start, end}) => ({name: fileName ?? imageName ?? "", image, markdown: markdown.slice(start, end).trim()}));

/** How many images a message has attached. */
export const attachedImageCount = (markdown: string): number =>
    attachmentSections(markdown).filter(({fileName}) => fileName === undefined).length;

/** The text before a message's first attachment (all of it when there's none): the RAG node's query. */
export const extractQueryFromMarkdown = (markdown: string): string => markdown.slice(0, attachmentSections(markdown)[0]?.start).trim();

/**
 * The message without its text files, everything else kept (the text, images, what follows the files): what an LLM
 * gets when a RAG node took the files, so they don't fill its context window.
 */
export function withoutFileBlocks (markdown: string): string {
    let kept = "";
    let from = 0;

    for (const {fileName, start, end} of attachmentSections(markdown)) {
        if (fileName === undefined) continue;

        kept += markdown.slice(from, start);
        from = end;
    }

    return kept + markdown.slice(from);
}

export const isObject = (value: unknown): value is Record<string, unknown> => {
    return typeof value === "object" && value !== null;
}

// A Map, so that "constructor" and the like are just unknown extensions.
const CODE_BLOCK_LANG = new Map(Object.entries(CODE_BLOCK_LANG_BY_EXTENSION));

export const fileExtensionToCodeBlockLang = (extension: string | undefined): string => {
    return CODE_BLOCK_LANG.get(extension?.toLowerCase() || '') ?? '';
};

/**
 * How the app carries a file: a text file in a code block, an image as an image, and any other file as its bytes,
 * for tools (a model sees only its name).
 */
export type FileKind = "text" | "image" | "binary";

/**
 * A file's kind by its extension alone; undefined when the extension says nothing (none, one no list has, or one a text
 * type shares with a video type: ts, mts).
 */
export const kindByExtension = (extension: string): FileKind | undefined => {
    if (IMAGE_FILE_EXTENSIONS.has(extension)) return "image";

    if (TEXT_OR_VIDEO_EXTENSIONS.has(extension)) return undefined;

    if (CODE_BLOCK_LANG.has(extension)) return "text";

    return BINARY_FILE_EXTENSIONS.has(extension) ? "binary" : undefined;
};

// An MPEG transport stream comes in packets that each start with this byte: 188 bytes apart, or 192 where each packet
// carries a 4-byte timestamp first (Blu-ray, AVCHD camcorders).
const TS_SYNC_BYTE = 0x47;
const TS_PACKETS = [{size: 188, start: 0}, {size: 192, start: 4}];
// How much of a file isTransportStream reads (about 21 packets), and the fewest packets it takes for a stream: text
// with a "G" at three packet starts is rare, at every one in 4 KB it doesn't happen.
const TS_SNIFF_BYTES = 4096;
const TS_MIN_PACKETS = 3;

/** Where packets of `size`, the first at `start`, begin in the first `length` bytes. */
function packetStarts (length: number, {size, start}: {size: number; start: number}): number[] {
    const count = length > start ? Math.ceil((length - start) / size) : 0;

    return Array.from({length: count}, (_, packet) => start + packet * size);
}

/** Whether bytes start as an MPEG transport stream (a .ts recording, an .mts clip): every packet in their first 4 KB. */
export function isTransportStream (bytes: Uint8Array): boolean {
    const length = Math.min(bytes.length, TS_SNIFF_BYTES);

    return TS_PACKETS.some(packets => {
        const starts = packetStarts(length, packets);

        return starts.length >= TS_MIN_PACKETS && starts.every(at => bytes[at] === TS_SYNC_BYTE);
    });
}

// How much of a file the text checks read: enough to tell, and quick on a big file.
const TEXT_SNIFF_BYTES = 64 * 1024;

function isUtf8Text (bytes: Uint8Array): boolean {
    try {
        // `stream` when only the start is read: a character cut off where the slice ends isn't an error. Read whole, a
        // file has to end in a whole character.
        const text = new TextDecoder("utf-8", {fatal: true}).decode(bytes.subarray(0, TEXT_SNIFF_BYTES), {stream: bytes.length > TEXT_SNIFF_BYTES});

        return !text.includes("\u0000");
    } catch {
        return false;
    }
}

/**
 * The control bytes text in an 8-bit encoding holds: those the Unix `file` command takes for text (bell, backspace, tab,
 * line feed, vertical tab, form feed, carriage return, escape: an old printout's overstrikes, a page break, a log's
 * colours), and Ctrl-Z, DOS's end-of-file mark, which old Windows tools put after the last line.
 */
const TEXT_CONTROL_BYTES = new Set([0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x1a, 0x1b]);

/** Whether bytes are text in an 8-bit encoding (Windows-1252, say): no control bytes but those text holds. */
const isEightBitText = (bytes: Uint8Array): boolean => bytes.subarray(0, TEXT_SNIFF_BYTES).every(byte => byte >= 0x20 || TEXT_CONTROL_BYTES.has(byte));

// The byte order marks of UTF-16, the "Unicode" of Windows Notepad and PowerShell 5's `>`.
const UTF16_MARKS = [{first: 0xff, second: 0xfe, encoding: "utf-16le"}, {first: 0xfe, second: 0xff, encoding: "utf-16be"}];

const utf16Encoding = (bytes: Uint8Array): string | undefined => UTF16_MARKS.find(({first, second}) => bytes[0] === first && bytes[1] === second)?.encoding;

/** Whether bytes start with UTF-16's byte order mark: text, though with a NUL byte in every English character. */
const hasUtf16Mark = (bytes: Uint8Array): boolean => utf16Encoding(bytes) !== undefined;

/**
 * Whether bytes read as text, judged on their start: UTF-16 by its byte order mark, UTF-8 with no NUL character, or text
 * in an 8-bit encoding (an old README with an "é" in Windows-1252). Binary data nearly always holds a NUL byte or another
 * control byte.
 */
export const looksLikeText = (bytes: Uint8Array): boolean => hasUtf16Mark(bytes) || isUtf8Text(bytes) || isEightBitText(bytes);

const REPLACEMENT_CHARACTER = 0xfffd;

/**
 * Whether text a lenient UTF-8 read gave is UTF-8 with a few bad bytes (a log cut mid-character, a stray byte): more
 * real characters past ASCII than bad bytes, each read as the replacement character. Text in an 8-bit encoding read so
 * is bad bytes and next to nothing else.
 */
function isMostlyUtf8 (text: string): boolean {
    let balance = 0;

    for (let index = 0; index < text.length; index++) {
        const code = text.charCodeAt(index);

        if (code === REPLACEMENT_CHARACTER) balance--;
        else if (code > 0x7f) balance++;
    }

    return balance > 0;
}

/**
 * A text file's bytes as text: UTF-16 when they start with its byte order mark (dropped), UTF-8 when they are, or are
 * but for a few bad bytes (each a "�"), else Windows-1252, so an old file's accents survive.
 */
export function decodeText (bytes: Uint8Array): string {
    const utf16 = utf16Encoding(bytes);

    if (utf16) return new TextDecoder(utf16).decode(bytes);

    try {
        return new TextDecoder("utf-8", {fatal: true}).decode(bytes);
    } catch {
        const lenient = new TextDecoder("utf-8").decode(bytes);

        return isMostlyUtf8(lenient) ? lenient : new TextDecoder("windows-1252").decode(bytes);
    }
}

/** Whether bytes hold a NUL byte in their start: video and other binary data do, text in an 8-bit encoding never. */
export const hasNulByte = (bytes: Uint8Array): boolean => bytes.subarray(0, TEXT_SNIFF_BYTES).includes(0);

/**
 * Whether a ts or mts is video: a transport stream by its packets, or any other (a DVB recording's 204-byte packets, one
 * cut mid-packet) by a NUL byte, unless it starts with UTF-16's byte order mark (TypeScript saved as Notepad's
 * "Unicode"). The packets come first, so a recording whose first bytes happen to be the mark is still video.
 */
const isTsVideo = (bytes: Uint8Array): boolean => isTransportStream(bytes) || (!hasUtf16Mark(bytes) && hasNulByte(bytes));

/**
 * A file's kind by its bytes, for an extension that says nothing. A ts or mts is TypeScript unless the bytes are video;
 * any other file is text when the bytes read as text. Without the bytes, a file is carried as bytes.
 */
function kindByBytes (extension: string, bytes: Uint8Array | undefined): FileKind {
    if (!bytes) return "binary";

    const isText = TEXT_OR_VIDEO_EXTENSIONS.has(extension) ? !isTsVideo(bytes) : looksLikeText(bytes);

    return isText ? "text" : "binary";
}

/**
 * A file's kind: by its extension, else (an extension no list has, or none: README, Dockerfile; or ts and mts, which
 * may be video) by its `bytes` (`kindByBytes`).
 */
export const fileKind = (extension: string, bytes?: Uint8Array): FileKind => kindByExtension(extension) ?? kindByBytes(extension, bytes);

// The base64 of the bytes `looksLikeText` reads: four characters for every three bytes.
const TEXT_SNIFF_BASE64_CHARS = Math.ceil(TEXT_SNIFF_BYTES / 3) * 4;

/**
 * `fileKind` for a file given as base64, without decoding all of a big one: only the start, and only when the
 * extension says nothing. Twice the characters are taken first, so line breaks in the base64 (MIME wraps it) still
 * leave enough once they're taken out. Throws on text that isn't base64.
 */
export function fileKindOfBase64 (extension: string, base64: string): FileKind {
    const start = base64.slice(0, TEXT_SNIFF_BASE64_CHARS * 2).replace(/\s/g, "").slice(0, TEXT_SNIFF_BASE64_CHARS);

    return kindByExtension(extension) ?? kindByBytes(extension, base64ToBytes(start));
}

export const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;

    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }

    return globalThis.btoa(binary);
};

/** Throws on text that isn't base64. */
export const base64ToBytes = (base64: string): Uint8Array => Uint8Array.from(globalThis.atob(base64), c => c.charCodeAt(0));

/** A file name's own extension, lower-cased; empty when it has none ("Makefile", "pdf"). */
export const fileExtension = (name: string): string => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : "");

export const markdownImageFilePrefix = (index: number, fileName: string): string => `### Image ${index} (file name "${fileName}") attached\n`;

export const markdownFilePrefix = (fileName: string): string => `### File name "${fileName}"\n`;

/**
 * An error's message, or the thrown value as text when it isn't an Error. A cause (an Error or text) follows the message
 * unless the message holds it already: a failed fetch says only "fetch failed", and the address and the reason
 * ("connection refused", "no such host") are in its cause.
 */
export function errorMessage (error: unknown): string {
    return messageWithCauses(error, new Set());
}

// `seen` holds the errors met on the chain so far: a cause that loops back to one of them ends it.
function messageWithCauses (error: unknown, seen: Set<Error>): string {
    if (!(error instanceof Error)) return String(error);

    seen.add(error);

    const causeText = causeMessage("cause" in error ? error.cause : undefined, seen);

    return causeText && !error.message.includes(causeText) ? `${error.message}: ${causeText}` : error.message;
}

function causeMessage (cause: unknown, seen: Set<Error>): string {
    if (cause instanceof Error) return seen.has(cause) ? "" : messageWithCauses(cause, seen);

    return typeof cause === "string" ? cause : "";
}

/**
 * Why a request to the Weaviate server at `url` got no answer, from the error fetch threw: fetch throws only then (a
 * refused connection, an unknown host, a timeout; in a browser, also an answer it may not read), never for an error
 * Weaviate answers with.
 */
export const weaviateUnreachable = (url: string, error: unknown): string => `Could not reach the Weaviate server at ${url}: ${errorMessage(error)}`;

/**
 * The Weaviate class a RAG collection's chunks are kept in: its name (rag_collection when none is typed) with only
 * letters and digits kept and the first one uppercase, as Weaviate requires (Rag before a leading digit, since a class
 * starts with a letter); RagCollection when nothing is left. So "my_docs", "my-docs" and "my docs" are all the class
 * Mydocs: one collection. Its meta class is that name with "Meta" after it. The server writes by this rule and the RAG
 * node reads by it, so they always mean the same collection.
 */
export const ragClassName = (collectionName: string): string => {
    const safe = (collectionName || DEFAULT_RAG_COLLECTION).replace(/[^a-zA-Z0-9]/g, "");

    if (!safe) return "RagCollection";

    return /^[0-9]/.test(safe) ? `Rag${safe}` : safe.charAt(0).toUpperCase() + safe.slice(1);
};

/**
 * Whether a Weaviate class holds a RAG collection's file list (its meta class: the collection's class with "Meta" after
 * it), not chunks. "Meta" alone is no collection's meta class: it's the class of a collection named "meta".
 */
export const isRagMetaClass = (className: string): boolean => className !== "Meta" && className.endsWith("Meta");

/**
 * The header that carries a Weaviate API key, none without a key. Weaviate reads the key only as a bearer token: it
 * ignores X-Weaviate-Api-Key (the key for its hosted embedding service) and takes such a request as anonymous. Spaces
 * around a pasted key are dropped; a key of spaces is none, since a Weaviate without authentication refuses any key.
 */
export function weaviateAuthHeaders (apiKey: string | undefined): Record<string, string> {
    const key = apiKey?.trim();

    return key ? {Authorization: `Bearer ${key}`} : {};
}

/**
 * A RAG owner key's fingerprint (SHA-256, hex), the only form of the key a collection's meta keeps: whoever can read
 * Weaviate learns nothing they could type in. Empty for no key.
 */
export async function ragOwnerKeyHash (ownerKey: string | undefined): Promise<string> {
    if (!ownerKey) return "";

    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`agentic-signal.rag-owner:${ownerKey}`));

    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Whether a node with `ownerKey` may change a collection (add to it, replace its files, change its model, delete it):
 * one whose meta holds no key fingerprint is open to all; one that holds one only to the same key. Querying needs none.
 */
export async function mayChangeRagCollection (storedKeyHash: string | null | undefined, ownerKey: string | undefined): Promise<boolean> {
    return !storedKeyHash || storedKeyHash === await ragOwnerKeyHash(ownerKey);
}
