/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {readPdf} from './readPdf';


const LONG_TEXT = 'A page of text long enough to stand on its own, without a picture.';

const page = vi.hoisted(() => ({text: vi.fn(), picture: vi.fn(), annotations: vi.fn()}));
const LAYERS = vi.hoisted(() => ({isVisible: (layer: unknown) => layer !== 'hidden'}));
const library = vi.hoisted(() => ({open: vi.fn()}));

vi.mock('./annotations', () => ({pageAnnotations: page.annotations, printAsShown: () => undefined, isShown: () => true, hasAdditions: (list: unknown[]) => list.length > 0}));
vi.mock('./layers', () => ({layersAsShown: async () => LAYERS}));
vi.mock('./pageText', () => ({pageText: page.text}));
vi.mock('./pagePicture', () => ({pagePicture: page.picture}));
vi.mock('./pdfLibrary', () => ({withPdfDocument: library.open}));

const pdfOf = (numPages: number) => ({
    numPages,
    getPage: async () => ({cleanup: () => undefined}),
}) as unknown as PDFDocumentProxy;
const file = {name: 'labs.pdf', base64: 'JVBERi0='};
const running = () => new AbortController().signal;

describe('readPdf', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        library.open.mockImplementation((_: string, read: (document: PDFDocumentProxy) => unknown) => read(pdfOf(1)));
        page.annotations.mockResolvedValue([]);
        page.text.mockResolvedValue(LONG_TEXT);
        page.picture.mockResolvedValue('AAAA');
    });

    it('draws a page with text only when images cover much of it', async () => {
        page.picture.mockResolvedValue(undefined);

        expect(await readPdf(file, 'automatic', running())).toEqual([{number: 1, text: LONG_TEXT}]);
        expect(page.picture).toHaveBeenCalledWith(expect.anything(), 'largeImages', LAYERS);
    });

    it.each([['', 'nothing'], ['Page 3', 'drawing']])('draws a page with the text "%s" when it needs %s more', async (text, needs) => {
        page.text.mockResolvedValue(text);

        expect(await readPdf(file, 'automatic', running())).toEqual([{number: 1, text, picture: 'AAAA'}]);
        expect(page.picture).toHaveBeenCalledWith(expect.anything(), needs, LAYERS);
    });

    it('draws a page that something was added to, unless that is on a hidden layer', async () => {
        page.annotations.mockResolvedValueOnce([{id: '1', oc: 'hidden'}]);
        await readPdf(file, 'automatic', running());
        expect(page.picture).toHaveBeenLastCalledWith(expect.anything(), 'largeImages', LAYERS);

        page.annotations.mockResolvedValue([{id: '1', oc: 'visible'}, {id: '2'}]);

        expect(await readPdf(file, 'automatic', running())).toEqual([{number: 1, text: LONG_TEXT, picture: 'AAAA'}]);
        expect(page.picture).toHaveBeenCalledWith(expect.anything(), 'nothing', LAYERS);
    });

    it('only reads text, or only draws, when told to', async () => {
        expect(await readPdf(file, 'text', running())).toEqual([{number: 1, text: LONG_TEXT}]);
        expect(page.picture).not.toHaveBeenCalled();

        page.text.mockClear();
        expect(await readPdf(file, 'images', running())).toEqual([{number: 1, text: '', picture: 'AAAA'}]);
        expect(page.text).not.toHaveBeenCalled();
        expect(page.picture).toHaveBeenCalledWith(expect.anything(), 'nothing', LAYERS);
    });

    it('reads the other pages when one is damaged, and fails when all are', async () => {
        library.open.mockImplementation((_: string, read: (document: PDFDocumentProxy) => unknown) => read(pdfOf(2)));
        page.text.mockRejectedValueOnce(new Error('bad page'));

        expect(await readPdf(file, 'text', running())).toEqual([{number: 1, text: '', isUnreadable: true}, {number: 2, text: LONG_TEXT}]);

        page.text.mockRejectedValue(new Error('bad page'));
        await expect(readPdf(file, 'text', running())).rejects.toThrow('"labs.pdf" couldn\'t be read: bad page');
    });

    it('names the file it can not read, and says when it needs a password', async () => {
        library.open.mockRejectedValueOnce(new Error('Invalid PDF structure.'));
        await expect(readPdf(file, 'automatic', running())).rejects.toThrow('"labs.pdf" couldn\'t be read: Invalid PDF structure.');

        library.open.mockRejectedValueOnce(Object.assign(new Error('No password given'), {name: 'PasswordException'}));
        await expect(readPdf(file, 'automatic', running())).rejects.toThrow('"labs.pdf" is protected with a password. Attach a copy without one.');
    });

    it('stops at the next page once it is told to', async () => {
        const reading = new AbortController();

        library.open.mockImplementation((_: string, read: (document: PDFDocumentProxy) => unknown) => read(pdfOf(50)));
        page.text.mockImplementation(async () => {
            reading.abort();

            return LONG_TEXT;
        });

        await expect(readPdf(file, 'text', reading.signal)).rejects.toMatchObject({name: 'AbortError'});
        expect(page.text).toHaveBeenCalledTimes(1);
    });
});
