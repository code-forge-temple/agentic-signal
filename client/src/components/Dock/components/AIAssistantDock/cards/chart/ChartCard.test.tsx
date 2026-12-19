/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {ChartOptions} from 'chart.js';
import {ChartCard} from './ChartCard';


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

const OHLC = {labels: ['Mon', 'Tue'], datasets: [{label: 'Open', data: [1, 2]}, {label: 'Close', data: [3, 4]}], title: 'TSLA'};

describe('a chart card', () => {
    it('draws the chart on top, then its title, a chip for each line and what it is, with the chart\'s own title left out', () => {
        render(<ChartCard data={OHLC} command="stock" />);

        expect(screen.getByRole('region', {name: 'Chart, TSLA'})).not.toBeNull();
        expect(screen.getByTestId('line-chart').dataset.ownTitle).toBe('false');
        expect(screen.getByText('TSLA')).not.toBeNull();
        expect(screen.getByRole('button', {name: 'Open'}).getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByText('Line chart · from /stock')).not.toBeNull();
    });

    it('says it was drawn from the conversation when no command gave it', () => {
        render(<ChartCard data={OHLC} />);

        expect(screen.getByText('Line chart · drawn from the conversation')).not.toBeNull();
    });

    it('hides a line when its chip is clicked, and shows it again on a second click', () => {
        render(<ChartCard data={OHLC} />);

        fireEvent.click(screen.getByRole('button', {name: 'Close'}));
        expect(screen.getByTestId('line-chart').textContent).toBe('Open | (Close)');
        expect(screen.getByRole('button', {name: 'Close'}).getAttribute('aria-pressed')).toBe('false');

        fireEvent.click(screen.getByRole('button', {name: 'Close'}));
        expect(screen.getByTestId('line-chart').textContent).toBe('Open | Close');
    });

    it('starts afresh when handed another chart, as when a message above it is deleted: no line of it hidden', () => {
        const {rerender} = render(<ChartCard data={OHLC} />);

        fireEvent.click(screen.getByRole('button', {name: 'Close'}));
        rerender(<ChartCard data={{...OHLC, title: 'IBM'}} />);

        expect(screen.getByTestId('line-chart').textContent).toBe('Open | Close');
    });

    it('opens large in a dialog named after the chart, with the same lines shown and hidden', async () => {
        render(<ChartCard data={OHLC} />);

        fireEvent.click(screen.getByRole('button', {name: 'Close'}));
        fireEvent.click(screen.getByRole('button', {name: 'Open large'}));

        const dialog = await screen.findByRole('dialog', {name: 'TSLA'});

        expect(dialog.querySelector('[data-testid="line-chart"]')?.textContent).toBe('Open | (Close)');
        expect(screen.getByText('Line chart · drawn from the conversation', {selector: '[role="dialog"] span'})).not.toBeNull();
    });
});
