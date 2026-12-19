/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {ChartOptions} from 'chart.js';
import {ChartOutput} from './ChartDialogs';
import {LineData, toLineData} from '../../../LineChart';


// jsdom has no canvas: the chart shows its lines as text, a hidden one in brackets, and whether it draws its own title.
vi.mock('react-chartjs-2', () => ({
    Line: ({data, options}: {data: {datasets: {label?: string; hidden?: boolean}[]}; options: ChartOptions<'line'>}) => (
        <div data-testid="line-chart" data-own-title={String(options.plugins?.title?.display)}>
            {data.datasets.map(dataset => (dataset.hidden ? `(${dataset.label})` : dataset.label)).join(' | ')}
        </div>
    ),
}));

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
});

const OHLC = toLineData({labels: ['Mon', 'Tue'], datasets: [{label: 'Open', data: [1, 2]}, {label: 'Close', data: [3, 4]}], title: 'TSLA'}, 'Display Chart');
const output = (lineData: LineData | undefined) => <ChartOutput open onClose={() => {}} title="Display Chart" lineData={lineData} />;

describe('the Display Chart node\'s output', () => {
    it('opens the chart large, as the AI Buddy\'s chart cards do: its title and a chip for each line under it', () => {
        render(output(OHLC));

        expect(screen.getByRole('dialog', {name: 'Display Chart'})).not.toBeNull();
        expect(screen.getByRole('region', {name: 'Chart, TSLA'}).className).toContain('chat-card-large');
        expect(screen.getByTestId('line-chart').dataset.ownTitle).toBe('false');
        expect(screen.getByText('TSLA')).not.toBeNull();
        expect(screen.getByRole('button', {name: 'Open'}).getAttribute('aria-pressed')).toBe('true');
    });

    it('hides a line when its chip is clicked, and keeps it hidden when new data comes, as a Timer brings it', () => {
        const {rerender} = render(output(OHLC));

        fireEvent.click(screen.getByRole('button', {name: 'Close', pressed: true}));
        expect(screen.getByTestId('line-chart').textContent).toBe('Open | (Close)');

        rerender(output(toLineData({labels: ['Mon', 'Tue'], datasets: [{label: 'Open', data: [1, 2]}, {label: 'Close', data: [5, 6]}], title: 'TSLA'}, 'Display Chart')));
        expect(screen.getByTestId('line-chart').textContent).toBe('Open | (Close)');
    });

    it('says there\'s no data before a chart has come', () => {
        render(output(undefined));

        expect(screen.getByText('No data')).not.toBeNull();
    });
});
