/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it, vi} from 'vitest';
import {ChartDataSchema} from '../../../../nodes/ChartNode/types/input.types';
import {chartElements, chartFromBlock, chatChartsPrompt, hasChartBlock, isChartShown, resultCharts} from './chatCharts';


const OHLC = {labels: ['Mon', 'Tue'], datasets: [{label: 'Close', data: [230.5, 228.1]}], title: 'TSLA'};
const LABELED = {labels: ['Q1', 'Q2', 'Q3'], data: [5, 7, 6]};
const POINTS = [{x: 'Mon', y: 1}, {x: 'Tue', y: 3}, {x: 'Wed', y: 2}];

describe('resultCharts', () => {
    it('draws Chart.js data and {labels, data} straight away, named after the command', () => {
        expect(resultCharts(OHLC, 'stock')).toEqual([{data: OHLC, ask: false, lineLabel: '/stock'}]);
        expect(resultCharts(LABELED, 'sales')).toEqual([{data: LABELED, ask: false, lineLabel: '/sales'}]);
    });

    it('draws Chart.js data however few its values', () => {
        expect(resultCharts({labels: ['Mon'], datasets: [{data: [1]}]}, 'x')).toHaveLength(1);
    });

    it('asks first about a number array or a list of points, as a whole chart', () => {
        expect(resultCharts([4, 8, 15], 'x')).toEqual([{data: [4, 8, 15], ask: true, lineLabel: '/x'}]);
        expect(resultCharts(POINTS, 'x')).toEqual([{data: POINTS, ask: true, lineLabel: '/x'}]);
    });

    it('offers nothing for one or two values, nor for chart data without any', () => {
        expect(resultCharts([4, 8], 'x')).toEqual([]);
        expect(resultCharts([{x: 'Mon', y: 1}], 'x')).toEqual([]);
        expect(resultCharts([], 'x')).toEqual([]);
        expect(resultCharts({labels: [], datasets: []}, 'x')).toEqual([]);
        expect(resultCharts({labels: ['a'], data: []}, 'x')).toEqual([]);
    });

    it('ignores text and other shapes', () => {
        expect(resultCharts('Bearish below 230.', 'x')).toEqual([]);
        expect(resultCharts({findings: ['a']}, 'x')).toEqual([]);
        expect(resultCharts(null, 'x')).toEqual([]);
        expect(resultCharts(42, 'x')).toEqual([]);
    });

    it('finds each chart among an Aggregator\'s outputs, in their order', () => {
        const charts = resultCharts(['Bearish below 230.', OHLC, [1, 2, 3], [9]], 'stock');

        expect(charts.map(({data, ask}) => ({data, ask}))).toEqual([{data: OHLC, ask: false}, {data: [1, 2, 3], ask: true}]);
    });

    it('takes an array of rows as a table, with no charts, however short', () => {
        const rows = (count: number) => Array.from({length: count}, (_, day) => [day, 230 + day, 229 + day, 231 + day]);

        expect(resultCharts(rows(2), 'x')).toEqual([]);
        expect(resultCharts([[230, 231, 229], [228, null, 227], [226, 227, 225]], 'x')).toEqual([]);
        expect(resultCharts([['time', 'low', 'high', 'open'], ...rows(100)], 'x')).toEqual([]);
    });

    it('takes an array with more than four charts in it as a table too, with none', () => {
        const lists = (count: number) => Array.from({length: count}, (_, index) => [index, index + 1, index + 2]);

        expect(resultCharts(['Five sources.', ...lists(4)], 'x')).toHaveLength(4);
        expect(resultCharts(['Five sources.', ...lists(5)], 'x')).toEqual([]);
    });

    it('checks a long result\'s rows with zod only as far as it must: zod\'s failures are slow', () => {
        const parse = vi.spyOn(ChartDataSchema, 'safeParse');

        resultCharts(Array.from({length: 4000}, (_, day) => ({day, close: 200 + day})), 'x');
        expect(parse).not.toHaveBeenCalled();

        resultCharts([['time', 'close'], ...Array.from({length: 4000}, (_, day) => [day, 200 + day, 201 + day])], 'x');
        expect(parse.mock.calls.length).toBeLessThanOrEqual(5);

        parse.mockRestore();
    });

    it('draws nothing from labelled data without labels', () => {
        expect(resultCharts({labels: [], data: [1, 2, 3]}, 'x')).toEqual([]);
        expect(resultCharts({labels: [], datasets: [{data: [1, 2, 3]}]}, 'x')).toEqual([]);
    });

    it('looks no deeper than an array\'s elements', () => {
        expect(resultCharts({chart: OHLC}, 'x')).toEqual([]);
        expect(resultCharts([{chart: OHLC}, ['text', [1, 2, 3]]], 'x')).toEqual([]);
    });

    it('keeps only what the chart draws', () => {
        const [chart] = resultCharts({...LABELED, summary: 'Up 20%'}, 'x');

        expect(chart.data).toEqual(LABELED);
    });
});

describe('chartFromBlock', () => {
    it('reads the JSON of a chart block', () => {
        expect(chartFromBlock(JSON.stringify(OHLC), {forgiving: false})).toEqual(OHLC);
        expect(chartFromBlock('[3, 1, 2]', {forgiving: false})).toEqual([3, 1, 2]);
    });

    it('needs the forgiving parser for JSON with a trailing comma', () => {
        const sloppy = '{"labels": ["a", "b"], "data": [1, 2],}';

        expect(chartFromBlock(sloppy, {forgiving: false})).toBeUndefined();
        expect(chartFromBlock(sloppy, {forgiving: true})).toEqual({labels: ['a', 'b'], data: [1, 2]});
    });

    it('gives nothing for a block cut short, one that holds no chart, or a chart with no values', () => {
        expect(chartFromBlock('{"labels": ["a", "b"], "data": [1,', {forgiving: false})).toBeUndefined();
        expect(chartFromBlock('{"findings": ["a"]}', {forgiving: true})).toBeUndefined();
        expect(chartFromBlock('not a chart at all', {forgiving: true})).toBeUndefined();
        expect(chartFromBlock('[]', {forgiving: true})).toBeUndefined();
        expect(chartFromBlock('{"labels": [], "datasets": []}', {forgiving: false})).toBeUndefined();
        expect(chartFromBlock('{"labels": [], "datasets": [{"data": [1, 2, 3]}]}', {forgiving: false})).toBeUndefined();
    });

    it('draws a model\'s list however short: it asked for a chart', () => {
        expect(chartFromBlock('[4, 8]', {forgiving: false})).toEqual([4, 8]);
    });
});

describe('chartElements', () => {
    it('finds the charts among an array\'s elements, by index', () => {
        expect([...chartElements(['text', [1, 2, 3], [], OHLC, [9, 8]]).keys()]).toEqual([1, 3]);
    });
});

describe('isChartShown', () => {
    it('shows a chart built for one at once, and a list once the answer is Plot', () => {
        const [drawn] = resultCharts(OHLC, 'x');
        const [asked] = resultCharts([1, 2, 3], 'x');

        expect(isChartShown(drawn, undefined)).toBe(true);
        expect([undefined, false, true].map(plot => isChartShown(asked, plot))).toEqual([false, false, true]);
    });
});

describe('hasChartBlock', () => {
    it('finds a line that opens a chart block, not the words in passing', () => {
        expect(hasChartBlock('The closes:\n\n```chart\n[1, 2, 3]\n```')).toBe(true);
        expect(hasChartBlock('```Chart\n[1, 2, 3]')).toBe(true);
        expect(hasChartBlock('~~~chart\n[1, 2, 3]\n~~~')).toBe(true);
        expect(hasChartBlock('```chart json\n[1, 2, 3]\n```')).toBe(true);
        expect(hasChartBlock('```json\n[1, 2, 3]\n```')).toBe(false);
        expect(hasChartBlock('```chart-json\n[1, 2, 3]\n```')).toBe(true);
        expect(hasChartBlock('```charts\n[1, 2, 3]\n```')).toBe(false);
        expect(hasChartBlock('```\ncode\n```\nChart of the results is not available.')).toBe(false);
        expect(hasChartBlock('a ```chart block, in passing')).toBe(false);
    });
});

describe('chatChartsPrompt', () => {
    it('shows the model how to draw a chart, and that a workflow draws one with a Display Chart node', () => {
        const prompt = chatChartsPrompt();

        expect(prompt).toContain('```chart\n{"labels"');
        expect(prompt).toContain('Display Chart node');
        expect(prompt).not.toContain('already drawn');
    });

    it('says when a chart of the result is already drawn under the reply', () => {
        expect(chatChartsPrompt(resultCharts(OHLC, 'stock'))).toContain('already drawn under your reply');
    });

    it('says nothing of a chart that waits for Plot', () => {
        expect(chatChartsPrompt(resultCharts([1, 2, 3], 'x'))).not.toContain('already drawn');
    });
});
