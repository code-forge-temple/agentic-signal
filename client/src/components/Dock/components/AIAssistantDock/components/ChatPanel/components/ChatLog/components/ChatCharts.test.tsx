/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {ComponentProps} from 'react';
import {ChatLog} from '../ChatLog';
import {ROLE} from '../../../../../../../../../constants';
import {ChatEntry, CommandResults} from '../../../../../constants';
import {resultCharts} from '../../../../../utils/chatCharts';


// jsdom has no canvas: the chart shows its lines as text.
vi.mock('react-chartjs-2', () => ({
    Line: ({data}: {data: {datasets: {label?: string; data: number[]}[]}}) => (
        <div data-testid="line-chart">{data.datasets.map(dataset => `${dataset.label}: ${dataset.data.join(',')}`).join(' | ')}</div>
    ),
}));

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
});

const OHLC = {labels: ['Mon', 'Tue'], datasets: [{label: 'Close', data: [230.5, 228.1]}]};
const results = (payload: unknown, extra: Partial<CommandResults> = {}): CommandResults =>
    ({label: 'Results of /stock', content: 'Results of /stock', charts: resultCharts(payload, 'stock'), ...extra});
const conversation = (reply: ChatEntry): ChatEntry[] => [{role: ROLE.USER, content: '/stock IBM'}, reply];

const props = (messages: ChatEntry[], overrides: Partial<ComponentProps<typeof ChatLog>> = {}): ComponentProps<typeof ChatLog> => ({
    messages,
    minimumContext: 32768,
    isLoading: false,
    onLoadWorkflow: vi.fn(),
    onDeleteMessage: vi.fn(),
    onResendMessage: vi.fn(),
    commands: [],
    onRunSuggestion: vi.fn(),
    onSkipSuggestion: vi.fn(),
    onPlotAnswer: vi.fn(),
    onPreviewFile: vi.fn(),
    ...overrides,
});

describe('a command result\'s charts', () => {
    it('are drawn under the reply, which takes the chat\'s width', async () => {
        const {container} = render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'IBM rose.', commandResults: results(OHLC)}))} />);
        const chart = await screen.findByTestId('line-chart');

        expect(chart.textContent).toBe('Close: 230.5,228.1');
        expect(screen.getByText('IBM rose.').compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(container.querySelector('.chat-log-row.assistant')?.classList.contains('draws-chart')).toBe(true);
        expect(screen.queryByText('Plot the command output?')).toBeNull();
    });

    it('name a line the data doesn\'t name after the command', async () => {
        render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'Up.', commandResults: results({labels: ['a', 'b'], data: [1, 2]})}))} />);

        expect((await screen.findByTestId('line-chart')).textContent).toBe('/stock: 1,2');
    });

    it('ask "Plot the command output?" about a number array, and pass on the answer', async () => {
        const onPlotAnswer = vi.fn();

        render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'Up.', commandResults: results([1, 2, 3])}), {onPlotAnswer})} />);

        await screen.findByText('Plot the command output?');
        expect(screen.queryByTestId('line-chart')).toBeNull();

        fireEvent.click(screen.getByRole('button', {name: 'Plot'}));
        fireEvent.click(screen.getByRole('button', {name: 'Skip'}));

        expect(onPlotAnswer.mock.calls).toEqual([[1, true], [1, false]]);
    });

    it('draw the asked charts once the answer is Plot, and ask no more', async () => {
        render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'Up.', commandResults: results([1, 2, 3], {plot: true})}))} />);

        expect((await screen.findByTestId('line-chart')).textContent).toBe('/stock: 1,2,3');
        expect(screen.queryByText('Plot the command output?')).toBeNull();
    });

    it('stay undrawn once the answer is Skip, and ask no more, in a reply as wide as its text', async () => {
        const {container} = render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'Up.', commandResults: results([1, 2, 3], {plot: false})}))} />);

        await screen.findByText('Skipped plotting the command output');
        expect(screen.queryByTestId('line-chart')).toBeNull();
        expect(screen.queryByText('Plot the command output?')).toBeNull();
        expect(container.querySelector('.chat-log-row.assistant')?.classList.contains('draws-chart')).toBe(false);
    });

    it('keep a chart already drawn as it is when Plot adds the asked ones', async () => {
        const reply = (plot?: boolean): ChatEntry => ({role: ROLE.ASSISTANT, content: 'Up.', commandResults: results([[1, 2, 3, 4], OHLC], {plot})});
        const {rerender} = render(<ChatLog {...props(conversation(reply()))} />);
        const drawn = await screen.findByTestId('line-chart');

        rerender(<ChatLog {...props(conversation(reply(true)))} />);

        const charts = await screen.findAllByTestId('line-chart');

        expect(charts.map(chart => chart.textContent)).toEqual(['/stock: 1,2,3,4', 'Close: 230.5,228.1']);
        expect(charts[1]).toBe(drawn);
    });

    it('wait for the reply to finish', async () => {
        const reply: ChatEntry = {role: ROLE.ASSISTANT, content: 'IBM ro', commandResults: results(['text', OHLC, [1, 2, 3]])};

        render(<ChatLog {...props(conversation(reply), {isLoading: true})} />);

        await screen.findByText('IBM ro');
        expect(screen.queryByTestId('line-chart')).toBeNull();
        expect(screen.queryByText('Plot the command output?')).toBeNull();
    });

    it('show a JSON result in the fold as the fold\'s own text', async () => {
        const reply: ChatEntry = {role: ROLE.ASSISTANT, content: 'Up.', commandResults: results(OHLC, {shown: 'Shown in the fold'})};

        render(<ChatLog {...props(conversation(reply))} />);
        fireEvent.click(await screen.findByRole('button', {name: /Results of \/stock/}));

        expect(await screen.findByText('Shown in the fold')).not.toBeNull();
    });
});

describe('a chart the AI Buddy draws in its reply', () => {
    const chartReply = (block: string) => `The closes:\n\n\`\`\`chart\n${block}\n\`\`\`\n\nAll up.`;

    it('is drawn where its chart block is, with no code and no Load Workflow', async () => {
        const {container} = render(<ChatLog {...props([{role: ROLE.ASSISTANT, content: chartReply(JSON.stringify(OHLC))}])} />);

        expect((await screen.findByTestId('line-chart')).textContent).toBe('Close: 230.5,228.1');
        expect(screen.getByText('All up.').compareDocumentPosition(screen.getByTestId('line-chart')) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
        expect(container.querySelector('pre')).toBeNull();
        expect(screen.queryByRole('button', {name: 'Load Workflow'})).toBeNull();
        expect(container.querySelector('.chat-log-row')?.classList.contains('draws-chart')).toBe(true);
    });

    it('is drawn from a tilde fence too, in a reply as wide as the chat', async () => {
        const {container} = render(<ChatLog {...props([{role: ROLE.ASSISTANT, content: `Closes:\n\n~~~chart\n${JSON.stringify(OHLC)}\n~~~`}])} />);

        expect((await screen.findByTestId('line-chart')).textContent).toBe('Close: 230.5,228.1');
        expect(container.querySelector('.chat-log-row')?.classList.contains('draws-chart')).toBe(true);
    });

    it('shows a placeholder while its block streams in', async () => {
        render(<ChatLog {...props([{role: ROLE.ASSISTANT, content: 'The closes:\n\n```chart\n{"labels": ["a", "b"], "data": [1,'}], {isLoading: true})} />);

        expect(await screen.findByText(/Drawing chart/)).not.toBeNull();
        expect(screen.queryByTestId('line-chart')).toBeNull();
    });

    it('is drawn from JSON with a trailing comma once the reply is finished', async () => {
        render(<ChatLog {...props([{role: ROLE.ASSISTANT, content: chartReply('{"labels": ["a", "b"], "data": [1, 2],}')}])} />);

        expect((await screen.findByTestId('line-chart')).textContent).toBe('Line: 1,2');
    });

    it('isn\'t drawn when it has values but no labels to put them at', async () => {
        render(<ChatLog {...props([{role: ROLE.ASSISTANT, content: chartReply('{"labels": [], "datasets": [{"data": [1, 2, 3]}]}')}])} />);

        expect(await screen.findByText('Couldn\'t draw this chart')).not.toBeNull();
        expect(screen.queryByTestId('line-chart')).toBeNull();
    });

    it('shows as code, under a note, when it holds no chart', async () => {
        const {container} = render(<ChatLog {...props([{role: ROLE.ASSISTANT, content: chartReply('{"findings": ["a"]}')}])} />);

        expect(await screen.findByText('Couldn\'t draw this chart')).not.toBeNull();
        expect(container.querySelector('pre')?.textContent).toBe('{"findings": ["a"]}');
        expect(screen.queryByTestId('line-chart')).toBeNull();
    });

    it('stays code in a user\'s message', async () => {
        const {container} = render(<ChatLog {...props([{role: ROLE.USER, content: chartReply('[1, 2, 3]')}])} />);

        await screen.findByText('All up.');
        expect(screen.queryByTestId('line-chart')).toBeNull();
        expect(container.querySelector('.chat-log-row')?.classList.contains('draws-chart')).toBe(false);
    });
});
