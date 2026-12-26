/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import type {PDFPageProxy} from 'pdfjs-dist';
import {isReadable, layOutText, pageText} from './pageText';


const HEIGHT = 10;

type Place = {x?: number; y?: number; width?: number; hasEOL?: boolean; turned?: boolean};

const item = (str: string, {x = 0, y = 0, width = 40, hasEOL = false, turned = false}: Place = {}) =>
    ({str, width, hasEOL, height: str.trim() ? HEIGHT : 0, dir: 'ltr', transform: [...(turned ? [0, HEIGHT, -HEIGHT, 0] : [HEIGHT, 0, 0, HEIGHT]), x, y], fontName: 'f'});
// pdf.js's blank item between two others: its width says nothing here, as it isn't always in the page's units.
const blank = item(' ', {width: 7});
const lineEnd = item('', {width: 0, hasEOL: true});

describe('layOutText', () => {
    it('puts a table\'s columns apart, so a value stays next to its name', () => {
        const items = [
            item('Test'), blank, item('Result', {x: 100}), blank, item('Range', {x: 200, hasEOL: true}),
            item('Hemoglobin'), blank, item('10.9', {x: 100}), blank, item('12.0 - 15.5', {x: 200, hasEOL: true}),
        ];

        expect(layOutText(items)).toBe('Test | Result | Range\nHemoglobin | 10.9 | 12.0 - 15.5');
    });

    it('goes by the places of the words, whatever width the blank between them has', () => {
        const wide = item(' ', {width: 900});

        expect(layOutText([item('The'), wide, item('quick', {x: 49}), wide, item('fox', {x: 100})])).toBe('The quick fox');
    });

    it('works along a line turned on its side, and right to left', () => {
        expect(layOutText([item('Hb', {turned: true}), blank, item('10.9', {y: 100, turned: true})])).toBe('Hb | 10.9');
        expect(layOutText([item('one', {x: 100}), blank, item('two', {x: 51}), blank, item('three', {x: -50})])).toBe('one two | three');
    });

    it('keeps values apart when the PDF draws the later columns first, where pdf.js gives no blank', () => {
        expect(layOutText([item('12.0 - 15.5', {x: 300}), item('10.9', {x: 200}), item('Hemoglobin', {x: 50})])).toBe('12.0 - 15.5 | 10.9 | Hemoglobin');
        expect(layOutText([item('one', {x: 100}), item('two', {x: 57})])).toBe('one two');
    });

    it('marks a raised number, so a footnote or an exponent isn\'t part of the value', () => {
        const raised = (str: string, place: Place) => ({...item(str, {...place, y: 4}), height: 6});

        expect(layOutText([item('10.9'), raised('1', {x: 40, width: 4}), item('g/dL', {x: 100})])).toBe('10.9^1 | g/dL');
        expect(layOutText([item('x10'), raised('9', {x: 40, width: 4}), item('/L', {x: 44})])).toBe('x10^9/L');
        expect(layOutText([item('H'), {...raised('2', {x: 40, width: 4}), transform: [HEIGHT, 0, 0, HEIGHT, 40, -3]}, item('O', {x: 44})])).toBe('H2O');
    });

    it('joins the parts of a word drawn one after another', () => {
        expect(layOutText([item('Hemo'), item('globin', {x: 40.5}), item('´', {x: 60, width: 5})])).toBe('Hemoglobin´');
    });

    it('keeps the page\'s own bars, and adds none at a line\'s ends', () => {
        expect(layOutText([blank, item('|-5|'), blank, lineEnd, blank, item('|x| = 3')])).toBe('|-5|\n|x| = 3');
    });

    it('leaves out more than one empty line', () => {
        expect(layOutText([item('Title'), lineEnd, lineEnd, lineEnd, lineEnd, item('Text')])).toBe('Title\n\nText');
    });

    it('is empty for a page with nothing but blanks and marks', () => {
        expect(layOutText([blank, lineEnd, {type: 'beginMarkedContent', id: 'a'}])).toBe('');
    });
});

describe('isReadable', () => {
    it('refuses what a font that doesn\'t say its letters gives, and takes text in any script, with a few odd bullets', () => {
        const gibberish = Array.from({length: 45}, (_, i) => String.fromCharCode(3 + i)).join('');

        expect(isReadable(gibberish)).toBe(false);
        expect(isReadable('\uE001\uE002\uE003 | \uE004')).toBe(false);
        expect(isReadable('ヘモグロビン 10,9\nГемоглобин | 10.9 ≥ 5 µg')).toBe(true);
        expect(isReadable('\uF0B7 WBC 5.2\n\uF0B7 Hb 10.9\n\uF0B7 PLT 210')).toBe(true);
        expect(isReadable('')).toBe(true);
    });
});

describe('pageText', () => {
    it('says that the page\'s own text is missing when only what was added to it can be read', async () => {
        const page = (str: string) => ({getTextContent: async () => ({items: [item(str)]})}) as unknown as PDFPageProxy;
        const field = {id: '1', subtype: 'Widget', fieldName: 'name', fieldValue: 'Jane Sample'};
        const typed = {id: '2', subtype: 'FreeText', textContent: ['London']};

        expect(await pageText(page('\uE001\uE002\uE003'), [field])).toBe('[The page\'s own text couldn\'t be read: it may be a scan.]\n\nFilled in the form:\nname: Jane Sample');
        expect(await pageText(page('Name:'), [field, typed])).toBe('Name:\n\nFilled in the form:\nname: Jane Sample\n\nTyped onto the page:\nLondon');
        expect(await pageText(page('\uE001\uE002\uE003'), [])).toBe('');
    });
});
