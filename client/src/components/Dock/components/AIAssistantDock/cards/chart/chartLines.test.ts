/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {chartAbout, lineChips, toggleLine, withHiddenLines} from './chartLines';


const LINES = {
    labels: ['Mon', 'Tue'],
    datasets: [
        {label: 'Open', data: [1, 2], borderColor: 'hsl(210, 75%, 65%)'},
        {data: [3, 4], borderColor: 'hsl(30, 75%, 65%)'},
        {label: 'Close', data: [5, 6], backgroundColor: '#ff0000'},
    ],
};

describe('a chart card\'s lines', () => {
    it('get a chip each, in its colour, marked when hidden, and named by its place when the data names it not', () => {
        expect(lineChips(LINES, [2])).toEqual([
            {index: 0, name: 'Open', color: 'hsl(210, 75%, 65%)', hidden: false},
            {index: 1, name: 'Line 2', color: 'hsl(30, 75%, 65%)', hidden: false},
            {index: 2, name: 'Close', color: '#ff0000', hidden: true},
        ]);
    });

    it('say whether each is hidden, so Chart.js shows again a line it hid', () => {
        expect(withHiddenLines(LINES, [1]).datasets.map(dataset => (dataset as {hidden?: boolean}).hidden)).toEqual([false, true, false]);
        expect(withHiddenLines(LINES, []).datasets.map(dataset => (dataset as {hidden?: boolean}).hidden)).toEqual([false, false, false]);
    });

    it('hide when shown and show when hidden', () => {
        expect(toggleLine([], 1)).toEqual([1]);
        expect(toggleLine([0, 1], 1)).toEqual([0]);
    });
});

describe('a chart card\'s footer', () => {
    it('says it is a line chart, and whose: a command\'s, or the conversation\'s', () => {
        expect(chartAbout('stock')).toBe('Line chart · from /stock');
        expect(chartAbout()).toBe('Line chart · drawn from the conversation');
    });
});
