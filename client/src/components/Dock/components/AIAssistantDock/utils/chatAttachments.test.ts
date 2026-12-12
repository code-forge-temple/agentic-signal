/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {
    alreadyAttachedMessage,
    attachmentDataUrl,
    attachmentKind,
    attachmentSize,
    attachmentsFor,
    formatFileSize,
    commandInput,
    commandTextWithFiles,
    isImageAttachment,
    latestSentFiles,
    messageWithAttachments,
    sendsImages,
    sentFilesUpTo,
    showsContent,
    toAttachment,
    uniqueName,
    withAddedAttachments,
    withAttachedFilesNamed,
} from './chatAttachments';
import {commandInputEnvelope} from '../../../../../services/commandInput';
import {ChatAttachment, ChatEntry} from '../constants';


const IMAGE: ChatAttachment = {name: 'chart.png', base64: 'iVBORw0KGgo=', mimeType: 'image/png'};
const NOTES: ChatAttachment = {name: 'notes.md', base64: btoa('# hi'), mimeType: 'text/markdown'};
const REPORT: ChatAttachment = {name: 'report.pdf', base64: btoa('%PDF-'), mimeType: 'application/pdf'};
const SONG: ChatAttachment = {name: 'song.mp3', base64: btoa('ID3\u0004'), mimeType: 'audio/mpeg'};

describe('attachmentKind', () => {
    it('goes by the extension, else by the bytes; an SVG is text, and bytes that aren\'t base64 are bytes', () => {
        expect(attachmentKind({name: 'a.png', base64: 'iVBORw0KGgo='})).toBe('image');
        expect(attachmentKind({name: 'logo.svg', base64: btoa('<svg/>')})).toBe('text');
        expect(attachmentKind({name: 'README', base64: btoa('# Hello')})).toBe('text');
        expect(attachmentKind({name: 'README', base64: '%%%'})).toBe('binary');
    });
});

describe('uniqueName', () => {
    it('keeps a free name', () => {
        expect(uniqueName('image.png', new Set(['other.png']))).toBe('image.png');
    });

    it('numbers a taken one before its extension, from 2 up', () => {
        expect(uniqueName('image.png', new Set(['image.png']))).toBe('image-2.png');
        expect(uniqueName('image.png', new Set(['image.png', 'image-2.png']))).toBe('image-3.png');
    });

    it('numbers a name without an extension at its end', () => {
        expect(uniqueName('README', new Set(['README']))).toBe('README-2');
        expect(uniqueName('.env', new Set(['.env']))).toBe('.env-2');
    });
});

describe('withAddedAttachments', () => {
    const names = ({files}: {files: ChatAttachment[]}) => files.map(file => file.name);

    it('adds the files after the attached ones, each named apart (two pasted screenshots)', () => {
        const pasted = {...IMAGE, name: 'image.png', base64: 'iVBORw0KGgoB'};
        const pastedLater = {...pasted, base64: 'iVBORw0KGgoA'};

        expect(names(withAddedAttachments([IMAGE], [pasted, pastedLater]))).toEqual(['chart.png', 'image.png', 'image-2.png']);
    });

    it('skips a file already attached, and says under which name', () => {
        expect(withAddedAttachments([NOTES, IMAGE], [{...NOTES}, REPORT])).toEqual({files: [NOTES, IMAGE, REPORT], repeated: [{name: 'notes.md', as: 'notes.md'}]});
        expect(withAddedAttachments([], [NOTES, {...NOTES}])).toEqual({files: [NOTES], repeated: [{name: 'notes.md', as: 'notes.md'}]});
    });

    it('skips the same bytes under any name: one numbered when its name was taken, or another of the user\'s', () => {
        const first = {...IMAGE, name: 'image.png', base64: 'iVBORw0KGgoA'};
        const second = {...IMAGE, name: 'image.png'};
        const {files} = withAddedAttachments([first], [second]);

        expect(names({files})).toEqual(['image.png', 'image-2.png']);
        expect(withAddedAttachments(files, [{...second}])).toEqual({files, repeated: [{name: 'image.png', as: 'image-2.png'}]});
        expect(withAddedAttachments([NOTES], [{...NOTES, name: 'notes-2023.md'}]).repeated).toEqual([{name: 'notes-2023.md', as: 'notes.md'}]);
    });

    it('adds a file with new bytes under a name in use, numbered', () => {
        const edited = {...NOTES, base64: btoa('# hi again')};

        expect(withAddedAttachments([NOTES], [edited])).toEqual({files: [NOTES, {...edited, name: 'notes-2.md'}], repeated: []});
    });
});

describe('alreadyAttachedMessage', () => {
    it('names each file once, and the name it\'s attached as when that differs', () => {
        expect(alreadyAttachedMessage([{name: 'notes.md', as: 'notes.md'}])).toBe('Already attached: "notes.md".');
        expect(alreadyAttachedMessage([{name: 'notes.md', as: 'notes.md'}, {name: 'report.pdf', as: 'report-2023.pdf'}, {name: 'notes.md', as: 'notes.md'}]))
            .toBe('Already attached: "notes.md", "report.pdf" (as "report-2023.pdf").');
    });
});

describe('toAttachment', () => {
    it('keeps the type the browser gave', () => {
        expect(toAttachment({name: 'a.png', base64: 'x', mimeType: 'image/png'})).toEqual({name: 'a.png', base64: 'x', mimeType: 'image/png'});
    });

    it('works the type out from the extension when the browser gave none, else from the bytes', () => {
        expect(toAttachment({name: 'a.jpg', base64: 'x'}).mimeType).toBe('image/jpeg');
        expect(toAttachment({name: 'a.ts', base64: btoa('const a = 1;')}).mimeType).toBe('text/plain');
        expect(toAttachment({name: 'README', base64: btoa('# Hello')}).mimeType).toBe('text/plain');
        expect(toAttachment({name: 'blob', base64: btoa('\u0000\u0001')}).mimeType).toBe('application/octet-stream');
    });
});

describe('isImageAttachment and attachmentDataUrl', () => {
    it('tells images by their extension', () => {
        expect(isImageAttachment(IMAGE)).toBe(true);
        expect(isImageAttachment(NOTES)).toBe(false);
    });

    it('builds a data URL from the type and the bytes', () => {
        expect(attachmentDataUrl(IMAGE)).toBe('data:image/png;base64,iVBORw0KGgo=');
    });
});

describe('attachmentSize and formatFileSize', () => {
    it('works the size out from the base64, padding or not', () => {
        for (const text of ['', 'a', 'ab', 'abc', 'abcd']) expect(attachmentSize({...NOTES, base64: btoa(text)}), text).toBe(text.length);
    });

    it('writes bytes, kilobytes and megabytes', () => {
        expect(formatFileSize(512)).toBe('512 B');
        expect(formatFileSize(3500)).toBe('3.4 KB');
        expect(formatFileSize(12 * 1024 * 1024)).toBe('12.0 MB');
    });
});

describe('attachmentsFor', () => {
    it('sends a copy of the attached files when the message has @attached-files', () => {
        const attached = [IMAGE];
        const sent = attachmentsFor('describe @attached-files', attached);

        expect(sent).toEqual([IMAGE]);
        expect(sent).not.toBe(attached);
    });

    it('sends none without it, whatever is attached', () => {
        expect(attachmentsFor('describe this', [IMAGE])).toBeUndefined();
    });

    it('sends an empty list when the message asks for files and none are attached', () => {
        expect(attachmentsFor('@attached-files', [])).toEqual([]);
    });
});

describe('withAttachedFilesNamed', () => {
    it('reads the keyword out, for one file or several', () => {
        expect(withAttachedFilesNamed('describe @attached-files', 1)).toBe('describe the attached file');
        expect(withAttachedFilesNamed('compare @attached-files, then @attached-files again', 2))
            .toBe('compare the attached files, then the attached files again');
    });
});

describe('commandTextWithFiles', () => {
    it('reads the keyword out in a question, as withAttachedFilesNamed does', () => {
        expect(commandTextWithFiles('what is in @attached-files?', 2)).toBe('what is in the attached files?');
    });

    it('is empty when the text is nothing but the keyword: the files go with no question', () => {
        expect(commandTextWithFiles('@attached-files', 2)).toBe('');
        expect(commandTextWithFiles('  @attached-files ', 1)).toBe('');
    });
});

describe('sendsImages', () => {
    it('is true when a user message sent an image', () => {
        expect(sendsImages([{role: 'user', content: 'a', attachments: [NOTES, IMAGE]}, {role: 'assistant', content: 'b'}])).toBe(true);
    });

    it('is false for text files only, and for notices', () => {
        expect(sendsImages([
            {role: 'user', content: 'a', attachments: [NOTES]},
            {role: 'notice', model: 'm', previousModel: 'n'},
        ])).toBe(false);
    });
});

describe('sentFilesUpTo and latestSentFiles', () => {
    const chat: ChatEntry[] = [
        {role: 'user', content: 'hi'},
        {role: 'user', content: 'what is @attached-files?', attachments: [IMAGE]},
        {role: 'assistant', content: 'A chart.'},
        {role: 'notice', model: 'b', previousModel: 'a'},
        {role: 'user', content: 'and the left side?'},
        {role: 'assistant', content: 'Run /x?'},
    ];

    it('gives, at each entry, the files of the latest user message up to it that sent some, as that message\'s own list', () => {
        const sent = sentFilesUpTo(chat);

        expect(sent.map(files => files?.map(file => file.name))).toEqual([undefined, ['chart.png'], ['chart.png'], ['chart.png'], ['chart.png'], ['chart.png']]);
        expect(sent[5]).toBe((chat[1] as {attachments: ChatAttachment[]}).attachments);
    });

    it('gives the latest files, for a follow-up without files of its own too, and none in a chat that sent none', () => {
        expect(latestSentFiles(chat)).toEqual([IMAGE]);
        expect(latestSentFiles([{role: 'user', content: 'hi'}])).toBeUndefined();
    });
});

describe('messageWithAttachments', () => {
    it('puts the files after the text the way Data Source does: images numbered, text in a code block', () => {
        const message = messageWithAttachments('describe @attached-files', [IMAGE, NOTES], true);

        expect(message.startsWith('describe the attached files\n\n')).toBe(true);
        expect(message).toContain('### Image 1 (file name "chart.png") attached\n![chart.png](data:image/png;base64,iVBORw0KGgo=)');
        expect(message).toContain('### File name "notes.md"\n```');
        expect(message).toContain('# hi');
    });

    it('only names a file that is neither text nor an image (PDF, audio, …): the chat has no tools to read it', () => {
        const message = messageWithAttachments('@attached-files', [REPORT, SONG], true);

        expect(message).toContain('### File name "report.pdf"\n[Binary attachment: report.pdf]');
        expect(message).toContain('### File name "song.mp3"\n[Binary attachment: song.mp3]');
        expect(message).not.toContain('ID3');
    });

    it('only names a /command message\'s files, saying which an earlier message shows', () => {
        const message = messageWithAttachments('look at @attached-files', [REPORT, IMAGE, NOTES], true, {command: 'analyze', shownEarlier: new Set([IMAGE])});

        expect(message).toBe('look at the attached files\n\n'
            + '[Files sent to /analyze, not shown to you here: report.pdf (binary, 5 B), notes.md (text, 4 B)]\n\n'
            + '[File sent to /analyze, shown to you in an earlier message: chart.png (image, 8 B)]');
    });

    it('leaves the images out, with a note, for a model that can\'t read images', () => {
        const message = messageWithAttachments('compare @attached-files', [IMAGE, NOTES], false);

        expect(message).toContain('### Image 1 (file name "chart.png") attached\n[Left out: the model in use can\'t read images.]');
        expect(message).not.toContain('data:image');
        expect(message).toContain('# hi');
    });
});

describe('showsContent', () => {
    it('is true for a text file, and for an image only to a model that reads images; any other file is only named', () => {
        expect(showsContent(NOTES, false)).toBe(true);
        expect(showsContent(IMAGE, true)).toBe(true);
        expect(showsContent(IMAGE, false)).toBe(false);
        expect(showsContent(REPORT, true)).toBe(false);
    });
});

describe('commandInput', () => {
    it('is just the text without files', () => {
        expect(commandInput('cats')).toEqual({payload: 'cats'});
    });

    it('is what an outside app sending the same text and files gets: a PDF or an audio file goes to the tools', () => {
        const input = commandInput('look at the attached files', [IMAGE, REPORT, SONG]);

        expect(input).toEqual(commandInputEnvelope({
            type: 'markdown-and-files',
            value: {text: 'look at the attached files', files: [IMAGE, REPORT, SONG]},
        }));
        expect(input.payload).toContain('![chart.png](data:image/png;base64,iVBORw0KGgo=)');
        expect(input.toolsPayload).toEqual([
            {name: 'report.pdf', base64: REPORT.base64, mimeType: 'application/pdf'},
            {name: 'song.mp3', base64: SONG.base64, mimeType: 'audio/mpeg'},
        ]);
    });
});
