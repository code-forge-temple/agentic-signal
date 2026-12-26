/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it, vi} from 'vitest';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {layersAsShown} from './layers';


describe('layersAsShown', () => {
    it('gives the layers for printing, each as it is on the screen', async () => {
        const onScreen = new Map([['background', {visible: true}], ['paper only', {visible: false}]]);
        const onPaper = {setVisibility: vi.fn()};
        const document = {getOptionalContentConfig: async ({intent = 'display'} = {}) => (intent === 'print' ? onPaper : onScreen)};

        expect(await layersAsShown(document as unknown as PDFDocumentProxy)).toBe(onPaper);
        expect(onPaper.setVisibility.mock.calls).toEqual([['background', true, false], ['paper only', false, false]]);
    });
});
