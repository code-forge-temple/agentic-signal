/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import {markdownFilePrefix, markdownImageFilePrefix} from '@shared/utils';
import {extractImagesAndRemove} from '../services/llm/messages';
import medicalAnalysis from './builtin/medical-analysis.json';


const expression = (id: string) => medicalAnalysis.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
// The JSON Reformatters: the one that renames the images for the models, the two that give each reader only the files
// the classifier gives its kind, and the one that flags the lab values.
const RENAME = expression('rename');
const SCANS_ONLY = expression('scans-only');
const REPORTS_ONLY = expression('reports-only');
const CHECK = expression('check');

type Kind = {file: string | null; kind: string};

const QUESTION = 'What do these show?';
const NO_FILES = 'No files are attached.';

// The message with images and text files under their headings, as the app attaches them.
const withFiles = (images: string[], texts: string[] = [], text = 'Hb 10') => [
    QUESTION,
    ...images.map((name, index) => `${markdownImageFilePrefix(index + 1, name)}![${name}](data:image/png;base64,AAAA)`),
    ...texts.map(name => `${markdownFilePrefix(name)}\`\`\`text\n${text}\n\`\`\``),
].join('\n\n');

const renamed = (message: string) => jsonata(RENAME).evaluate(message) as Promise<string>;

// What a branch's reader gets: the Aggregator before the branches passes on the message and the classifier's answer.
const branch = (only: string, message: string, kinds: Kind[]) => jsonata(only).evaluate([message, {files: kinds}]) as Promise<string>;

const headings = (text: string) => text.match(/^### .*$/gm) ?? [];
const imageHeading = (index: number, name: string) => markdownImageFilePrefix(index, name).trim();

// The headings of the files the scans' branch gets, with the files attached under their own names.
const scanHeadings = async (images: string[], kinds: Kind[], texts: string[] = []) =>
    headings(await branch(SCANS_ONLY, withFiles(images, texts), kinds));

describe('/medical-analysis renaming', () => {
    it('shows the models each image by a name made of its number, its extension kept, and a text file by its name', async () => {
        const {content, images} = extractImagesAndRemove(await renamed(withFiles(['left knee.png.jpg', 'Scan (1).PNG'], ['labs.txt'])));

        expect(content).toContain('### Image 1 (file name "image-1.jpg") attached');
        expect(content).toContain('### Image 2 (file name "image-2.PNG") attached');
        expect(content).toContain('### File name "labs.txt"');
        expect(content).not.toContain('knee');
        expect(images).toEqual(['AAAA', 'AAAA']);
    });

    it('passes on anything but text as it is', async () => {
        expect(await jsonata(RENAME).evaluate({text: 'hi'})).toEqual({text: 'hi'});
    });
});

describe('/medical-analysis branches', () => {
    it('give each reader the question and only the files the classifier gives its kind', async () => {
        const message = await renamed(withFiles(['labs.png', 'left knee.png.jpg'], ['notes.txt']));
        const kinds = [{file: 'image-1.png', kind: 'lab report'}, {file: 'image-2.jpg', kind: 'scan'}, {file: 'notes.txt', kind: 'lab report'}];
        const scans = await branch(SCANS_ONLY, message, kinds);
        const reports = await branch(REPORTS_ONLY, message, kinds);

        expect(scans.startsWith(`${QUESTION}\n\n`)).toBe(true);
        expect(headings(scans)).toEqual([imageHeading(2, 'image-2.jpg')]);
        expect(extractImagesAndRemove(scans).images).toEqual(['AAAA']);
        expect(headings(reports)).toEqual([imageHeading(1, 'image-1.png'), '### File name "notes.txt"']);
    });

    it('tell a reader there are no files when the classifier gives none its kind, so it has no question to read values from', async () => {
        const message = withFiles(['xray.png']);

        expect(await branch(REPORTS_ONLY, message, [{file: 'xray.png', kind: 'scan'}])).toBe(NO_FILES);
        expect(await branch(REPORTS_ONLY, 'My Hb is 10.9, is that low?', [])).toBe(NO_FILES);
    });

    it('say there are no files when none is attached but the classifier names one anyway, rather than fail', async () => {
        const question = 'Analyze this X-ray of the wrist for fractures.';

        expect(await branch(SCANS_ONLY, question, [{file: 'wrist-xray.jpg', kind: 'scan'}])).toBe(NO_FILES);
        expect(await branch(REPORTS_ONLY, question, [{file: 'labs.pdf', kind: 'lab report'}])).toBe(NO_FILES);
    });

    it('keep a text file whole when it has headings of its own', async () => {
        const reports = await branch(REPORTS_ONLY, withFiles([], ['notes.md'], '### Results\nHb 10\n### Notes\nLow'), [{file: 'notes.md', kind: 'lab report'}]);

        expect(reports).toContain('### Results\nHb 10\n### Notes\nLow\n```');
    });

    it('never take image-1.png for image-10.png', async () => {
        const message = await renamed(withFiles(Array.from({length: 10}, (_, index) => `x${index + 1}.png`)));
        const kinds = [{file: 'image-10.png', kind: 'scan'}, {file: 'Image 1 (file name "image-1.png")', kind: 'lab report'}];

        expect(headings(await branch(SCANS_ONLY, message, kinds))).toEqual([imageHeading(10, 'image-10.png')]);
    });

    it('don\'t take one file\'s kind for another whose name holds it', async () => {
        const kinds = [{file: 'ct-scan.png', kind: 'scan'}, {file: 'scan.png', kind: 'lab report'}];

        expect(await scanHeadings(['ct-scan.png', 'scan.png'], kinds)).toEqual([imageHeading(1, 'ct-scan.png')]);
    });

    it('match a name written in other case, with a path, or without its extension', async () => {
        const kinds = [{file: 'C:\\Users\\me\\XRAY-400.JPG', kind: 'scan'}, {file: 'knee', kind: 'scan'}];

        expect(await scanHeadings(['xray-400.jpg', 'knee.png'], kinds)).toEqual([imageHeading(1, 'xray-400.jpg'), imageHeading(2, 'knee.png')]);
    });

    it('match a name copied from its heading, in quotes or with the heading\'s words around it', async () => {
        const kinds = [{file: '"report.png"', kind: 'scan'}, {file: 'Image 2 (file name "xray.jpg") attached', kind: 'scan'}];

        expect(await scanHeadings(['report.png', 'xray.jpg'], kinds)).toEqual([imageHeading(1, 'report.png'), imageHeading(2, 'xray.jpg')]);
    });

    it('find the attached file whatever the classifier writes around its name: part of its heading, quotes dropped, or words of its own', async () => {
        const kinds = [{file: 'Image 1 (file name xray.jpg)', kind: 'scan'}, {file: 'knee.png (scan)', kind: 'scan'}];

        expect(await scanHeadings(['xray.jpg', 'knee.png'], kinds)).toEqual([imageHeading(1, 'xray.jpg'), imageHeading(2, 'knee.png')]);
    });

    it('take the longest attached name the classifier\'s words hold, so "ct-scan.png" isn\'t "scan.png"', async () => {
        const kinds = [{file: 'Image 2 (file name ct-scan.png)', kind: 'scan'}, {file: 'scan.png (lab)', kind: 'lab report'}];

        expect(await scanHeadings(['scan.png', 'ct-scan.png'], kinds)).toEqual([imageHeading(2, 'ct-scan.png')]);
    });

    it('keep a name whole that has brackets or an apostrophe in it, as a browser download\'s can', async () => {
        const kinds = [
            {file: 'File name "scan (1).txt"', kind: 'scan'},
            {file: 'Image 1 (file name scan (2).png) attached', kind: 'scan'},
            {file: 'Image 2 (file name "john\'s xray.png")', kind: 'scan'},
            {file: 'File name: knee.png', kind: 'scan'},
        ];

        expect(await scanHeadings(['scan (2).png', 'john\'s xray.png', 'knee.png'], kinds, ['scan (1).txt'])).toEqual([
            imageHeading(1, 'scan (2).png'), imageHeading(2, 'john\'s xray.png'), imageHeading(3, 'knee.png'), '### File name "scan (1).txt"',
        ]);
    });

    it('drop a file named without its extension when two attached files share that name', async () => {
        const kinds = [{file: 'xray', kind: 'scan'}, {file: 'knee', kind: 'scan'}];

        expect(await scanHeadings(['xray.jpg', 'xray.png', 'knee.png'], kinds)).toEqual([imageHeading(3, 'knee.png')]);
    });

    it('don\'t take scan.png for scan.jpg, and skip an entry with null for its name', async () => {
        expect(await branch(SCANS_ONLY, withFiles(['scan.jpg']), [{file: 'scan.png', kind: 'scan'}])).toBe(NO_FILES);
        expect(await scanHeadings(['xray.png'], [{file: null, kind: 'scan'}, {file: 'xray.png', kind: 'scan'}])).toEqual([imageHeading(1, 'xray.png')]);
    });
});

describe('/medical-analysis check', () => {
    const BOTH: Kind[] = [{file: 'image-1.png', kind: 'scan'}, {file: 'image-2.png', kind: 'lab report'}];

    // The Aggregator after the readers: the first Aggregator's output (the message and the classifier's answer), then the
    // scan reader's and the lab report reader's.
    const check = async (scans: unknown[], reports: unknown[], kinds = BOTH) =>
        jsonata(CHECK).evaluate([[await renamed(withFiles(['xray.png', 'labs.png'])), {files: kinds}], {scans}, {reports}]) as
            Promise<{question: string; scans: unknown[]; labReports: {tests: {test: string; flag: string}[]}[]}>;

    it('drops what a reader returns when the classifier gave no file its kind: it made that up', async () => {
        const madeUp = {file: 'image-1.png', tests: [{test: 'Hb', value: 9, unit: 'g/dL', range: '12.0 – 15.5'}]};
        const result = await check([{file: 'image-1.png', reading: 'A hand.'}], [madeUp], [{file: 'image-1.png', kind: 'scan'}]);

        expect(result.scans).toEqual([{file: 'image-1.png', reading: 'A hand.'}]);
        expect(result.labReports).toEqual([]);
    });

    it('flags each lab value against its range, and takes the question from the message', async () => {
        const tests = [
            {test: 'Hb', value: 10.9, unit: 'g/dL', range: '12.0 – 15.5'},
            {test: 'LDL', value: 162, unit: 'mg/dL', range: '< 130'},
            {test: 'TSH', value: 2.1, unit: 'mIU/L', range: '0.4 to 4.0'},
            {test: 'Vitamin D', value: 12, unit: 'ng/mL', range: '> 20'},
            {test: 'Iron', value: 9, unit: 'µmol/L', range: 'see note'},
        ];
        const result = await check([], [{file: 'image-2.png', tests}]);

        expect(result.question).toBe(QUESTION);
        expect(result.labReports[0].tests.map(test => test.flag)).toEqual(['LOW', 'HIGH', 'within range', 'LOW', 'range not read']);
    });

    it('skips an entry with null where the schema asks for text or a number, and keeps the rest', async () => {
        const report = {
            file: 'image-2.png',
            tests: [{test: 'Hb', value: null, unit: 'g/dL', range: '12-16'}, {test: 'WBC', value: 20, unit: '', range: null}],
        };
        const scans = [{file: null, reading: 'No file.'}, {file: 'image-1.png', reading: null}, {file: 'image-1.png', reading: 'Clear.'}];
        const result = await check(scans, [report, {file: 'image-2.png', tests: [{test: 'Hb', value: null, unit: '', range: ''}]}]);

        expect(result.scans).toEqual([{file: 'image-1.png', reading: 'Clear.'}]);
        expect(result.labReports).toHaveLength(1);
        expect(result.labReports[0].tests).toEqual([{test: 'WBC', value: 20, unit: '', range: null, flag: 'range not read'}]);
    });
});
