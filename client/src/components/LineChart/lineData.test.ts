/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {lineColor, toLineData} from './lineData';
import {ChartData, ChartDataset} from '../nodes/ChartNode/types/input.types';


const hueOf = (color: unknown) => Number(/^hsl\((\d+), 75%, 65%\)$/.exec(String(color))?.[1]);

// One line: the data, the label, one color for the line and its points, and a curve.
function expectLine (dataset: ChartDataset | undefined, data: (number | null)[], label = 'Sales') {
    expect(dataset).toMatchObject({label, data, tension: 0.4, borderColor: lineColor(0, 1), backgroundColor: lineColor(0, 1)});
}

describe('toLineData', () => {
    it('keeps Chart.js data and its title, giving each line one color', () => {
        const input = {labels: ['a', 'b'], datasets: [{label: 'One', data: [1, 2]}, {data: [3, 4]}], title: 'Chart'};
        const result = toLineData(input, 'Sales');
        const [first, second] = result?.datasets ?? [];

        expect(result?.labels).toEqual(['a', 'b']);
        expect(result?.title).toBe('Chart');
        expect(first).toMatchObject({label: 'One', data: [1, 2], borderColor: lineColor(0, 2), backgroundColor: lineColor(0, 2)});
        expect(second).toMatchObject({data: [3, 4], borderColor: lineColor(1, 2), backgroundColor: lineColor(1, 2)});
    });

    it('keeps a line\'s own color, for its points and legend box too', () => {
        const datasets = [{data: [1], borderColor: 'red'}, {data: [2], backgroundColor: 'teal'}, {data: [3], borderColor: 'red', backgroundColor: 'pink'}];
        const result = toLineData({labels: ['a'], datasets}, '');

        expect(result?.datasets.map(({borderColor, backgroundColor}) => [borderColor, backgroundColor])).toEqual([['red', 'red'], ['teal', 'teal'], ['red', 'pink']]);
    });

    it('draws labels with one data array as one line named after the node, and keeps the title', () => {
        const result = toLineData({labels: ['a', 'b'], data: [5, 6], title: 'T'}, 'Sales');

        expect(result?.labels).toEqual(['a', 'b']);
        expect(result?.title).toBe('T');
        expectLine(result?.datasets[0], [5, 6]);
        expect(toLineData({labels: ['a'], data: [5]}, 'Sales')).not.toHaveProperty('title');
    });

    it('keeps a null in a line\'s values, where Chart.js leaves a gap', () => {
        const lines = toLineData({labels: ['2025', '2026', '2027'], datasets: [{label: 'Past', data: [1, 2, null]}, {label: 'Projection', data: [null, 2, 3]}]}, 'Sales');

        expect(lines?.datasets.map(dataset => dataset.data)).toEqual([[1, 2, null], [null, 2, 3]]);
        expectLine(toLineData({labels: ['a', 'b', 'c'], data: [5, null, 7]}, 'Sales')?.datasets[0], [5, null, 7]);
    });

    it('draws points by x, and numbers by position', () => {
        const points = toLineData([{x: 'Mon', y: 1}, {x: 'Tue', y: 3}], 'Sales');
        const numbers = toLineData([4, 8, 15], 'Sales');

        expect(points?.labels).toEqual(['Mon', 'Tue']);
        expectLine(points?.datasets[0], [1, 3]);
        expect(numbers?.labels).toEqual([0, 1, 2]);
        expectLine(numbers?.datasets[0], [4, 8, 15]);
    });

    it('names a line "Line" when the node has no title', () => {
        expect(toLineData([1, 2], '')?.datasets[0].label).toBe('Line');
    });

    it('gives nothing for no input, an empty array, or an unknown shape', () => {
        expect(toLineData(null, 'Sales')).toBeUndefined();
        expect(toLineData([], 'Sales')).toBeUndefined();
        expect(toLineData([['nested']] as unknown as ChartData, 'Sales')).toBeUndefined();
        expect(toLineData({labels: []} as unknown as ChartData, 'Sales')).toBeUndefined();
    });
});

describe('lineColor', () => {
    it('spreads the lines\' hues evenly round the color wheel, by how many there are', () => {
        expect([0, 1].map(index => hueOf(lineColor(index, 2)))).toEqual([210, 30]);
        expect([0, 1, 2, 3].map(index => hueOf(lineColor(index, 4)))).toEqual([210, 300, 30, 120]);
    });

    it('keeps lines at least 30 degrees apart for up to twelve of them', () => {
        const hues = Array.from({length: 12}, (_, index) => hueOf(lineColor(index, 12))).sort((a, b) => a - b);
        const gaps = hues.map((hue, index) => (hues[index + 1] ?? hues[0] + 360) - hue);

        expect(Math.min(...gaps)).toBe(30);
    });

    it('gives the same colors on every call', () => {
        expect(lineColor(2, 5)).toBe(lineColor(2, 5));
    });
});
