/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {WorkflowOutputNodeDescriptor} from '../../../../../nodes/WorkflowOutputNode/descriptor';
import {CHART_CARD} from './chartCardType';


const OHLC = {labels: ['Mon', 'Tue'], datasets: [{label: 'Close', data: [230.5, 228.1]}], title: 'TSLA'};
const LABELED = {labels: ['Q1', 'Q2', 'Q3'], data: [5, 7, 6]};
const POINTS = [{x: 'Mon', y: 1}, {x: 'Tue', y: 3}, {x: 'Wed', y: 2}];

describe('the chart card', () => {
    it('reads the formats a Display Chart node reads, however few their values', () => {
        for (const data of [OHLC, LABELED, POINTS, [4, 8, 15], [4], {labels: ['Mon'], datasets: [{data: [1]}]}]) {
            expect(CHART_CARD.read(data)).toEqual(data);
        }
    });

    it('keeps only what the chart draws', () => {
        expect(CHART_CARD.read({...LABELED, summary: 'Up 20%'})).toEqual(LABELED);
    });

    it('reads nothing from chart data with no values, or values with no labels to put them at', () => {
        for (const data of [[], {labels: [], datasets: []}, {labels: ['a'], data: []}, {labels: [], data: [1, 2, 3]}, {labels: [], datasets: [{data: [1, 2, 3]}]}]) {
            expect(CHART_CARD.read(data)).toBeUndefined();
        }
    });

    it('reads nothing from lines that are all gaps, and a chart from one value among them', () => {
        expect(CHART_CARD.read({labels: ['2027', '2028'], datasets: [{label: 'Projection', data: [null, null]}]})).toBeUndefined();
        expect(CHART_CARD.read({labels: ['2027', '2028'], data: [null, null]})).toBeUndefined();
        expect(CHART_CARD.read({labels: ['2027', '2028'], datasets: [{data: [null, null]}, {data: [null, 311.7]}]})).toBeDefined();
    });

    it('reads nothing from text or other shapes', () => {
        for (const data of ['Bearish below 230.', {findings: ['a']}, null, 42, [[1, 2], [3, 4]]]) {
            expect(CHART_CARD.read(data)).toBeUndefined();
        }
    });

    it('lets the model read a result\'s chart as it is, so it can answer about its values', () => {
        expect(CHART_CARD.forModel).toBeUndefined();
    });

    it('shows the model how to draw a chart in a reply, always with a block, and how a workflow does', () => {
        expect(CHART_CARD.blockPrompt).toContain('```chart\n{"labels"');
        expect(CHART_CARD.blockPrompt).toContain('In a reply, always draw with a ```chart block, never with {"card": "chart", "data": ...}');
        expect(CHART_CARD.blockPrompt).toContain('only what a command\'s workflow returns from its Workflow Output');
        expect(CHART_CARD.blockPrompt).toContain('Display Chart node');
    });

    it('is named in the Workflow Output\'s description, which the model reads where it builds workflows, for that output only', () => {
        const {description} = WorkflowOutputNodeDescriptor.metadata;

        expect(description).toContain('{"card": "chart", "data": <chart data as a Display Chart node takes it>}');
        expect(description).toContain('wrap its data on its way into the Workflow Output');
        expect(description).toContain('Other nodes, such as a Display Chart, a Display 3D Structure or an LLM node, take the data unwrapped.');
    });
});
