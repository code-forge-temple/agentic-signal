/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import {markdownFilePrefix, markdownImageFilePrefix} from '@shared/utils';
import medicalAnalysis from './builtin/medical-analysis.json';


// The JSON Reformatter that keeps a file's reading only when the classifier agrees on its kind.
const CHECK = medicalAnalysis.nodes.find(node => node.id === 'check')?.data.jsonataExpression ?? '';

type Checked = {scans: {file: string; reading: string}[]};

const QUESTION = 'What do these show?';

// The message with images and text files under their headings, as the app attaches them.
const withFiles = (images: string[], texts: string[] = []) => [
    QUESTION,
    ...images.map((name, index) => `${markdownImageFilePrefix(index + 1, name)}![${name}](data:image/png;base64,AAAA)`),
    ...texts.map(name => `${markdownFilePrefix(name)}\`\`\`text\nHb 10\n\`\`\``),
].join('\n\n');

// The Aggregator's output: the message, the scan reader's, the lab report reader's and the classifier's.
const check = (scans: {file: string; reading: string}[], labels: {file: string; kind: string}[], message = QUESTION) =>
    jsonata(CHECK).evaluate([message, {scans}, {reports: []}, {files: labels}]) as Promise<Checked>;

describe('/medical-analysis check', () => {
    it('doesn\'t take one file\'s kind for another whose name holds it', async () => {
        const result = await check(
            [{file: 'ct-scan.png', reading: 'No fracture.'}, {file: 'scan.png', reading: 'Invented from a lab report.'}],
            [{file: 'ct-scan.png', kind: 'scan'}, {file: 'scan.png', kind: 'lab report'}],
        );

        expect(result.scans).toEqual([{file: 'ct-scan.png', reading: 'No fracture.'}]);
    });

    it('matches a name written in other case, with a path, or without its extension', async () => {
        const result = await check(
            [{file: 'C:\\Users\\me\\XRAY-400.JPG', reading: 'Clear.'}, {file: 'knee', reading: 'Effusion.'}],
            [{file: 'xray-400.jpg', kind: 'scan'}, {file: 'scans/knee.png', kind: 'scan'}],
        );

        expect(result.scans.map(scan => scan.reading)).toEqual(['Clear.', 'Effusion.']);
    });

    it('reads the name of a single attached file', async () => {
        const result = await check(
            [{file: 'knee.png (x-ray)', reading: 'Effusion.'}],
            [{file: 'Knee.PNG', kind: 'scan'}],
            withFiles(['knee.png']),
        );

        expect(result.scans.map(scan => scan.reading)).toEqual(['Effusion.']);
    });

    it('matches a name copied from its heading, in quotes or with the heading\'s words around it', async () => {
        const result = await check(
            [{file: '"report.png"', reading: 'Quoted.'}, {file: 'Image 2 (file name "xray.jpg") attached', reading: 'Wrapped.'}],
            [{file: 'File name "report.png"', kind: 'scan'}, {file: 'xray.jpg', kind: 'scan'}],
            withFiles(['report.png', 'xray.jpg']),
        );

        expect(result.scans.map(scan => scan.reading)).toEqual(['Quoted.', 'Wrapped.']);
    });

    it('finds the attached file whatever a model writes around its name: part of its heading, quotes dropped, or words of its own', async () => {
        const result = await check(
            [{file: 'Image 1 (file name xray.jpg)', reading: 'Part of the heading.'}, {file: 'knee.png (scan)', reading: 'Own words.'}],
            [{file: 'xray.jpg', kind: 'scan'}, {file: 'Image 2 (file name "knee.png") attached', kind: 'scan'}],
            withFiles(['xray.jpg', 'knee.png']),
        );

        expect(result.scans.map(scan => scan.reading)).toEqual(['Part of the heading.', 'Own words.']);
    });

    it('takes the longest attached name a model\'s words hold, so "ct-scan.png" isn\'t "scan.png"', async () => {
        const result = await check(
            [{file: 'Image 2 (file name ct-scan.png)', reading: 'No fracture.'}, {file: 'scan.png (lab)', reading: 'Invented from a lab report.'}],
            [{file: 'ct-scan.png', kind: 'scan'}, {file: 'scan.png', kind: 'lab report'}],
            withFiles(['scan.png', 'ct-scan.png']),
        );

        expect(result.scans).toEqual([{file: 'Image 2 (file name ct-scan.png)', reading: 'No fracture.'}]);
    });

    it('keeps a name whole that has brackets or an apostrophe in it, as a browser download\'s can', async () => {
        const result = await check(
            [
                {file: 'File name "scan (1).txt"', reading: 'Quoted.'},
                {file: 'Image 1 (file name scan (2).png) attached', reading: 'Wrapped.'},
                {file: 'john\'s xray.png', reading: 'Apostrophe.'},
                {file: 'File name: knee.png', reading: 'Colon.'},
            ],
            [
                {file: 'scan (1).txt', kind: 'scan'},
                {file: 'scan (2).png', kind: 'scan'},
                {file: 'Image 2 (file name "john\'s xray.png")', kind: 'scan'},
                {file: 'knee.png', kind: 'scan'},
            ],
            withFiles(['scan (2).png', 'john\'s xray.png', 'knee.png'], ['scan (1).txt']),
        );

        expect(result.scans.map(scan => scan.reading)).toEqual(['Quoted.', 'Wrapped.', 'Apostrophe.', 'Colon.']);
    });

    it('drops a reading named without its extension when two attached files share that name', async () => {
        const result = await check(
            [{file: 'xray', reading: 'Which one?'}, {file: 'knee', reading: 'Only one knee.'}],
            [{file: 'xray.png', kind: 'scan'}, {file: 'xray.jpg', kind: 'lab report'}, {file: 'knee.png', kind: 'scan'}],
            withFiles(['xray.jpg', 'xray.png', 'knee.png']),
        );

        expect(result.scans.map(scan => scan.reading)).toEqual(['Only one knee.']);
    });

    it('skips an entry with null where the schema asks for text or a number, and keeps the rest', async () => {
        const report = {
            file: 'labs.png',
            tests: [{test: 'Hb', value: null, unit: 'g/dL', range: '12-16'}, {test: 'WBC', value: 20, unit: '', range: null}],
        };
        const labels = [{file: null, kind: 'scan'}, {file: 'xray.png', kind: 'scan'}, {file: 'labs.png', kind: 'lab report'}];
        const scans = [{file: null, reading: 'No file.'}, {file: 'xray.png', reading: null}, {file: 'xray.png', reading: 'Clear.'}];
        const result = await jsonata(CHECK).evaluate([withFiles(['xray.png', 'labs.png']), {scans}, {reports: [report]}, {files: labels}]) as
            Checked & {labReports: {tests: {test: string; flag: string}[]}[]};

        expect(result.scans.map(scan => scan.reading)).toEqual(['Clear.']);
        expect(result.labReports[0].tests).toEqual([{test: 'WBC', value: 20, unit: '', range: null, flag: 'range not read'}]);
    });

    it('doesn\'t take scan.png for scan.jpg', async () => {
        const result = await check([{file: 'scan.png', reading: 'Wrong file.'}], [{file: 'scan.jpg', kind: 'scan'}]);

        expect(result.scans).toEqual([]);
    });
});
