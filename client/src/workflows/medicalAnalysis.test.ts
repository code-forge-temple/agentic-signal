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
// the classifier gives its kind, the one that flags the lab values, and the one that writes the answer.
const RENAME = expression('rename');
const SCANS_ONLY = expression('scans-only');
const REPORTS_ONLY = expression('reports-only');
const CHECK = expression('check');
const REPORT = expression('report');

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

type Test = {test: string; result: string | null; unit: string | null; range: string | null};
type LabReport = {file: string; outOfRange: {test: string; flag: string; result: string}[]; withinRange: string[]; notChecked: {why: string; tests: string[]}[]};
type Checked = {scans: {file: string; reading: string}[]; labReports: LabReport[]};

const BOTH: Kind[] = [{file: 'image-1.png', kind: 'scan'}, {file: 'image-2.png', kind: 'lab report'}];

describe('/medical-analysis check', () => {
    // The Aggregator after the readers: the first Aggregator's output (the message and the classifier's answer), then the
    // scan reader's and the lab report reader's.
    const check = async (scans: unknown[], reports: unknown[], kinds = BOTH) =>
        jsonata(CHECK).evaluate([[await renamed(withFiles(['xray.png', 'labs.png'])), {files: kinds}], {scans}, {reports}]) as Promise<Checked>;

    it.each([
        ['90', '< 100 optimal; 100 - 129 near optimal'],
        ['180', 'Desirable < 200, Borderline 200 - 239, High >= 240'],
        ['13.0', 'M: 13.5 - 17.5 F: 12.0 - 15.5'],
        ['5.2', 'Normal: < 5.7; Prediabetes: 5.7 - 6.4'],
        ['5', 'up to 10 (child: up to 4)'],
    ])('checks %s against none of several ranges: %s', async (result, range) => {
        const {labReports: [report]} = await check([], [{file: 'image-2.png', tests: [{test: 'X', result, unit: '', range}]}]);

        expect(report).toMatchObject({outOfRange: [], withinRange: [], notChecked: [{why: 'the report gives more than one range'}]});
    });

    it('drops what a reader returns when the classifier gave no file its kind: it made that up', async () => {
        const madeUp = {file: 'image-1.png', tests: [{test: 'Hb', result: '9', unit: 'g/dL', range: '12.0 – 15.5'}]};
        const result = await check([{file: 'image-1.png', reading: 'A hand.'}], [madeUp], [{file: 'image-1.png', kind: 'scan'}]);

        expect(result.scans).toEqual([{file: 'image-1.png', reading: 'A hand.'}]);
        expect(result.labReports).toEqual([]);
    });

    it('sorts each lab value by its range', async () => {
        const tests = [
            {test: 'Hb', result: '10.9', unit: 'g/dL', range: '12.0 – 15.5'},
            {test: 'LDL', result: '162', unit: 'mg/dL', range: '< 130'},
            {test: 'TSH', result: '2.1', unit: 'mIU/L', range: '0.4 to 4.0'},
            {test: 'Vitamin D', result: '12', unit: 'ng/mL', range: '> 20'},
            {test: 'Iron', result: '9', unit: 'µmol/L', range: 'see note'},
        ];
        const result = await check([], [{file: 'image-2.png', tests}]);

        expect(result.labReports[0]).toEqual({
            file: 'image-2.png',
            outOfRange: [
                {test: 'Hb', flag: 'LOW', result: '10.9 g/dL (range 12.0 – 15.5)'},
                {test: 'LDL', flag: 'HIGH', result: '162 mg/dL (range < 130)'},
                {test: 'Vitamin D', flag: 'LOW', result: '12 ng/mL (range > 20)'},
            ],
            withinRange: ['TSH: 2.1 mIU/L (range 0.4 to 4.0)'],
            notChecked: [{why: 'the range couldn\'t be read', tests: ['Iron: 9 µmol/L (range see note)']}],
        });
    });

    it('keeps a result in words, or that is no plain number, as not checked', async () => {
        const tests = [
            {test: 'HBsAg', result: 'Negative', unit: '', range: 'Negative'}, {test: 'Nitrite', result: 'Positive', unit: '', range: ''},
            {test: 'Protein', result: '2+', unit: '', range: 'Negative'}, {test: 'Troponin', result: '< 0.01', unit: 'ng/mL', range: '< 0.04'},
            {test: 'ANA', result: '1:80', unit: '', range: '< 1:40'},
        ];

        expect((await check([], [{file: 'image-2.png', tests}])).labReports).toEqual([{
            file: 'image-2.png', outOfRange: [], withinRange: [], notChecked: [{why: 'the result isn\'t a plain number', tests: [
                'HBsAg: Negative (range Negative)', 'Nitrite: Positive', 'Protein: 2+ (range Negative)', 'Troponin: < 0.01 ng/mL (range < 0.04)', 'ANA: 1:80 (range < 1:40)',
            ]}],
        }]);
    });

    it.each([
        ['5.6', '3.5 – 5.1', 'HIGH'], ['5.6 H', '3.5 – 5.1', 'HIGH'], ['3.1*', '3.5 – 5.1', 'LOW'], ['5.6 mmol/L', '3.5 – 5.1', 'HIGH'], ['4,5', '3,5 – 5,1', undefined],
        ['0,125', '0,1 – 0,2', undefined], ['250,000', '150,000 – 400,000', undefined], ['90,000', '150,000 – 400,000', 'LOW'],
        ['1,250,000', '< 1,000,000', 'HIGH'], ['-2.5', '-2 to 2', 'LOW'],
        // In a report with decimal commas, a comma before three digits is one too.
        ['2,345', '0,27 - 4,20', undefined], ['5,5', '0,270 - 4,200', 'HIGH'], ['1,234.5', '0 - 500', 'HIGH'],
        ['5.6 (H)', '3-5', 'HIGH'], ['H 5.6', '3-5', 'HIGH'], ['↑5.6', '3-5', 'HIGH'], ['5.6 mmol/L H', '3-5', 'HIGH'], ['5.6 MMOL/L', '3-5', 'HIGH'], ['(L) 2.1', '3-5', 'LOW'],
    ])('reads the number of a result printed as %s, for a range of %s', async (result, range, flag) => {
        const [report] = (await check([], [{file: 'image-2.png', tests: [{test: 'K', result, unit: 'mmol/L', range}]}])).labReports;

        expect(report.outOfRange.map(test => test.flag)).toEqual(flag ? [flag] : []);
        expect(report.withinRange).toHaveLength(flag ? 0 : 1);
        expect(JSON.stringify(report)).not.toContain('mmol/L mmol/L');
    });

    it.each([
        ['1,025', '1.005-1.030'], ['250000', '150,000 – 400,000'], ['250,000', '150 – 400'], ['1,200', '0 – 5'],
    ])('checks no result whose comma could mean two things: %s, for a range of %s', async (result, range) => {
        const [report] = (await check([], [{file: 'image-2.png', tests: [{test: 'X', result, unit: '', range}]}])).labReports;

        expect(report).toMatchObject({outOfRange: [], withinRange: [],
            notChecked: [{why: 'its comma can stand for a decimal point or for thousands', tests: [`X: ${result} (range ${range})`]}]});
    });

    it('names a test without a result', async () => {
        const tests = [{test: 'Hb', result: '13', unit: 'g/dL', range: '12 - 15'},
            {test: 'K', result: '', unit: 'mmol/L', range: '3 - 5'}, {test: 'Na', result: null, unit: null, range: null}];

        expect((await check([], [{file: 'image-2.png', tests}])).labReports[0].notChecked).toEqual([{why: 'there is no result', tests: ['K: (range 3 - 5)', 'Na']}]);
    });

    it('names a file as it is attached, whatever the reader writes around its name', async () => {
        const tests = [{test: 'Hb', result: '10.9', unit: 'g/dL', range: '12.0 – 15.5'}];
        const result = await check([{file: 'Image 1 (file name image-1.png) attached', reading: 'Clear.'}], [{file: '"IMAGE-2.png"', tests}]);

        expect(result.scans[0].file).toBe('image-1.png');
        expect(result.labReports[0].file).toBe('image-2.png');
    });

    it('skips an entry with null where the schema asks for text or a number, and keeps the rest', async () => {
        const report = {
            file: 'image-2.png',
            tests: [{test: 'Hb', result: null, unit: 'g/dL', range: '12-16'}, {test: 'WBC', result: '20', unit: '', range: null}],
        };
        const scans = [{file: null, reading: 'No file.'}, {file: 'image-1.png', reading: null}, {file: 'image-1.png', reading: 'Clear.'}];
        const result = await check(scans, [report, {file: 'image-2.png', tests: [{test: 'Hb', result: null, unit: '', range: ''}]}]);

        expect(result.scans).toEqual([{file: 'image-1.png', reading: 'Clear.'}]);
        expect(result.labReports).toHaveLength(1);
        expect(result.labReports[0]).toMatchObject({outOfRange: [], withinRange: [], notChecked: [{why: 'there is no result', tests: ['Hb: (range 12-16)']},
            {why: 'the range couldn\'t be read', tests: ['WBC: 20']}]});
    });
});

describe('/medical-analysis report', () => {
    type Written = {scans: {file: string; impression: string}[]; tests: {file: string; test: string; flag: string; meaning: string}[]};
    type Read = {scans?: {file: string; reading: string}[]; reports?: {file: string; tests: Test[]}[]};

    const HB: Test = {test: 'Hb', result: '10.9', unit: 'g/dL', range: '12.0 – 15.5'};
    const TSH: Test = {test: 'TSH', result: '2.1', unit: 'mIU/L', range: '0.4 – 4.0'};
    const NOTHING: Written = {scans: [], tests: []};
    const notRecognized = (files: string) => `*Attached files not recognized as a scan or lab report, so not read: ${files}.*`;

    // The report from the attached files on: what the readers read is checked, then joined with what the last model wrote.
    const report = async (attached: string, kinds: Kind[], {scans = [], reports = []}: Read, written: unknown) => {
        const together = [[await renamed(attached), {files: kinds}, attached], {scans}, {reports}];

        return await jsonata(REPORT).evaluate([together, await jsonata(CHECK).evaluate(together), written]) as string;
    };

    it('gives each file the name it was attached with, in its heading and in what the models write', async () => {
        const text = await report(withFiles(['left knee.png', 'blood test.png'], ['old labs.txt']), [...BOTH, {file: 'old labs.txt', kind: 'lab report'}], {
            scans: [{file: 'image-1.png', reading: 'image-1.png shows a knee.'}],
            reports: [{file: 'image-2.png', tests: [HB]}, {file: 'old labs.txt', tests: [TSH]}],
        }, {
            scans: [{file: 'image-1.png', impression: 'Image 1 is normal, unlike image-2.'}],
            tests: [{file: 'image-2.png', test: 'Hb', flag: 'LOW', meaning: 'Anemia, as image-2.png suggests.'}],
        });

        expect(headings(text)).toEqual(['### left knee.png', '### blood test.png', '### old labs.txt']);
        expect(text).toContain('**Findings:** left knee.png shows a knee.');
        expect(text).toContain('**Impression:** left knee.png is normal, unlike blood test.png.');
        expect(text).toContain('Anemia, as blood test.png suggests.');
        expect(text).not.toMatch(/image-\d/i);
    });

    it('never takes a file\'s own name for the name the models knew another by', async () => {
        const text = await report(withFiles(['image-2.png', 'labs.png']), BOTH, {
            scans: [{file: 'image-1.png', reading: 'image-1.png is clear, image-2.png is not, and there is no image-3.png.'}],
            reports: [{file: 'image-2.png', tests: [HB]}],
        }, NOTHING);

        expect(headings(text)).toEqual(['### image-2.png', '### labs.png']);
        expect(text).toContain('image-2.png is clear, labs.png is not, and there is no image-3.png.');
    });

    it.each([
        ['without the extension', 'image-1', 'image-2'],
        ['in words', 'Image 1', 'Image 2'],
        ['by the title printed on it', 'Chest X-ray', 'Laboratory Report'],
    ])('gives a file its own name when a reader names it %s', async (_, scan, lab) => {
        const text = await report(withFiles(['chest.png', 'blood.png']), BOTH, {
            scans: [{file: scan, reading: 'Clear.'}],
            reports: [{file: lab, tests: [HB]}],
        }, NOTHING);

        expect(headings(text)).toEqual(['### chest.png', '### blood.png']);
    });

    it('gives two scans their own names by their numbers, and leaves a name that tells neither as written', async () => {
        const kinds = [{file: 'image-1.png', kind: 'scan'}, {file: 'image-2.png', kind: 'scan'}];
        const scans = ['Image 2', 'image-1', 'Chest X-ray'].map(file => ({file, reading: 'Clear.'}));

        expect(headings(await report(withFiles(['may.png', 'june.png']), kinds, {scans}, NOTHING))).toEqual(['### june.png', '### may.png', '### Chest X-ray']);
    });

    it('lists the values as checked, each LOW or HIGH one with its meaning, whatever else the model writes', async () => {
        const iron: Test = {test: 'Iron', result: '9', unit: null, range: 'see note'};
        const text = await report(withFiles(['labs.png']), [{file: 'image-1.png', kind: 'lab report'}], {reports: [{file: 'image-1.png', tests: [TSH, HB, iron]}]}, {
            ...NOTHING, tests: [
                {file: 'image-1.png', test: 'TSH', flag: 'HIGH', meaning: 'Made up.'},
                {file: 'labs', test: 'hb', flag: 'LOW', meaning: 'It can point to anemia.'},
            ],
        });

        expect(text).toBe([
            '### labs.png',
            '**Out of range (1 of 3)**\n- **Hb** LOW: 10.9 g/dL (range 12.0 – 15.5). It can point to anemia.',
            '**Not checked: the range couldn\'t be read (1 of 3)**\n- Iron: 9 (range see note)',
            '**Within range (1 of 3)**\n- TSH: 2.1 mIU/L (range 0.4 – 4.0)',
            '*A doctor should review these results.*',
        ].join('\n\n'));
    });

    it('takes a meaning from the entry of the same report when two reports have the test', async () => {
        const kinds = [{file: 'image-1.png', kind: 'lab report'}, {file: 'image-2.png', kind: 'lab report'}];
        const text = await report(withFiles(['may.png', 'june.png']), kinds, {
            reports: [{file: 'image-1.png', tests: [HB]}, {file: 'image-2.png', tests: [{...HB, result: '18'}]}],
        }, {
            ...NOTHING, tests: [
                {file: 'image-2.png', test: 'Hb', flag: 'HIGH', meaning: 'Too many red cells.'},
                {file: 'lab report', test: 'Hb', flag: 'LOW', meaning: 'Whose?'},
            ],
        });

        expect(text).toContain('- **Hb** LOW: 10.9 g/dL (range 12.0 – 15.5)\n\n### june.png');
        expect(text).toContain('- **Hb** HIGH: 18 g/dL (range 12.0 – 15.5). Too many red cells.');
        expect(text).not.toContain('Whose?');
    });

    it('gives a value only a meaning written for its flag, as when a report has a test twice, one LOW and one HIGH', async () => {
        const protein: Test = {test: 'Protein', result: '50', unit: 'g/L', range: '60 - 80'};
        const text = await report(withFiles(['labs.png']), [{file: 'image-1.png', kind: 'lab report'}], {
            reports: [{file: 'image-1.png', tests: [protein, {...protein, result: '3', range: '< 0.15'}, HB]}],
        }, {
            ...NOTHING, tests: [
                {file: 'image-1.png', test: 'Protein', flag: 'HIGH', meaning: 'A kidney leak.'},
                {file: 'image-1.png', test: 'Protein', flag: 'LOW', meaning: 'Malnutrition.'},
                {file: 'image-1.png', test: 'Hb', flag: 'HIGH', meaning: 'Too many red cells.'},
            ],
        });

        expect(text).toContain('LOW: 50 g/L (range 60 - 80). Malnutrition.');
        expect(text).toContain('HIGH: 3 g/L (range < 0.15). A kidney leak.');
        expect(text).not.toContain('Too many red cells.');
    });

    it('keeps the values when the model\'s reply isn\'t in the form it was asked for', async () => {
        const text = await report(withFiles(['labs.png']), [{file: 'image-1.png', kind: 'lab report'}], {reports: [{file: 'image-1.png', tests: [HB]}]}, 'Low Hb.');

        expect(text).toContain('- **Hb** LOW: 10.9 g/dL (range 12.0 – 15.5)');
    });

    it('never takes a text file for an image with the same number', async () => {
        const attached = withFiles(['chest.png'], ['image-1.txt']).replace(/(### Image 1[\s\S]*?)\n\n(### File[\s\S]*)$/, '$2\n\n$1');
        const text = await report(attached, [{file: 'image-1.png', kind: 'scan'}], {
            scans: [{file: 'image-1.png', reading: 'image-1.png is clear, whatever image-1.txt says.'}],
        }, {...NOTHING, scans: [{file: 'image-1.png', impression: 'Image 1 is normal.'}]});

        expect(text).toContain('chest.png is clear, whatever image-1.txt says.');
        expect(text).toContain('chest.png is normal.');
    });

    it('lists a result that is no plain number as not checked', async () => {
        const text = await report(withFiles(['labs.png']), [{file: 'image-1.png', kind: 'lab report'}], {
            reports: [{file: 'image-1.png', tests: [TSH, {test: 'HBsAg', result: 'Negative', unit: '', range: ''}]}],
        }, NOTHING);

        expect(text).toContain('**Not checked: the result isn\'t a plain number (1 of 2)**\n- HBsAg: Negative\n\n**Within range (1 of 2)**');
    });

    it('says which scan or lab report could not be read, next to what was', async () => {
        const kinds = [{file: 'image-1.png', kind: 'scan'}, {file: 'Image 2 (image-2.png)', kind: 'lab report'}, {file: 'image-3.png', kind: 'other'}];
        const labs = '### labs.png\n\nThis looks like a lab report, but no results could be read from it.';
        const attached = withFiles(['chest.png', 'labs.png', 'cat.png']);

        expect(await report(attached, kinds, {scans: [{file: 'image-1.png', reading: 'Clear.'}]}, {...NOTHING, scans: [{file: 'image-1.png', impression: 'Normal.'}]})).toBe([
            '### chest.png', '**Findings:** Clear.', '**Impression:** Normal.', labs, notRecognized('cat.png'), '*A doctor should review these results.*',
        ].join('\n\n'));
        expect(await report(attached, kinds, {scans: [{file: 'image-1.png', reading: ' '}], reports: [{file: 'image-2.png', tests: []}]}, NOTHING)).toBe([
            '### chest.png', 'This looks like a medical scan, but it couldn\'t be read.', labs, notRecognized('cat.png'),
        ].join('\n\n'));
    });

    it('names every file the classifier left out or called something else, so none goes missing unnoticed', async () => {
        const attached = withFiles(['blood.pdf page 1.jpg', 'lipids.pdf page 1.jpg', 'cat.png']);
        const read = {reports: [{file: 'image-1.jpg', tests: [HB]}]};

        expect(await report(attached, [{file: 'image-1.jpg', kind: 'lab report'}, {file: 'image-3.png', kind: 'other'}], read, NOTHING))
            .toContain(notRecognized('lipids.pdf page 1.jpg, cat.png'));
        expect(await report(withFiles(['a.png', 'b.png']), BOTH, {scans: [{file: 'image-1.png', reading: 'Clear.'}], reports: [{file: 'image-2.png', tests: [HB]}]}, NOTHING))
            .not.toContain('not recognized');
    });

    it('says only how many files were left out when a model named a file in its own words, as it may be any of them', async () => {
        const attached = withFiles(['a.png', 'b.png', 'c.png']);
        const scans = [{file: 'image-1.png', reading: 'Clear.'}];

        expect(await report(attached, [{file: 'image-1.png', kind: 'scan'}, {file: 'Knee X-ray', kind: 'scan'}], {scans}, NOTHING)).toContain(notRecognized('1'));
        expect(await report(withFiles(['a.png', 'b.png']), [{file: 'image-1.png', kind: 'scan'}, {file: 'Knee X-ray', kind: 'scan'}], {scans}, NOTHING))
            .not.toContain('not recognized');
        expect(await report(attached, [{file: 'image-1.png', kind: 'scan'}], {scans: [{file: 'Chest X-ray', reading: 'Clear.'}]}, NOTHING))
            .toContain(notRecognized('b.png, c.png'));
    });

    it('says only how many files are unread when a reader names one in its own way, as it may be any of them', async () => {
        const kinds = [{file: 'image-1.png', kind: 'scan'}, {file: 'image-2.png', kind: 'scan'}];
        const read = (files: string[]) => report(withFiles(['may.png', 'june.png']), kinds, {scans: files.map(file => ({file, reading: 'Clear.'}))}, NOTHING);

        expect(await read(['image-1.png', 'Chest X-ray'])).not.toContain('couldn\'t be read');
        expect(await read(['Chest X-ray'])).toContain('*Attached files that look like a scan or lab report, but couldn\'t be read: 1.*');
    });

    it('counts two reports with the same printed title as two', async () => {
        const kinds = [{file: 'image-1.png', kind: 'lab report'}, {file: 'image-2.png', kind: 'lab report'}];
        const reports = [HB, TSH].map(test => ({file: 'Laboratory Report', tests: [test]}));

        expect(await report(withFiles(['may.png', 'june.png']), kinds, {reports}, NOTHING)).not.toContain('couldn\'t be read');
    });

    it('names an unread file that the classifier named without its extension, and counts one it named in its own words', async () => {
        const read = {scans: [{file: 'image-1.png', reading: 'Clear.'}]};
        const kinds = (second: string) => [{file: 'image-1', kind: 'scan'}, {file: second, kind: 'scan'}];

        expect(await report(withFiles(['may.png', 'june.png']), kinds('image-2'), read, NOTHING)).toContain(
            '### june.png\n\nThis looks like a medical scan, but it couldn\'t be read.',
        );
        expect(await report(withFiles(['may.png', 'june.png']), kinds('Knee X-ray'), read, NOTHING)).toContain('couldn\'t be read: 1.*');
    });

    it('doesn\'t say nothing was found when the classifier recognised a file it named in its own words', async () => {
        const kinds = [{file: 'Laboratory report', kind: 'lab report'}, {file: 'image-2.png', kind: 'other'}];

        expect(await report(withFiles(['a.png', 'b.png']), kinds, {}, NOTHING)).toBe(
            'One of the attached files looks like a medical scan or lab report, but it couldn\'t be read.',
        );
    });

    it('says how many explanations are missing, as when the model\'s answer was cut short', async () => {
        const labs = {reports: [{file: 'image-1.png', tests: [HB, {...HB, test: 'Hct'}, TSH]}]};
        const kinds = [{file: 'image-1.png', kind: 'lab report'}];
        const meaning = {file: 'image-1.png', test: 'Hb', flag: 'LOW', meaning: 'Anemia.'};

        expect(await report(withFiles(['labs.png']), kinds, labs, '{\n ')).toContain('*Missing explanations: 2 of 2.');
        expect(await report(withFiles(['labs.png']), kinds, labs, {...NOTHING, tests: [meaning]})).toContain('*Missing explanations: 1 of 2.');
        expect(await report(withFiles(['labs.png']), kinds, labs, {...NOTHING, tests: [meaning, {...meaning, test: 'Hct'}]})).not.toContain('Missing');
    });

    it('says so when nothing was read, whatever the model writes', async () => {
        const nothing = 'No medical image or lab report was found in the attached files.';
        const cat = {...NOTHING, scans: [{file: 'image-1.png', impression: 'A healthy cat.'}]};

        expect(await report(withFiles(['cat.png']), [{file: 'image-1.png', kind: 'other'}], {}, cat)).toBe(nothing);
        expect(await report('My Hb is 10.9, is that low?', [], {}, NOTHING)).toBe(nothing);
    });
});

describe('/medical-analysis last model', () => {
    // MedGemma sometimes goes on to tests that aren't there until its context window is full. The cut reply can't be read
    // then, so the right explanations at its start are lost too.
    it('can write only so much that its reply always comes to an end', () => {
        const {scans, tests} = (JSON.parse(medicalAnalysis.nodes.find(node => node.id === 'explain')!.data.format!.onSuccess) as {
            properties: Record<'scans' | 'tests', {maxItems: number; items: {properties: Record<string, {maxLength?: number}>}}>;
        }).properties;

        expect(tests.maxItems).toBeLessThanOrEqual(25);
        expect(tests.items.properties.meaning.maxLength).toBeLessThanOrEqual(300);
        expect(scans.maxItems).toBeLessThanOrEqual(10);
        expect(scans.items.properties.impression.maxLength).toBeLessThanOrEqual(500);
    });
});

describe('/medical-analysis Aggregators', () => {
    // An Aggregator's output follows the order of its edges in the file, and the expressions read it by position.
    const inputsOf = (id: string) => medicalAnalysis.edges.filter(edge => edge.target === id).map(edge => edge.source);

    it('and every other step get the files with the pages of the PDFs among them', () => {
        expect(medicalAnalysis.edges.filter(edge => edge.source === 'medical-file').map(edge => edge.target)).toEqual(['pdf-pages']);
    });

    it('get their inputs in the order the expressions read them', () => {
        expect(inputsOf('with-kinds')).toEqual(['rename', 'classifier', 'pdf-pages']);
        expect(inputsOf('together')).toEqual(['with-kinds', 'scan', 'lab']);
        expect(inputsOf('with-answer')).toEqual(['together', 'check', 'explain']);
    });
});
