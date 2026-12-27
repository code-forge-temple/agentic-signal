/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {fencedCode, markdownFilePrefix, markdownImageFilePrefix} from '@shared/utils';
import {pdfPageName} from '../../../../../services/pdf/pageName';
import {assignFiles, buildFilesDescription, inputFiles} from './taskFiles';
import {AgentTask} from './types';


const textFile = (name: string, text = name) => `\n\n${markdownFilePrefix(name)}${fencedCode(text)}\n\n`;
const image = (index: number, name: string) => `\n\n${markdownImageFilePrefix(index, name)}![${name}](data:image/png;base64,${btoa(name)})\n\n`;
const MESSAGE = `Compare them.${textFile('plan.md', 'Plan A')}${image(1, 'scan.png')}${image(2, 'ct-scan.png')}`;
const FILES = inputFiles(MESSAGE);
const names = (files: {name: string}[]) => files.map(({name}) => name);

beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('inputFiles', () => {
    it('finds the text files and images, each as the message has it', () => {
        expect(FILES).toEqual([
            {name: 'plan.md', image: undefined, markdown: `${markdownFilePrefix('plan.md')}${fencedCode('Plan A')}`},
            {name: 'scan.png', image: 1, markdown: `${markdownImageFilePrefix(1, 'scan.png')}![scan.png](data:image/png;base64,${btoa('scan.png')})`},
            {name: 'ct-scan.png', image: 2, markdown: expect.stringContaining('ct-scan.png') as string},
        ]);
    });

    it('finds them in each text of a list or an object, a file that comes twice once', () => {
        const input = [MESSAGE, {more: textFile('plan.md', 'Plan A') + textFile('notes.md')}, 5, null];

        expect(names(inputFiles(input))).toEqual(['plan.md', 'scan.png', 'ct-scan.png', 'notes.md']);
        expect(inputFiles(['no files', 42])).toEqual([]);
    });
});

describe('buildFilesDescription', () => {
    it('lists each name once, and says nothing without files', () => {
        expect(buildFilesDescription([...FILES, {...FILES[0], markdown: 'another plan.md'}])).toContain('assigning to tasks):\n- plan.md\n- scan.png\n- ct-scan.png');
        expect(buildFilesDescription([])).toBe('');
    });
});

describe('assignFiles', () => {
    const OTHER: AgentTask = {content: 'Read the rest.', files: ['plan.md', 'scan.png', 'ct-scan.png']};
    // The first task's files. The other task has every file, so none is left over for the first.
    const filesFor = (task: Partial<AgentTask>, files = FILES) => names(assignFiles([{content: 'Read it.', ...task}, {...OTHER, files: names(files)}], files)[0]);

    it('gives a task the files the planner names, small mistakes included, each once', () => {
        expect(filesFor({files: ['scan.png', 'plan.md', 'scan.png']})).toEqual(['plan.md', 'scan.png']);
        expect(filesFor({files: ['Plan.MD', 'ct scan.png']})).toEqual(['plan.md', 'ct-scan.png']);
        expect(filesFor({files: ['Image 2 (file name "ct-scan.png")']})).toEqual(['ct-scan.png']);
        expect(filesFor({files: ['plan', 'Image 1']})).toEqual(['plan.md', 'scan.png']);
    });

    it('goes by the numbers in the headings before a file\'s own name', () => {
        const downloads = inputFiles(['image.png', 'image (1).png', 'image (2).png'].map((name, index) => image(index + 1, name)).join(''));

        expect([1, 2, 3].map(number => filesFor({files: [`Image ${number}`]}, downloads))).toEqual([['image.png'], ['image (1).png'], ['image (2).png']]);
        expect(filesFor({files: ['image (2).png']}, downloads)).toEqual(['image (2).png']);
    });

    it('takes a number for a heading\'s only when it isn\'t the name of a file', () => {
        const camera = inputFiles(image(1, 'xray.jpg') + image(2, 'image1.jpeg'));

        expect(filesFor({files: ['image1']}, camera)).toEqual(['image1.jpeg']);
        expect(['Image 1', 'image #1', 'Image 1 (the X-ray)'].map(entry => filesFor({files: [entry]}, camera))).toEqual([['xray.jpg'], ['xray.jpg'], ['xray.jpg']]);
        expect(filesFor({files: ['image2']})).toEqual(['ct-scan.png']);
        // One of two images: neither, rather than the wrong one.
        expect(filesFor({files: ['image 1 and 2']})).toEqual([]);
    });

    it('ignores an entry without letters: it fits no file, not even one without a name before its extension', () => {
        const withEnv = inputFiles(textFile('.env') + image(1, 'a.png'));

        expect([filesFor({files: ['']}, withEnv), filesFor({files: ['...']}, withEnv)]).toEqual([[], []]);
    });

    it('guesses nothing: a name no file has, or that fits two, is ignored with a warning', () => {
        expect(filesFor({files: ['other.pdf', 'plan.md']})).toEqual(['plan.md']);
        expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('"other.pdf"'));
        expect(filesFor({files: ['scan']}, inputFiles(textFile('scan.md') + image(1, 'scan.png')))).toEqual([]);
    });

    it('takes a PDF\'s name for its text and the pictures of its pages, also when it only has those', () => {
        const pages = [1, 2].map(page => pdfPageName('labs.pdf', page));
        const scanned = inputFiles(pages.map((page, index) => image(index + 1, page)).join(''));

        expect(filesFor({files: ['labs.pdf']}, scanned)).toEqual(pages);
        expect(filesFor({files: ['labs']}, scanned)).toEqual(pages);
        expect(filesFor({files: ['labs.pdf']}, [...inputFiles(textFile('labs.pdf')), ...scanned])).toEqual(['labs.pdf', ...pages]);
        expect(filesFor({files: [pages[1]]}, scanned)).toEqual([pages[1]]);
    });

    it('takes a photo that is only called like a page for a file of its own', () => {
        const photos = inputFiles(image(1, 'Report page 1.jpg') + image(2, 'chart.png'));

        expect(filesFor({content: 'Describe the chart for the report'}, photos)).toEqual([]);
        expect(filesFor({files: ['report']}, photos)).toEqual([]);
    });

    it('takes the files a task only names in its text, not a shorter name inside a longer one', () => {
        const page = pdfPageName('labs.pdf', 2);
        const pdf = [...inputFiles(textFile('labs.pdf')), ...inputFiles(image(1, page))];

        expect(filesFor({content: 'Read the text in ct-scan.png.', files: []})).toEqual(['ct-scan.png']);
        expect(filesFor({content: 'Compare "scan.png" with plan.md, please'})).toEqual(['plan.md', 'scan.png']);
        expect(filesFor({content: `Read ${page}`, files: []}, pdf)).toEqual([page]);
        expect(filesFor({content: 'Read plan.md.bak and my-plan.md'})).toEqual([]);
    });

    it('takes a page of a PDF a task\'s text names without the ".jpg", and all of them when it names more by number alone', () => {
        const pages = [1, 2, 3].map(page => pdfPageName('labs.pdf', page));
        const scanned = inputFiles(pages.map((page, index) => image(index + 1, page)).join(''));
        const read = (content: string) => filesFor({content}, scanned);

        expect(assignFiles([1, 2, 3].map(page => ({content: `Read labs.pdf page ${page}.`, files: []})), scanned).map(names)).toEqual(pages.map(page => [page]));
        expect(read('Compare labs.pdf page 1 with labs.pdf page 3')).toEqual([pages[0], pages[2]]);
        expect(['Compare labs.pdf page 1 and 3', 'Read labs.pdf page 1-3', 'Read labs.pdf'].map(read)).toEqual([pages, pages, pages]);
    });

    it('goes by capitals only for names that differ in nothing else', () => {
        const twins = inputFiles(image(1, 'A.png') + image(2, 'a.png') + image(3, 'b.png'));

        expect(filesFor({content: 'Describe a.png and B.PNG'}, twins)).toEqual(['a.png', 'b.png']);
        expect(filesFor({files: ['a.png', 'A.PNG']}, twins)).toEqual(['a.png']);
    });

    it('takes no number in a task\'s text for an image\'s: the task gets the files that are left', () => {
        const both = [['scan.png', 'ct-scan.png'], ['plan.md']];
        const contents = ['Compare image 1 and 2', 'Describe each image\n1. The bones\n2. The rest', 'Look at every image 2 times'];

        expect(contents.map(content => assignFiles([{content, files: []}, {content: 'x', files: ['plan.md']}], FILES).map(names))).toEqual([both, both, both]);
    });

    it('finds a name whose accents are written another way, as on a Mac', () => {
        const mac = inputFiles(textFile('résumé.pdf'.normalize('NFD')) + textFile('café.md'));

        expect(names(mac)[0]).not.toBe('résumé.pdf');
        expect(filesFor({content: 'Read résumé.pdf'}, mac)).toEqual([names(mac)[0]]);
        expect(filesFor({content: 'Read café.md'.normalize('NFD')}, mac)).toEqual(['café.md']);
    });

    it('finds names in texts written without spaces', () => {
        const chinese = inputFiles(textFile('合同.md') + textFile('计划.md') + textFile('report.pdf'));
        const report = ['report.pdf를 읽고 요약하세요', 'อ่านreport.pdfและสรุป'];

        expect(report.map(content => filesFor({content}, chinese))).toEqual([['report.pdf'], ['report.pdf']]);

        expect(filesFor({content: '请阅读合同.md的内容'}, chinese)).toEqual(['合同.md']);
        expect(filesFor({content: '请比较计划.md和report.pdf的内容'}, chinese)).toEqual(['计划.md', 'report.pdf']);
        expect(filesFor({content: 'Read myreport.pdf'}, chinese)).toEqual([]);
    });

    it('doesn\'t take them from the text of a task with files of its own, or that builds on earlier tasks', () => {
        const compare = {content: 'Compare what plan.md and scan.png say.', files: []};

        expect(filesFor({content: 'Read plan.md. Another task reads scan.png.', files: ['plan.md']})).toEqual(['plan.md']);
        expect(names(assignFiles([OTHER, {...compare, dependsOn: [0]}], FILES)[1])).toEqual([]);
        // There's no earlier task it could build on.
        expect(filesFor({...compare, dependsOn: [0]})).toEqual(['plan.md', 'scan.png']);
    });

    it('gives a file no task got to the task whose text names it, whatever else that one has or builds on', () => {
        const compare = {content: 'Compare the plan with ct-scan.png.', files: [], dependsOn: [0]};
        const read = {content: 'Read plan.md, then scan.png.', files: ['plan.md']};

        expect(assignFiles([read, compare], FILES).map(names)).toEqual([['plan.md', 'scan.png'], ['ct-scan.png']]);
        expect(console.warn).not.toHaveBeenCalled();
    });

    it('gives a file no task got to the tasks without files that build on no other', () => {
        const tasks: AgentTask[] = [{content: 'Describe the image', files: []}, {content: 'x', files: ['plan.md']}, {content: 'Sum up', files: [], dependsOn: [0]}];

        expect(assignFiles(tasks, FILES).map(names)).toEqual([['scan.png', 'ct-scan.png'], ['plan.md'], []]);
        expect(console.warn).not.toHaveBeenCalled();
    });

    it('warns when no task can take a file that is left', () => {
        expect(assignFiles([{content: 'x', files: ['plan.md']}], FILES).map(names)).toEqual([['plan.md']]);
        expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('"scan.png", "ct-scan.png"'));
    });

    it('gives both of two files of the same name, and none when there are none', () => {
        const twins = [...FILES, {name: 'plan.md', markdown: 'another plan'}];

        expect(assignFiles([{content: 'x', files: ['plan.md']}, OTHER], twins)[0].map(({markdown}) => markdown)).toEqual([FILES[0].markdown, 'another plan']);
        expect(assignFiles([{content: 'x', files: ['plan.md']}], [])).toEqual([[]]);
    });
});
