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
import {resultCards} from '../../../../../cards/cards';


// jsdom has no canvas: the chart shows its lines as text.
vi.mock('react-chartjs-2', () => ({
    Line: ({data}: {data: {datasets: {label?: string; data: number[]}[]}}) => (
        <div data-testid="line-chart">{data.datasets.map(dataset => `${dataset.label}: ${dataset.data.join(',')}`).join(' | ')}</div>
    ),
}));

// A square of land in place of the world's outline, which a flight card's map loads.
vi.mock('../../../../../../../../WorldMap/useLandOutline', () => ({useLandOutline: () => ({rings: [[-3, 50, 2, 50, 2, 54, -3, 54, -3, 50]], borders: []})}));

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
});

const OHLC = {labels: ['Mon', 'Tue'], datasets: [{label: 'Close', data: [230.5, 228.1]}]};
const chart = (data: unknown) => ({card: 'chart', data});
const results = (payload: unknown, extra: Partial<CommandResults> = {}): CommandResults =>
    ({label: 'Results of /stock', content: 'Results of /stock', cards: resultCards(payload, 'stock'), ...extra});
const conversation = (reply: ChatEntry): ChatEntry[] => [{role: ROLE.USER, content: '/stock IBM'}, reply];
const drawsCard = (container: HTMLElement) => container.querySelector('.chat-log-row.assistant')?.classList.contains('draws-card');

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
    onPreviewFile: vi.fn(),
    ...overrides,
});

describe('a command result\'s cards', () => {
    it('are drawn under the reply, which takes the chat\'s width', async () => {
        const {container} = render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'IBM rose.', commandResults: results(chart(OHLC))}))} />);
        const drawn = await screen.findByTestId('line-chart');

        expect(drawn.textContent).toBe('Close: 230.5,228.1');
        expect(screen.getByText('IBM rose.').compareDocumentPosition(drawn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(drawsCard(container)).toBe(true);
    });

    it('name a chart\'s line the data doesn\'t name after the command', async () => {
        render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'Up.', commandResults: results(chart({labels: ['a', 'b'], data: [1, 2]}))}))} />);

        expect((await screen.findByTestId('line-chart')).textContent).toBe('/stock: 1,2');
    });

    it('are each drawn, in the order the result holds them', async () => {
        render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'Up.', commandResults: results(['text', chart([1, 2, 3]), chart(OHLC)])}))} />);

        expect((await screen.findAllByTestId('line-chart')).map(drawn => drawn.textContent)).toEqual(['/stock: 1,2,3', 'Close: 230.5,228.1']);
    });

    it('are only what the result marks as cards: chart data alone draws nothing', async () => {
        const {container} = render(<ChatLog {...props(conversation({role: ROLE.ASSISTANT, content: 'Up.', commandResults: results(['text', OHLC, [1, 2, 3]])}))} />);

        await screen.findByText('Up.');
        expect(screen.queryByTestId('line-chart')).toBeNull();
        expect(drawsCard(container)).toBe(false);
    });

    it('that can\'t be drawn leave a muted line saying why, in a reply as wide as its text', async () => {
        const reply: ChatEntry = {role: ROLE.ASSISTANT, content: 'Up.', commandResults: results([{card: 'visa', data: {}}, chart({findings: ['a']})])};
        const {container} = render(<ChatLog {...props(conversation(reply))} />);

        expect(await screen.findByText('The result\'s chart card couldn\'t be drawn: its data isn\'t in a form it reads.')).not.toBeNull();
        expect(screen.queryByText(/visa/)).toBeNull();
        expect(screen.queryByTestId('line-chart')).toBeNull();
        expect(drawsCard(container)).toBe(false);
    });

    it('wait for the reply to finish', async () => {
        const reply: ChatEntry = {role: ROLE.ASSISTANT, content: 'IBM ro', commandResults: results(['text', chart(OHLC), chart({findings: ['a']})])};

        render(<ChatLog {...props(conversation(reply), {isLoading: true})} />);

        await screen.findByText('IBM ro');
        expect(screen.queryByTestId('line-chart')).toBeNull();
        expect(screen.queryByText(/couldn't be drawn/)).toBeNull();
    });

    it('draw a flight card from /flight\'s result, in a reply as wide as the chat', async () => {
        const flight = {
            flight: 'BA117',
            callsign: 'BAW117',
            from: {icao: 'EGLL', iata: 'LHR', city: 'London', name: 'London Heathrow Airport', lat: 51.4706, lng: -0.46194},
            to: {icao: 'KJFK', iata: 'JFK', city: 'New York', name: 'John F Kennedy International Airport', lat: 40.6398, lng: -73.7789},
            checkedAt: Date.UTC(2026, 11, 16, 10),
        };
        const reply: ChatEntry = {role: ROLE.ASSISTANT, content: 'BA117 isn\'t flying.', commandResults: results({card: 'flight', data: flight})};
        const {container} = render(<ChatLog {...props(conversation(reply))} />);

        expect(await screen.findByRole('img', {name: 'Map of BA117, London to New York'})).not.toBeNull();
        expect(screen.getByText('Not in the air')).not.toBeNull();
        expect(drawsCard(container)).toBe(true);
    });

    it('leave the fold showing a JSON result as its own text', async () => {
        const reply: ChatEntry = {role: ROLE.ASSISTANT, content: 'Up.', commandResults: results(chart(OHLC), {shown: 'Shown in the fold'})};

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
        expect(drawsCard(container)).toBe(true);
    });

    it('is drawn from a tilde fence too, in a reply as wide as the chat', async () => {
        const {container} = render(<ChatLog {...props([{role: ROLE.ASSISTANT, content: `Closes:\n\n~~~chart\n${JSON.stringify(OHLC)}\n~~~`}])} />);

        expect((await screen.findByTestId('line-chart')).textContent).toBe('Close: 230.5,228.1');
        expect(drawsCard(container)).toBe(true);
    });

    it('is drawn from a chart card it copied from a command\'s result', async () => {
        render(<ChatLog {...props([{role: ROLE.ASSISTANT, content: chartReply(JSON.stringify(chart(OHLC)))}])} />);

        expect((await screen.findByTestId('line-chart')).textContent).toBe('Close: 230.5,228.1');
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
        expect(container.querySelector('.chat-log-row')?.classList.contains('draws-card')).toBe(false);
    });
});
