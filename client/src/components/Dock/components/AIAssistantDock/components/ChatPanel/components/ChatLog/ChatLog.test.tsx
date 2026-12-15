/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {ComponentProps} from 'react';
import {ChatLog} from './ChatLog';
import {ROLE} from '../../../../../../../../constants';
import {ChatEntry} from '../../../../constants';
import {sanitizeJsonInput} from '../../../../../../../nodes/ToolNode/tools/utils/sanitize';

// The forgiving JSON parser (dirty-json) behind sanitizeJsonInput takes about 100 ms on a 15 KB workflow:
// spied on, to see that a redraw never runs it on JSON the browser's own parser reads.
vi.mock('../../../../../../../nodes/ToolNode/tools/utils/sanitize', async (importOriginal) => {
    const original = await importOriginal<typeof import('../../../../../../../nodes/ToolNode/tools/utils/sanitize')>();

    return {...original, sanitizeJsonInput: vi.fn(original.sanitizeJsonInput)};
});

// The running-command line's layer chip reads the layers, which these tests don't provide.
vi.mock('./components/AiLayerChip', () => ({AiLayerChip: () => <span>AI Buddy layer</span>}));

const mocks = vi.hoisted(() => ({copyText: vi.fn<(text: string) => Promise<void>>(), enqueueSnackbar: vi.fn()}));

vi.mock('../../../../../../../../utils/clipboard', () => ({copyText: mocks.copyText}));
vi.mock('notistack', () => ({useSnackbar: () => ({enqueueSnackbar: mocks.enqueueSnackbar})}));

// The highlighter loads lazily: loaded once here, so each test waits for React alone.
beforeAll(async () => {
    await import('react-syntax-highlighter');
    await import('react-syntax-highlighter/dist/esm/styles/prism');
}, 30000);

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
});

const workflowReply = (title: string) => {
    const workflow = {nodes: [{id: title, type: 'timer', position: {x: 0, y: 0}, data: {title}}], edges: []};

    return `Here is ${title}:\n\n\`\`\`json\n${JSON.stringify(workflow, null, 4)}\n\`\`\`\n`;
};

const CONVERSATION: ChatEntry[] = [
    {role: ROLE.USER, content: '@prepare-workflow a timer'},
    {role: ROLE.ASSISTANT, content: workflowReply('first')},
    {role: ROLE.USER, content: '@prepare-workflow another one'},
    {role: ROLE.ASSISTANT, content: workflowReply('second')},
    {role: ROLE.USER, content: '@prepare-workflow and a third'},
];

const props = (overrides: Partial<ComponentProps<typeof ChatLog>> = {}): ComponentProps<typeof ChatLog> => ({
    messages: CONVERSATION,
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

/** Each reply's coloured block, in order: a new block shows as plain text first, then gets its coloured tokens. */
async function highlightedBlocks (container: HTMLElement, count: number): Promise<HTMLElement[]> {
    await waitFor(() => expect([...container.querySelectorAll('pre')].filter(pre => pre.querySelector('.token'))).toHaveLength(count), {timeout: 5000});

    return [...container.querySelectorAll('pre')];
}

describe('ChatLog', () => {
    beforeEach(() => {
        vi.mocked(sanitizeJsonInput).mockClear();
    });

    it('keeps earlier replies\' code blocks mounted while a new reply streams in', async () => {
        const streaming = (content: string): ChatEntry[] => [...CONVERSATION, {role: ROLE.ASSISTANT, content}];
        const {container, rerender} = render(<ChatLog {...props({messages: streaming('Here'), isLoading: true})} />);
        const [first, second] = await highlightedBlocks(container, 2);

        // Each streamed chunk: a new last message, and (as from the chat panel) new callbacks.
        rerender(<ChatLog {...props({messages: streaming('Here is the third'), isLoading: true})} />);
        rerender(<ChatLog {...props({messages: streaming(workflowReply('third')), isLoading: true})} />);

        const blocks = await highlightedBlocks(container, 3);

        expect(blocks[0]).toBe(first);
        expect(blocks[1]).toBe(second);
    });

    it('keeps every code block mounted when the chat redraws for a layer switch', async () => {
        const {container, rerender} = render(<ChatLog {...props()} />);
        const before = await highlightedBlocks(container, 2);

        rerender(<ChatLog {...props({onLoadWorkflow: vi.fn()})} />);

        expect([...container.querySelectorAll('pre')]).toEqual(before);
    });

    it('checks for a workflow without the slow forgiving parser when the JSON is valid', async () => {
        const {container, rerender} = render(<ChatLog {...props()} />);

        await highlightedBlocks(container, 2);
        rerender(<ChatLog {...props({onLoadWorkflow: vi.fn()})} />);
        rerender(<ChatLog {...props({onDeleteMessage: vi.fn()})} />);

        expect(screen.getAllByRole('button', {name: 'Load Workflow'})).toHaveLength(2);
        expect(sanitizeJsonInput).not.toHaveBeenCalled();
    });

    it('still finds a workflow a model wrote with a trailing comma', async () => {
        const sloppy = 'Here:\n\n```json\n{"nodes": [{"id": "t", "type": "timer", "position": {"x": 0, "y": 0}, "data": {}},], "edges": []}\n```\n';
        const {container} = render(<ChatLog {...props({messages: [{role: ROLE.ASSISTANT, content: sloppy}]})} />);

        await highlightedBlocks(container, 1);

        expect(screen.queryByRole('button', {name: 'Load Workflow'})).not.toBeNull();
    });

    it('imports through the newest callback after a layer switch', async () => {
        const before = vi.fn();
        const after = vi.fn();
        const {container, rerender} = render(<ChatLog {...props({onLoadWorkflow: before})} />);

        await highlightedBlocks(container, 2);
        rerender(<ChatLog {...props({onLoadWorkflow: after})} />);
        fireEvent.click(screen.getAllByRole('button', {name: 'Load Workflow'})[1]);

        expect(before).not.toHaveBeenCalled();
        expect(after).toHaveBeenCalledTimes(1);
        expect(JSON.parse(after.mock.calls[0][0] as string)).toMatchObject({nodes: [{id: 'second'}]});
    });

    it('offers Rewind & resend on the user\'s messages only, and resends the one clicked', () => {
        const onResendMessage = vi.fn();

        render(<ChatLog {...props({onResendMessage})} />);

        const buttons = screen.getAllByRole('button', {name: 'Rewind & resend message'});

        // The three user messages; the two replies have none.
        expect(buttons).toHaveLength(3);

        fireEvent.click(buttons[1]);

        expect(onResendMessage).toHaveBeenCalledWith(2);
    });

    it('disables Rewind & resend while a reply runs', () => {
        render(<ChatLog {...props({isLoading: true})} />);

        expect(screen.getAllByRole('button', {name: 'Rewind & resend message'}).every(button => (button as HTMLButtonElement).disabled)).toBe(true);
    });

    it('offers the Import button only once the reply has finished', async () => {
        const messages: ChatEntry[] = [{role: ROLE.ASSISTANT, content: workflowReply('streamed')}];
        const {container, rerender} = render(<ChatLog {...props({messages, isLoading: true})} />);

        await highlightedBlocks(container, 1);
        expect(screen.queryByRole('button', {name: 'Load Workflow'})).toBeNull();

        rerender(<ChatLog {...props({messages, isLoading: false})} />);

        expect(screen.queryByRole('button', {name: 'Load Workflow'})).not.toBeNull();
    });
});

describe('ChatLog Share', () => {
    const chat: ChatEntry[] = [
        {role: ROLE.USER, content: 'Hi'},
        {role: ROLE.ASSISTANT, content: 'Hello!'},
        {role: ROLE.USER, content: 'Bye'},
    ];

    beforeEach(() => {
        mocks.copyText.mockReset().mockResolvedValue(undefined);
        mocks.enqueueSnackbar.mockReset();
    });

    it('is on every message, and copies the conversation up to the one clicked', async () => {
        render(<ChatLog {...props({messages: chat})} />);

        expect(screen.getAllByRole('button', {name: 'Share message history'})).toHaveLength(3);

        fireEvent.click(screen.getAllByRole('button', {name: 'Share message history'})[1]);

        expect(mocks.copyText).toHaveBeenCalledExactlyOnceWith('**You:**\nHi\n\n---\n\n**AI Buddy:**\nHello!');
        await waitFor(() => expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Conversation copied.', {variant: 'success'}));
    });

    it('says so when the browser won\'t copy', async () => {
        mocks.copyText.mockRejectedValue(new Error('denied'));
        render(<ChatLog {...props({messages: chat})} />);
        fireEvent.click(screen.getAllByRole('button', {name: 'Share message history'})[0]);

        await waitFor(() => expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Couldn\'t copy the conversation.', {variant: 'error'}));
    });

    it('leaves out a reply still coming in, and shares it once it has finished', () => {
        const streaming: ChatEntry[] = [...chat, {role: ROLE.ASSISTANT, content: 'See you'}];
        const {rerender} = render(<ChatLog {...props({messages: streaming, isLoading: true})} />);

        fireEvent.click(screen.getAllByRole('button', {name: 'Share message history'})[3]);
        rerender(<ChatLog {...props({messages: streaming, isLoading: false})} />);
        fireEvent.click(screen.getAllByRole('button', {name: 'Share message history'})[3]);

        expect(mocks.copyText.mock.calls[0][0]).toMatch(/\*\*You:\*\*\nBye$/);
        expect(mocks.copyText.mock.calls[1][0]).toMatch(/\*\*AI Buddy:\*\*\nSee you$/);
    });
});

describe('ChatLog command suggestions', () => {
    const XRAY = {name: 'chest.png', base64: 'iVBORw0KGgo=', mimeType: 'image/png'};
    const suggesting = (line: string) => `Here is what I can see.\n\n\`\`\`command\n${line}\n\`\`\`\n`;
    const chat = (line: string): ChatEntry[] => [
        {role: ROLE.USER, content: 'is @attached-files all right?', attachments: [XRAY]},
        {role: ROLE.ASSISTANT, content: suggesting(line)},
    ];
    const suggestedFiles = () => Array.from(document.querySelectorAll('.chat-log-suggestion .attachment-chip')).map(chip => chip.textContent);

    afterEach(() => {
        cleanup();
    });

    it('names the files a suggestion with @attached-files passes on: those the latest message to send any sent', async () => {
        const onRunSuggestion = vi.fn();

        render(<ChatLog {...props({commands: [{command: 'medical-analysis'}], onRunSuggestion, messages: chat('/medical-analysis does @attached-files show any issues?')})} />);

        fireEvent.click(await screen.findByRole('button', {name: 'Run'}));

        expect(suggestedFiles()).toEqual(['chest.png']);
        // A suggestion that asks a question gets no second question mark.
        expect(document.querySelector('.chat-log-suggestion p')?.textContent).toBe('Run /medical-analysis: does @attached-files show any issues?');

        expect(onRunSuggestion).toHaveBeenCalledWith('/medical-analysis does @attached-files show any issues?');
    });

    it('names none for a suggestion without @attached-files', async () => {
        render(<ChatLog {...props({commands: [{command: 'medical-analysis'}], messages: chat('/medical-analysis what is a pneumothorax?')})} />);

        await screen.findByRole('button', {name: 'Run'});

        expect(suggestedFiles()).toEqual([]);
    });
});

describe('a reply that is only thinking', () => {
    const NOTE = 'The model gave no answer, only its thinking.';
    const thoughtOnly: ChatEntry[] = [{role: ROLE.USER, content: 'why?'}, {role: ROLE.ASSISTANT, content: '', thinking: 'Let me consider'}];

    it('says so under the thinking once it\'s finished', async () => {
        render(<ChatLog {...props({messages: thoughtOnly})} />);

        expect(await screen.findByText(NOTE)).not.toBeNull();
    });

    it('says nothing while it still streams, nor when it got to an answer', async () => {
        const {rerender} = render(<ChatLog {...props({messages: thoughtOnly, isLoading: true})} />);

        await screen.findByText('Thinking…');
        expect(screen.queryByText(NOTE)).toBeNull();

        rerender(<ChatLog {...props({messages: [thoughtOnly[0], {role: ROLE.ASSISTANT, content: 'Because.', thinking: 'Let me consider'}]})} />);

        await screen.findByText('Because.');
        expect(screen.queryByText(NOTE)).toBeNull();
    });
});

describe('a reply with no answer and no thinking (an empty marker, say)', () => {
    const NOTE = 'The model gave no answer.';
    const asked: ChatEntry = {role: ROLE.USER, content: 'why?'};

    it('says so once it\'s finished, and not under the user\'s own message', async () => {
        render(<ChatLog {...props({messages: [asked, {role: ROLE.ASSISTANT, content: ''}]})} />);

        expect(await screen.findByText(NOTE)).not.toBeNull();
        expect(screen.getAllByText(NOTE)).toHaveLength(1);
    });

    it('says so for a reply of blank lines alone', async () => {
        render(<ChatLog {...props({messages: [asked, {role: ROLE.ASSISTANT, content: '\n\n  \n'}]})} />);

        expect(await screen.findByText(NOTE)).not.toBeNull();
    });

    it('says nothing while it starts, nor while a command runs', async () => {
        const {rerender} = render(<ChatLog {...props({messages: [asked, {role: ROLE.ASSISTANT, content: ''}], isLoading: true})} />);

        expect(screen.queryByText(NOTE)).toBeNull();

        rerender(<ChatLog {...props({messages: [asked, {role: ROLE.ASSISTANT, content: '', runningCommand: 'weather'}]})} />);

        await screen.findByText('/weather');
        expect(screen.queryByText(NOTE)).toBeNull();
    });
});
