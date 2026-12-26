/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {beforeEach, describe, expect, it, vi} from 'vitest';
import {extractFileBlocksFromMarkdown} from '@shared/utils';
import {extractImagesAndRemove} from '../../../services/llm/messages';
import {buildDataSourceEnvelope, fileDataFromBytes} from '../DataSourceNode/utils';
import {attachedPdfs, pdfAsFiles, withPdfPages} from './pdfPages';


const reader = vi.hoisted(() => ({readPdf: vi.fn()}));

vi.mock('../../../services/pdf/readPdf', () => reader);

const LABS = {name: 'labs.pdf', base64: 'JVBERi0=', mimeType: 'application/octet-stream'};
const ZIP = {name: 'files.zip', base64: 'UEsDBA==', mimeType: 'application/zip'};
const running = () => new AbortController().signal;
const contents = (...args: Parameters<typeof pdfAsFiles>) => pdfAsFiles(...args).map(({name, content}) => [name, content]);

beforeEach(() => reader.readPdf.mockReset());

describe('attachedPdfs', () => {
    it('finds PDFs by name, type or their first bytes, also in an Async Data Aggregator\'s lists', () => {
        const byType = {name: 'report', base64: 'AAAA', mimeType: 'application/pdf'};
        const byBytes = {name: 'download', base64: 'JVBERi0x', mimeType: 'application/octet-stream'};

        expect(attachedPdfs([LABS, ZIP, byType, byBytes])).toEqual([LABS, byType, byBytes]);
        expect(attachedPdfs([[LABS], undefined, [ZIP]])).toEqual([LABS]);
        expect(attachedPdfs([[LABS], [{...LABS}], [{...LABS, base64: 'JVBERi0y'}]])).toEqual([LABS, {...LABS, base64: 'JVBERi0y'}]);
        expect(attachedPdfs(undefined)).toEqual([]);
        expect(attachedPdfs({some: 'JSON'})).toEqual([]);
    });
});

describe('pdfAsFiles', () => {
    it('puts the text of all pages in one file, each page numbered when there are more', () => {
        expect(contents('labs.pdf', [{number: 1, text: 'Hb 10.9'}], 'automatic')).toEqual([['labs.pdf', '```\nHb 10.9\n```']]);
        expect(contents('labs.pdf', [{number: 1, text: 'One'}, {number: 2, text: 'Two'}], 'text'))
            .toEqual([['labs.pdf', '```\nPage 1 of 2:\nOne\n\nPage 2 of 2:\nTwo\n```']]);
    });

    it('names each picture by its page, and leaves out the text file when every page is a picture', () => {
        expect(contents('labs.pdf', [{number: 1, text: '', picture: 'AAAA'}, {number: 2, text: '', picture: 'BBBB'}], 'automatic')).toEqual([
            ['labs.pdf page 1.jpg', '![labs.pdf page 1.jpg](data:image/jpeg;base64,AAAA)'],
            ['labs.pdf page 2.jpg', '![labs.pdf page 2.jpg](data:image/jpeg;base64,BBBB)'],
        ]);
    });

    it('leaves out a note about an empty page when pictures are all there is, as after a scan of both sides', () => {
        for (const output of ['images', 'automatic'] as const) {
            expect(contents('labs.pdf', [{number: 1, text: '', picture: 'AAAA'}, {number: 2, text: ''}], output).map(([name]) => name)).toEqual(['labs.pdf page 1.jpg']);
        }

        expect(contents('labs.pdf', [{number: 1, text: ''}], 'images')).toEqual([['labs.pdf', '```\n[This page is empty.]\n```']]);
    });

    it('says which page is damaged, also when the others are pictures', () => {
        const damaged = {number: 2, text: '', isUnreadable: true};
        const note = 'Page 2 of 2:\n[This page couldn\'t be read: it\'s damaged.]';

        expect(contents('labs.pdf', [{number: 1, text: '', picture: 'AAAA'}, damaged], 'images')[0]).toEqual(['labs.pdf', `\`\`\`\n${note}\n\`\`\``]);
        expect(contents('labs.pdf', [{number: 1, text: ''}, damaged], 'text')[0][1]).toContain(note);
    });

    it('says which page has nothing to read, rather than leaving it out', () => {
        expect(contents('a.pdf', [{number: 1, text: 'One'}, {number: 2, text: ''}], 'automatic')[0][1]).toContain('Page 2 of 2:\n[This page is empty.]');
        expect(contents('a.pdf', [{number: 1, text: 'One'}, {number: 2, text: ''}], 'text')[0][1])
            .toContain('Page 2 of 2:\n[No readable text was found on this page: it may be a scan.]');
        expect(contents('a.pdf', [{number: 1, text: ''}, {number: 2, text: ''}], 'text'))
            .toEqual([['a.pdf', '```\n[No readable text was found on any page: the PDF may be a scan.]\n```']]);
    });
});

describe('withPdfPages', () => {
    it('adds the pages after the text and keeps the PDF for the tools', async () => {
        reader.readPdf.mockResolvedValue([{number: 1, text: 'Hb 10.9'}, {number: 2, text: '', picture: 'BBBB'}]);

        const question = 'any issues?\n\n### Image 1 (file name "xray.png") attached\n![xray.png](data:image/png;base64,AAAA)\n\n';
        const {payload, toolsPayload} = await withPdfPages({payload: question, toolsPayload: [LABS, ZIP]}, 'automatic', running());
        const {content, images} = extractImagesAndRemove(payload as string);

        expect(toolsPayload).toEqual([LABS, ZIP]);
        expect(content.startsWith('any issues?')).toBe(true);
        expect(content).toContain('### Image 2 (file name "labs.pdf page 2.jpg") attached');
        expect(images).toEqual(['AAAA', 'BBBB']);
        expect(extractFileBlocksFromMarkdown(payload as string)).toEqual([{name: 'labs.pdf', content: '```\nPage 1 of 2:\nHb 10.9\n```'}]);
    });

    it('keeps the PDFs in the order attached, each one\'s text before its pictures', async () => {
        reader.readPdf.mockResolvedValueOnce([{number: 1, text: 'Hb 10.9'}, {number: 2, text: '', picture: 'BBBB'}])
            .mockResolvedValueOnce([{number: 1, text: '', picture: 'CCCC'}]);

        const {payload} = await withPdfPages({payload: 'both?', toolsPayload: [LABS, {...LABS, name: 'scan.pdf'}]}, 'automatic', running());

        expect(String(payload).match(/^### .*$/gm)).toEqual([
            '### File name "labs.pdf"',
            '### Image 1 (file name "labs.pdf page 2.jpg") attached',
            '### Image 2 (file name "scan.pdf page 1.jpg") attached',
        ]);
    });

    it('passes on input without a PDF as it is, whatever it holds', async () => {
        expect(await withPdfPages({payload: {a: 1}, toolsPayload: [ZIP]}, 'automatic', running())).toEqual({payload: {a: 1}, toolsPayload: [ZIP]});
        expect(await withPdfPages({payload: 'hello'}, 'automatic', running())).toEqual({payload: 'hello'});
        expect(reader.readPdf).not.toHaveBeenCalled();
    });

    it('says so when a PDF was set to go into the text, where only its name goes', async () => {
        const files = [fileDataFromBytes({...LABS, isToolsPayload: false})];
        const input = buildDataSourceEnvelope({type: 'markdown-and-files', value: {text: 'any issues?', files}});

        await expect(withPdfPages(input, 'automatic', running())).rejects.toThrow('"labs.pdf" came as its name only.');
        await expect(withPdfPages({payload: ['other text', input.payload], toolsPayload: [undefined, undefined]}, 'automatic', running())).rejects.toThrow('"labs.pdf" came');
    });

    it('reads a PDF that Slack Input attached and also named in the text', async () => {
        reader.readPdf.mockResolvedValue([{number: 1, text: 'Hb 10.9'}]);

        const message = 'any issues?\n\n### File name "labs.pdf"\n[Binary attachment: labs.pdf]\n\n';
        const {payload} = await withPdfPages({payload: message, toolsPayload: [LABS]}, 'automatic', running());

        expect(payload).toContain('Hb 10.9');
        await expect(withPdfPages({payload: message.replace(/labs\.pdf/g, 'other.pdf'), toolsPayload: [LABS]}, 'automatic', running()))
            .rejects.toThrow('"other.pdf" came as its name only.');
    });

    it('reads a PDF attached with no text at all', async () => {
        reader.readPdf.mockResolvedValue([{number: 1, text: 'Hb 10.9'}]);

        expect((await withPdfPages({toolsPayload: [LABS]}, 'text', running())).payload).toBe('\n\n### File name "labs.pdf"\n```\nHb 10.9\n```\n\n');
    });
});
