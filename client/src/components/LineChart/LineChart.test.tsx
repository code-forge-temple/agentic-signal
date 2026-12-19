/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, render} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {ChartOptions} from 'chart.js';
import {LineChart} from './LineChart';
import {roomyPointRadius} from './chartOptions';
import {toLineData} from './lineData';


const drawn = vi.hoisted(() => ({options: undefined as ChartOptions<'line'> | undefined}));

// jsdom has no canvas: the chart only keeps the options it was given.
vi.mock('react-chartjs-2', () => ({
    Line: ({options}: {options: ChartOptions<'line'>}) => {
        drawn.options = options;

        return null;
    },
}));

afterEach(() => {
    cleanup();
});

// A chart `width` pixels wide over `points` labels, as Chart.js hands it to a scriptable option.
const chartOf = (width: number, points: number) => ({chart: {width, data: {labels: Array.from({length: points}, (_, day) => day)}}}) as Parameters<typeof roomyPointRadius>[0];

const LINE = toLineData([1, 2, 3], 'Sales')!;

const ownTitleAndLegend = () => [drawn.options?.plugins?.title?.display, drawn.options?.plugins?.legend?.display];

describe('roomyPointRadius', () => {
    it('leaves out the dots while points are closer than 8 px, as 100 days are in a chat reply', () => {
        expect(roomyPointRadius(chartOf(420, 100))).toBe(0);
    });

    it('draws them where each point has room, as a week does, or 100 days on a wide chart', () => {
        expect(roomyPointRadius(chartOf(420, 5))).toBe(3);
        expect(roomyPointRadius(chartOf(1000, 100))).toBe(3);
        expect(roomyPointRadius(chartOf(800, 100))).toBe(3);
    });

    it('draws none for a chart with no points', () => {
        expect(roomyPointRadius(chartOf(420, 0))).toBe(0);
    });
});

describe('LineChart', () => {
    it('keeps Chart.js\'s dots and tooltips as they are by default, as the Display Chart node draws them', () => {
        render(<LineChart lineData={LINE} />);

        expect(drawn.options?.elements).toBeUndefined();
        expect(drawn.options?.interaction).toBeUndefined();
    });

    it('draws its title and legend by default, and leaves them to a card around it when bare', () => {
        render(<LineChart lineData={{...LINE, title: 'Sales'}} />);
        expect(ownTitleAndLegend()).toEqual([true, true]);

        render(<LineChart lineData={{...LINE, title: 'Sales'}} bare />);
        expect(ownTitleAndLegend()).toEqual([false, false]);
    });

    it('hides crowded points when asked, with the tooltip at the point nearest the pointer', () => {
        render(<LineChart lineData={LINE} hideCrowdedPoints />);

        expect(drawn.options?.elements?.point?.radius).toBe(roomyPointRadius);
        expect(drawn.options?.interaction).toEqual({mode: 'nearest', intersect: false});
    });
});
