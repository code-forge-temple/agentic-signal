/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, expectTypeOf, it} from 'vitest';
import {getField, withDefaults} from './utils';
import {
    base64ToBytes,
    decodeText,
    errorMessage,
    fileKindOfBase64,
    isTransportStream,
    kindByExtension,
    looksLikeText,
    extractFileBlocksFromMarkdown,
    extractQueryFromMarkdown,
    fencedCode,
    fileExtension,
    fileExtensionToCodeBlockLang,
    fileKind,
    markdownFilePrefix,
    markdownImageFilePrefix,
    mayChangeRagCollection,
    ragOwnerKeyHash,
    weaviateAuthHeaders,
    withoutFileBlocks,
} from '@shared/utils';


describe('getField', () => {
    it('reads a key that has a value, from objects and arrays alike', () => {
        expect(getField({a: 0}, 'a', 9)).toBe(0);
        expect(getField({a: false}, 'a', true)).toBe(false);
        expect(getField({a: 'x'}, 'a', 'f')).toBe('x');
        expect(getField(['z'], '0', 'f')).toBe('z');
        expect(getField(Object.create({inherited: 'p'}), 'inherited', 'f')).toBe('p');
    });

    it('falls back for a missing, undefined, null or empty value, or a source that isn\'t an object', () => {
        for (const value of [undefined, null, '']) expect(getField({a: value}, 'a', 'f')).toBe('f');

        expect(getField({}, 'a', 'f')).toBe('f');

        for (const source of [null, undefined, 'abc', 3, true]) expect(getField(source, 'length', 'f')).toBe('f');
    });
});

describe('withDefaults', () => {
    it('fills in a default for each prop missing or undefined, and keeps the rest, falsy ones too', () => {
        const defaults = {size: 'm', count: 3, on: true};

        expect(withDefaults({}, defaults)).toEqual({size: 'm', count: 3, on: true});
        const props: {size?: string; count?: number; on?: boolean; extra?: null} = {size: undefined, count: 0, on: false, extra: null};

        expect(withDefaults(props, defaults)).toEqual({size: 'm', count: 0, on: false, extra: null});
        expect(withDefaults({size: '', count: 1}, defaults)).toEqual({size: '', count: 1, on: true});
    });

    it('types each defaulted prop as the props declare it, not as the literal type of its default', () => {
        const props: {mode?: 'json' | 'markdown'; on?: boolean; label?: string} = {};
        const filled = withDefaults(props, {mode: 'json', on: false} as const);

        expectTypeOf(filled.mode).toEqualTypeOf<'json' | 'markdown'>();
        expectTypeOf(filled.on).toEqualTypeOf<boolean>();
        expectTypeOf(filled.label).toEqualTypeOf<string | undefined>();
    });
});

describe('errorMessage', () => {
    // As Deno's fetch makes them; the app's TypeScript (ES2020) has no Error constructor that takes a cause.
    const withCause = (error: Error, cause: unknown) => Object.assign(error, {cause});

    it('gives an error\'s message, or a thrown value as text', () => {
        expect(errorMessage(new Error('boom'))).toBe('boom');
        expect(errorMessage('plain')).toBe('plain');
        expect(errorMessage(42)).toBe('42');
    });

    it('adds the cause a failed fetch keeps its address and reason in, down the chain', () => {
        const refused = new Error('error sending request for url (http://localhost:9090/v1/meta): tcp connect error: connection refused');

        expect(errorMessage(withCause(new TypeError('fetch failed'), refused))).toBe(`fetch failed: ${refused.message}`);
        expect(errorMessage(withCause(new Error('outer'), withCause(new Error('middle'), 'root')))).toBe('outer: middle: root');
    });

    it('stops at a cause that loops back on the chain, instead of overflowing the stack', () => {
        const self = new Error('self');
        const outer = new Error('outer');
        const inner = withCause(new Error('inner'), outer);

        expect(errorMessage(withCause(self, self))).toBe('self');
        expect(errorMessage(withCause(outer, inner))).toBe('outer: inner');
    });

    it('leaves out a cause the message holds already, or one that isn\'t an error or text', () => {
        expect(errorMessage(withCause(new Error('RAG failed: timeout'), new Error('timeout')))).toBe('RAG failed: timeout');
        expect(errorMessage(withCause(new Error('boom'), {code: 7}))).toBe('boom');
    });
});

describe('fileExtension', () => {
    it('is the last extension, lower-cased; empty for a name without one', () => {
        expect(fileExtension('a.B.PDF')).toBe('pdf');
        expect(fileExtension('.env')).toBe('env');

        for (const name of ['pdf', 'Makefile', 'trailing.', '']) expect(fileExtension(name), name).toBe('');
    });
});

describe('fileKind', () => {
    it('reads the known text types as text, the newer ones too', () => {
        for (const ext of ['md', 'tsx', 'csv', 'env', 'go', 'rs', 'php', 'rb', 'jsx', 'toml', 'tsv', 'htm', 'gitignore']) expect(fileKind(ext), ext).toBe('text');
    });

    it('reads images as images, but SVG as the XML it is', () => {
        for (const ext of ['png', 'jpg', 'webp']) expect(fileKind(ext), ext).toBe('image');

        expect(fileKind('svg')).toBe('text');
        expect(fileExtensionToCodeBlockLang('svg')).toBe('xml');
    });

    it('carries every other file as bytes when its bytes aren\'t given: Office, audio, video, programs, no extension, odd names', () => {
        for (const ext of ['pdf', 'docx', 'zip', 'mp3', 'mp4', 'mts', 'exe', '', 'constructor', 'toString']) expect(fileKind(ext), ext).toBe('binary');
    });

    it('judges a file whose extension says nothing by its bytes: UTF-8, or UTF-16 with its mark, is text; binary data is bytes', () => {
        const utf8 = (text: string) => new TextEncoder().encode(text);

        expect(fileKind('', utf8('# Readme\nZoë was here.'))).toBe('text');
        expect(fileKind('weird', utf8('key = value'))).toBe('text');
        expect(fileKind('', new Uint8Array([72, 105, 0, 1]))).toBe('binary');
        // UTF-16 ("A"): text by its byte order mark, though a NUL byte is in every character of English text.
        expect(fileKind('', new Uint8Array([0xff, 0xfe, 0x41, 0x00]))).toBe('text');
        expect(fileKind('', new Uint8Array([0xfe, 0xff, 0x00, 0x41]))).toBe('text');
        expect(fileKind('', new Uint8Array([0x41, 0x00]))).toBe('binary');
        // A PNG's start: its signature, made of bytes text may hold, then its first chunk's length, with NUL bytes.
        expect(fileKind('', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]))).toBe('binary');
    });

    it('lets the bytes decide a .ts or .mts: TypeScript\'s extensions, and video\'s too', () => {
        const code = new TextEncoder().encode('export const a = 1;');

        expect(fileKind('ts', code)).toBe('text');
        expect(fileKind('mts', code)).toBe('text');
        expect(fileExtensionToCodeBlockLang('mts')).toBe('typescript');
        expect(fileKind('ts', transportStream(188, 0))).toBe('binary');
        expect(fileKind('mts', transportStream(192, 4))).toBe('binary');
        expect(fileKind('ts')).toBe('binary');
    });

    it('takes text that isn\'t UTF-8 (a Windows-1252 "é" in a comment) for text, in a .ts and under an unknown extension or none alike', () => {
        const cp1252 = new Uint8Array([0x2f, 0x2f, 0x20, 0x63, 0x61, 0x66, 0xe9, 0x0a, 0x6c, 0x65, 0x74, 0x20, 0x61, 0x3b]);

        expect(looksLikeText(cp1252)).toBe(true);
        expect(fileKind('ts', cp1252)).toBe('text');
        expect(fileKindOfBase64('mts', btoa(String.fromCharCode(...cp1252)))).toBe('text');
        expect(fileKind('weird', cp1252)).toBe('text');
        expect(fileKind('', cp1252)).toBe('text');
        // Not UTF-8, and a control byte text doesn't hold: bytes.
        expect(fileKind('weird', new Uint8Array([...cp1252, 0x01]))).toBe('binary');
    });

    it('takes 8-bit text with the control bytes text holds for text: a page break, a log\'s colours, DOS\'s end-of-file mark', () => {
        const cafe = [0x63, 0x61, 0x66, 0xe9];
        // A form feed before page 2; an escape starting a colour code (red); a line break, then Ctrl-Z ending the file.
        const endings = [[0x0c, 0x32], [0x1b, 0x5b, 0x33, 0x31, 0x6d], [0x0d, 0x0a, 0x1a]];

        for (const ending of endings) expect(fileKind('', new Uint8Array([...cafe, ...ending])), String(ending)).toBe('text');
    });

    it('takes a .ts video the packet check misses (204-byte DVB packets, a recording cut mid-packet) for bytes, by its NUL bytes', () => {
        // Packets as video has them: mostly zeros after the 0x47.
        const packets = (size: number) => {
            const bytes = new Uint8Array(30 * size);

            for (let packet = 0; packet < 30; packet++) bytes[packet * size] = 0x47;

            return bytes;
        };
        const dvb = packets(204);
        const cut = packets(188).subarray(100);

        expect(isTransportStream(dvb)).toBe(false);
        expect(isTransportStream(cut)).toBe(false);
        expect(fileKind('ts', dvb)).toBe('binary');
        expect(fileKind('mts', cut)).toBe('binary');
    });

    it('takes a .ts saved in UTF-16 (Notepad\'s "Unicode") for TypeScript by its byte order mark, though it has NUL bytes', () => {
        // Each letter's byte with a NUL: after it in little-endian UTF-16, before it in big-endian.
        const code = [...'export const a = 1;'].map(char => char.charCodeAt(0));

        expect(fileKind('ts', new Uint8Array([0xff, 0xfe, ...code.flatMap(byte => [byte, 0])]))).toBe('text');
        expect(fileKind('mts', new Uint8Array([0xfe, 0xff, ...code.flatMap(byte => [0, byte])]))).toBe('text');

        // A recording whose 4-byte timestamp happens to start with the mark: its packets are checked first.
        const stream = transportStream(192, 4);

        stream.set([0xff, 0xfe]);
        expect(fileKind('mts', stream)).toBe('binary');
    });

    it('goes by the extension when a list knows it, whatever the bytes', () => {
        const text = new TextEncoder().encode('just text');

        expect(fileKind('pdf', text)).toBe('binary');
        expect(fileKind('cts', new Uint8Array([0, 1]))).toBe('text');
        expect(kindByExtension('md')).toBe('text');
        expect(kindByExtension('weird')).toBeUndefined();
        expect(kindByExtension('ts')).toBeUndefined();
    });
});

// The start of an MPEG transport stream: `count` packets of `size` bytes (4 KB of them by default), each with its 0x47
// at `start`. The rest is spaces, so only those bytes tell it from text.
function transportStream (size: number, start: number, count = Math.ceil(4096 / size)): Uint8Array {
    const bytes = new Uint8Array(count * size).fill(0x20);

    for (let packet = 0; packet < count; packet++) bytes[start + packet * size] = 0x47;

    return bytes;
}

describe('isTransportStream', () => {
    it('knows a stream by a 0x47 at every packet start in its first 4 KB, 188 or 192 bytes apart', () => {
        expect(isTransportStream(transportStream(188, 0))).toBe(true);
        expect(isTransportStream(transportStream(192, 4))).toBe(true);
        expect(isTransportStream(transportStream(188, 0, 3))).toBe(true);
    });

    it('takes neither text nor a stream cut too short for three packets for one', () => {
        expect(isTransportStream(new TextEncoder().encode('export const a = 1;\n'.repeat(30)))).toBe(false);
        expect(isTransportStream(transportStream(188, 0).subarray(0, 300))).toBe(false);
    });

    it('takes text with a "G" at the first three packet starts, and no further, for text', () => {
        const text = new Uint8Array(4096).fill(0x20);

        [0, 188, 376].forEach(index => { text[index] = 0x47; });
        expect(isTransportStream(text)).toBe(false);
        expect(fileKind('ts', text)).toBe('text');
    });
});

describe('looksLikeText', () => {
    // Each starts with a 0x01, a control byte 8-bit text doesn't hold (UTF-8 text may: any but NUL), so only the UTF-8
    // test can take it.
    it('reads only the start of a big file, and a character cut off there is no reason to call it binary', () => {
        const big = new TextEncoder().encode(`\u0001${'a'.repeat(64 * 1024 - 2)}é${'\u0000'.repeat(10)}`);

        expect(looksLikeText(big)).toBe(true);
    });

    it('takes a file read whole that ends in a broken character for bytes', () => {
        expect(looksLikeText(new Uint8Array([0x01, 0x41, 0xc3]))).toBe(false);
    });
});

describe('decodeText', () => {
    it('reads UTF-8 as UTF-8, and text that isn\'t UTF-8 as Windows-1252, so its accents survive', () => {
        expect(decodeText(new TextEncoder().encode('café'))).toBe('café');
        expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café');
    });

    it('reads UTF-8 with a bad byte or two (a log cut mid-character) as UTF-8, a "�" for each, and keeps the rest', () => {
        const utf8 = new TextEncoder().encode('Zoë was here. Café.');

        expect(decodeText(new Uint8Array([...utf8, 0xc3]))).toBe('Zoë was here. Café.�');
        expect(decodeText(new Uint8Array([0xff, ...utf8]))).toBe('�Zoë was here. Café.');
        // ASCII with one bad byte: Windows-1252 reads that byte, and the rest is the same either way.
        expect(decodeText(new Uint8Array([0x68, 0x69, 0xe9]))).toBe('hié');
    });

    it('reads UTF-16 (Notepad\'s "Unicode") by its byte order mark, and drops the mark', () => {
        expect(decodeText(new Uint8Array([0xff, 0xfe, 0x63, 0x00, 0xe9, 0x00]))).toBe('cé');
        expect(decodeText(new Uint8Array([0xfe, 0xff, 0x00, 0x63, 0x00, 0xe9]))).toBe('cé');
    });
});

describe('fileKindOfBase64', () => {
    it('goes by the extension without decoding, and by the start of the bytes when the extension says nothing', () => {
        expect(fileKindOfBase64('mp4', 'not base64 at all, never decoded')).toBe('binary');
        expect(fileKindOfBase64('', btoa(`# Readme\n${'x'.repeat(100_000)}\u0000`))).toBe('text');
        expect(fileKindOfBase64('', btoa('\u0000\u0001'))).toBe('binary');
    });

    it('reads base64 wrapped in lines as MIME wraps it', () => {
        const wrapped = btoa(`# Readme\n${'x'.repeat(100_000)}`).replace(/(.{76})/g, '$1\r\n');

        expect(fileKindOfBase64('', wrapped)).toBe('text');
    });
});

describe('base64ToBytes', () => {
    it('turns base64 back into the bytes, and throws on text that isn\'t base64', () => {
        expect([...base64ToBytes('AAEC/w==')]).toEqual([0, 1, 2, 255]);
        expect(() => base64ToBytes('not base64!')).toThrow();
    });
});

describe('fileExtensionToCodeBlockLang', () => {
    it('names the code block language of a text type, and none for anything else', () => {
        expect(fileExtensionToCodeBlockLang('RS')).toBe('rust');
        expect(fileExtensionToCodeBlockLang('htm')).toBe('html');
        expect(fileExtensionToCodeBlockLang('mp4')).toBe('');
        expect(fileExtensionToCodeBlockLang('constructor')).toBe('');
    });
});

describe('ragOwnerKeyHash', () => {
    it('is a fixed SHA-256 fingerprint of the key, never the key itself, and empty for no key', async () => {
        const key = '0b9c3f6e-7d1a-4a4e-9c55-2f1e8d3b6a10';
        const hash = await ragOwnerKeyHash(key);

        expect(hash).toMatch(/^[0-9a-f]{64}$/);
        expect(hash).not.toContain(key);
        expect(await ragOwnerKeyHash(key)).toBe(hash);
        expect(await ragOwnerKeyHash(`${key}x`)).not.toBe(hash);
        expect(await ragOwnerKeyHash('')).toBe('');
        expect(await ragOwnerKeyHash(undefined)).toBe('');
    });
});

describe('mayChangeRagCollection', () => {
    it('lets anyone change a collection without a key, and only the same key one with', async () => {
        const stored = await ragOwnerKeyHash('owner');

        expect(await mayChangeRagCollection(undefined, '')).toBe(true);
        expect(await mayChangeRagCollection('', 'anyone')).toBe(true);
        expect(await mayChangeRagCollection(null, undefined)).toBe(true);
        expect(await mayChangeRagCollection(stored, 'owner')).toBe(true);
        expect(await mayChangeRagCollection(stored, 'someone else')).toBe(false);
        expect(await mayChangeRagCollection(stored, '')).toBe(false);
        expect(await mayChangeRagCollection(stored, undefined)).toBe(false);
    });
});

describe('weaviateAuthHeaders', () => {
    it('sends a Weaviate API key as a bearer token, and nothing without one', () => {
        expect(weaviateAuthHeaders('wk')).toEqual({Authorization: 'Bearer wk'});
        expect(weaviateAuthHeaders('')).toEqual({});
        expect(weaviateAuthHeaders(undefined)).toEqual({});
    });

    it('drops the spaces around a pasted key, and takes a key of spaces for none', () => {
        expect(weaviateAuthHeaders(' wk\n')).toEqual({Authorization: 'Bearer wk'});
        expect(weaviateAuthHeaders('  ')).toEqual({});
    });
});

describe('fencedCode', () => {
    it('fences text one backtick longer than its longest run of backticks, and with three at least', () => {
        expect(fencedCode('plain', 'text')).toBe('```text\nplain\n```');
        expect(fencedCode('inline `code` and ``more``')).toBe('```\ninline `code` and ``more``\n```');
        expect(fencedCode('```bash\nnpm start\n```', 'markdown')).toBe('````markdown\n```bash\nnpm start\n```\n````');
        expect(fencedCode('a ````` run')).toBe('``````\na ````` run\n``````');
    });
});

describe('attachments in a message (Data Source\'s file and image sections)', () => {
    const FENCE = '```';
    const guide = `# Guide\n\nIntro.\n\n### Setup\n\nRun it:\n\n${FENCE}bash\nnpm start\n${FENCE}\n\n### Usage\n\nUse it.`;
    // A file section as the Data Source writes one.
    const file = (name: string, text: string, lang = '') => `\n\n${markdownFilePrefix(name)}${fencedCode(text, lang)}\n\n`;
    const image = (index: number, name: string) => `\n\n${markdownImageFilePrefix(index, name)}![${name}](data:image/png;base64,AAAA)\n\n`;
    // The question with its own heading, two files around an image, and a message suffix after them.
    // eslint-disable-next-line max-len
    const message = `What does the guide say?\n\n### Context\n\nWe use it daily.${file('guide.md', guide, 'markdown')}${image(1, 'shot.png')}${file('notes.txt', 'Plain notes.')}Answer in French.`;

    it('takes a document whole, its own headings and code blocks included, and leaves images and later text out', () => {
        expect(extractFileBlocksFromMarkdown(message)).toEqual([
            {name: 'guide.md', content: `\`\`\`\`markdown\n${guide}\n\`\`\`\``},
            {name: 'notes.txt', content: `${FENCE}\nPlain notes.\n${FENCE}`},
        ]);
    });

    it('reads a file to its own closing fence: an attachment heading inside it, or a suffix\'s code block after it, isn\'t the file\'s', () => {
        // A document that shows the attachment format itself, as the RAG node's docs page does.
        const doc = `Example:\n\n${markdownFilePrefix('my-document.txt')}${FENCE}\n<file content here>\n${FENCE}\n\nEnd of the page.`;
        const suffix = `Answer as JSON:\n\n${FENCE}json\n{"a": 1}\n${FENCE}`;
        const withDoc = `Q?${file('rag.mdx', doc, 'markdown')}${suffix}`;

        expect(extractFileBlocksFromMarkdown(withDoc)).toEqual([{name: 'rag.mdx', content: fencedCode(doc, 'markdown')}]);
        expect(extractQueryFromMarkdown(withDoc)).toBe('Q?');
        expect(withoutFileBlocks(withDoc)).toBe(`Q?\n\n${suffix}`);
    });

    it('takes the text before the first attachment as the query, its own headings included', () => {
        expect(extractQueryFromMarkdown(message)).toBe('What does the guide say?\n\n### Context\n\nWe use it daily.');
        expect(extractQueryFromMarkdown('Just a question.')).toBe('Just a question.');
    });

    it('knows an attachment whose name has quotes or parentheses in it', () => {
        const named = `Q?${image(1, 'photo (1).png')}${file('my "draft".md', 'Draft.')}`;

        expect(extractQueryFromMarkdown(named)).toBe('Q?');
        expect(extractFileBlocksFromMarkdown(named)).toEqual([{name: 'my "draft".md', content: `${FENCE}\nDraft.\n${FENCE}`}]);
        expect(withoutFileBlocks(named)).not.toContain('Draft.');
    });

    it('knows an attachment at the very start, as in a Slack message with files and no text', () => {
        // How the Slack Input node writes one: the sections joined by blank lines, nothing before the first.
        const slack = [`${markdownFilePrefix('x.json')}${FENCE}json\n{}\n${FENCE}`, `${markdownFilePrefix('notes.txt')}${FENCE}\nhi\n${FENCE}`].join('\n\n');

        expect(extractFileBlocksFromMarkdown(slack).map(file => file.name)).toEqual(['x.json', 'notes.txt']);
        expect(extractQueryFromMarkdown(slack)).toBe('');
        expect(withoutFileBlocks(slack).trim()).toBe('');
    });

    it('takes a placeholder line as the whole file, not what follows it', () => {
        expect(extractFileBlocksFromMarkdown(`q\n\n${markdownFilePrefix('doc.pdf')}[Binary attachment: doc.pdf]\n\nAnswer briefly.`))
            .toEqual([{name: 'doc.pdf', content: '[Binary attachment: doc.pdf]'}]);
    });

    it('leaves the text files out of the message, keeping the question, the images and what follows', () => {
        const kept = withoutFileBlocks(message);

        expect(kept).not.toContain('Intro.');
        expect(kept).not.toContain('Plain notes.');
        expect(kept).toContain('What does the guide say?\n\n### Context\n\nWe use it daily.');
        expect(kept).toContain('![shot.png](data:image/png;base64,AAAA)');
        expect(kept).toContain('Answer in French.');
        expect(withoutFileBlocks('No files here.')).toBe('No files here.');
    });
});
